import { db, metaTable, chunksTable, chunkVectorsTable, stateVectorsTable } from '../../data/db.js';
import { sourcePosition } from './source-position.js';
import { adoptLegacyCache } from './legacy-owner.js';
import { clearRecallRuntime } from '../runtime/runtime.js';
import { chunkIdFloor } from '../utils/chunk-id.js';
import { removesSuffix } from '../../data/source-operation.js';

const FLOOR_WINDOW = 128;
const RECORD_BATCH = 32;

// Only select indexed keys belonging to the affected floors. L1 vector keys
// encode the floor as text ("10" sorts before "2"); consume floors in numeric
// order so every destination is vacant before moving a later record into it.
async function shiftWindow(table, chatId, op, start, end) {
    const anchor = table === stateVectorsTable, vector = table === chunkVectorsTable;
    const field = anchor ? 'atomId' : 'chunkId';
    const range = vector ? table.where('[chatId+chunkId]').inAnyRange(
        Array.from({ length: end - start }, (_, i) => {
            const prefix = 'c-' + (start + i) + '-';
            return [[chatId, prefix], [chatId, prefix + '\uffff']];
        })) : table.where('[chatId+floor]').between([chatId, start], [chatId, end], true, false);
    const keys = await range.primaryKeys();
    if (!keys.length) return;
    // A replacement or a removed suffix has no survivors to re-key.
    if (!op.move || removesSuffix(op.move)) {
        await table.bulkDelete(keys);
        return;
    }
    if (vector) keys.sort((a, b) => chunkIdFloor(a[1]) - chunkIdFloor(b[1]));
    for (let i = 0; i < keys.length; i += RECORD_BATCH) {
        const batch = keys.slice(i, i + RECORD_BATCH);
        const rows = await table.bulkGet(batch);
        const moved = [];
        for (const row of rows) {
            const to = sourcePosition(anchor ? 'states' : 'chunks', row[field], row.floor, [op]);
            if (to) moved.push({ ...row, [field]: to.id, ...(Object.hasOwn(row, 'floor') ? { floor: to.floor } : {}) });
        }
        await table.bulkDelete(batch);
        if (moved.length) await table.bulkAdd(moved);
    }
}

// Rekey in a single transaction (remove old keys before inserting survivors).
// Vector payloads are copied verbatim. The acknowledgement commits with them.
function acknowledged(meta) {
    return new Set([...(meta?.appliedSourceOperations || []), ...(meta?.savedSourceOperations || [])]);
}

export async function didApplySourceOperations(chatId, operations) {
    const ack = acknowledged(await metaTable.get(chatId));
    return operations.every(op => ack.has(op.id));
}

export async function applySourceOperations(chatId, operations, owner, saved = false) {
    await db.transaction('rw', db.tables, async () => {
        const meta = await metaTable.get(chatId) || { chatId, lastChunkFloor: -1, fingerprint: null };
        const ack = acknowledged(meta);
        const fresh = operations.filter(op => !ack.has(op.id));
        for (const op of fresh) {
            const { move, floor: changed } = op;
            const end = move?.length ?? changed + 1;
            for (let start = move?.removed[0] ?? changed; start < end; start += FLOOR_WINDOW) {
                for (const table of [chunksTable, chunkVectorsTable, stateVectorsTable]) {
                    await shiftWindow(table, chatId, op, start, Math.min(start + FLOOR_WINDOW, end));
                }
            }
            if (move) meta.lastChunkFloor -= move.removed.filter(f => f <= meta.lastChunkFloor).length;
            else meta.lastChunkFloor = Math.min(meta.lastChunkFloor, changed - 1);
            if (op.retiredEvents === 'all') await db.eventVectors.where('chatId').equals(chatId).delete();
            else if (op.retiredEvents?.length) await db.eventVectors.bulkDelete(op.retiredEvents.map(id => [chatId, id]));
        }
        // A later, live-only swipe must not evict the receipt for the last
        // saved move. Both lists are bounded to one batch, not chat history.
        if (saved) {
            meta.savedSourceOperations = operations.map(op => op.id);
            delete meta.appliedSourceOperations;
        } else meta.appliedSourceOperations = operations.map(op => op.id);
        await metaTable.put(meta);
        if (fresh.length && owner) await adoptLegacyCache(owner.context, owner.memory, owner.validate, fresh);
    });
    await clearRecallRuntime(chatId);
}
