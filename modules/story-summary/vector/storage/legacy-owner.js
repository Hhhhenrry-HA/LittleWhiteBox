import { db } from '../../data/db.js';
import { buildSourceIndex } from './package/sources.js';
import { sourcePosition } from './source-position.js';

// Adoption can coincide with the first deletion after an upgrade. Walk keys
// without retaining a whole chat's embedding payloads in the JS heap.
async function* legacyRows(table, legacy, pending) {
    const keys = pending ? pending.map(ref => [legacy, ref.original]) : await table.where('chatId').equals(legacy).primaryKeys();
    for (let i = 0; i < keys.length; i += 32) {
        const rows = await table.bulkGet(keys.slice(i, i + 32));
        for (const [offset, row] of rows.entries()) if (row) yield { row, prior: pending?.[i + offset] };
    }
}

// Pre-owner caches used only the filename. They remain read-only, including
// after a successful copy: another character can own other rows under it.
// Unproven ids stay out of automatic paid gap filling. An explicit rebuild
// can replace them. No network request or conversion of the vector bytes.
export async function adoptLegacyCache(context, memory, assertCurrent, operations = null) {
    const { chatId, hostChatId, chat } = context;
    if (!hostChatId || hostChatId === chatId || !operations && (!chat.length || memory.storySummary.sourceOperations?.length)) return;
    const tables = [db.chunks, db.chunkVectors, db.stateVectors, db.eventVectors];
    return await db.transaction('rw', [db.meta, ...tables], async () => {
        const meta = await db.meta.get(chatId);
        if (meta?.legacyChecked && !meta.legacyHeld) return;
        const legacy = meta?.legacyHeld?.file || hostChatId;
        const oldMeta = await db.meta.get(legacy);
        const present = oldMeta || (await Promise.all(tables.map(t => t.where('chatId').equals(legacy).count()))).some(Boolean);
        if (!present) return;
        const sources = buildSourceIndex({ chat, atoms: memory.stateAtoms, events: memory.storySummary.json?.events || [] });
        const fingerprint = meta?.fingerprint || oldMeta?.fingerprint;
        const held = { file: legacy, chunks: [], states: [], events: [] };
        let copied = false;
        const include = async (table, key, row) => {
            if (!await table.get([chatId, key])) { await table.add({ ...row, chatId }); copied = true; }
        };
        for (const [table, field, kind] of [[db.chunkVectors, 'chunkId', 'chunks'], [db.stateVectors, 'atomId', 'states'], [db.eventVectors, 'eventId', 'events']]) {
            const pending = meta?.legacyHeld?.[kind];
            for await (const { row, prior } of legacyRows(table, legacy, pending)) {
                const original = row[field];
                const pos = sourcePosition(kind, prior?.id ?? original, prior?.floor ?? row.floor, operations || []);
                if (!pos || await table.get([chatId, pos.id])) continue;
                const key = pos.id, source = sources[kind].get(key);
                const chunk = kind === 'chunks' && await db.chunks.get([legacy, original]);
                const matches = source && fingerprint && row.fingerprint === fingerprint
                    && (kind === 'chunks' ? chunk?.text === source.chunk.text && chunk.speaker === source.chunk.speaker
                        && chunk.isUser === source.chunk.isUser && (!row.sourceHash || row.sourceHash === source.sourceHash)
                        : row.sourceHash === source.sourceHash && (kind !== 'states' || pos.floor === source.floor
                            && (!row.rVector || row.relationHash === source.relationHash)));
                if (!matches) { held[kind].push({ original, ...pos }); continue; }
                if (kind === 'chunks') await include(db.chunks, key, { ...chunk, chunkId: key, floor: pos.floor });
                await include(table, key, { ...row, [field]: key, ...(Object.hasOwn(row, 'floor') ? { floor: pos.floor } : {}) });
            }
        }
        assertCurrent();
        const available = new Set((await db.chunkVectors.where('chatId').equals(chatId).primaryKeys()).map(key => key[1]));
        const firstGap = [...sources.chunks].find(([key]) => !available.has(key))?.[1].chunk.floor ?? chat.length;
        await db.meta.put({ ...meta, chatId, fingerprint: meta?.fingerprint || (copied ? fingerprint : null), lastChunkFloor: meta?.lastChunkFloor ?? firstGap - 1,
            legacyChecked: true, legacyHeld: held.chunks.length || held.states.length || held.events.length ? held : null });
        assertCurrent();
        return { copied, pending: !!(held.chunks.length || held.states.length || held.events.length) };
    });
}
