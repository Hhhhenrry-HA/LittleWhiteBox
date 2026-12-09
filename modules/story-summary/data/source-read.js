import { applyExactSummaryHistoryUndo } from './summary-undo.js';
import { digestAnchorSource, digestSummarySources } from './source-digest.js';
import { chunkMessage } from '../vector/pipeline/chunk-text.js';

// Use the last good summary prefix as a read view. The undo never touches disk,
// and a modified batch remains available if the original source comes back.
export function projectSummarySources(store, atoms, chat, mismatchedFloors = new Set()) {
    if (!store?.json) return store;
    const { summaryHistory: history = [], lastSummarizedMesId: end = -1 } = store;
    let target = -1;
    const limit = Math.min(chat.length, store.sourceRollbackFromFloor ?? Infinity,
        store.sourceInvalidFromFloor ?? Infinity);
    for (const batch of history) {
        if (batch.endMesId >= limit) break;
        const source = batch.source;
        const matches = source?.digest
            ? Array.isArray(source.floors) && digestSummarySources(chat, source.floors) === source.digest
            : Object.entries(source?.previousBody || {}).every(([floor, digest]) => digestSummarySources(chat, [Number(floor)]) === digest)
                && ![...mismatchedFloors].some(floor => floor > (batch.previousEndMesId ?? -1) && floor <= batch.endMesId);
        if (!matches) break;
        target = batch.endMesId;
    }
    if (store.summaryInvalid) return { ...store, json: null, lastSummarizedMesId: -1 };
    if (end < limit && (target === end && history.length
        || !history.length && ![...mismatchedFloors].some(floor => floor <= end))) return store;
    const restored = target >= 0 && applyExactSummaryHistoryUndo(store.json, history, target, end, atoms);
    return { ...store, json: restored && !restored.historyDiscontinuous ? restored.json : null,
        lastSummarizedMesId: restored && !restored.historyDiscontinuous ? target : -1, pendingImportBoundary: false };
}

export function readMemorySources({ chat, store, atoms, byFloor, chunks }) {
    const current = new Map();
    const storedCounts = new Map();
    const mismatchedFloors = new Set();
    const matchingChunks = new Map();
    const blockedChunkIds = [];
    for (const chunk of chunks) {
        storedCounts.set(chunk.floor, (storedCounts.get(chunk.floor) || 0) + 1);
        if (!current.has(chunk.floor)) {
            const message = chat[chunk.floor];
            // A user hiding a previously indexed message changes visibility,
            // not the original source of its existing memory.
            current.set(chunk.floor, new Map(message ? chunkMessage(chunk.floor, { ...message, is_system: false })
                .map(item => [item.chunkId, item]) : []));
        }
        const item = current.get(chunk.floor).get(chunk.chunkId);
        if (item && item.text === chunk.text && item.speaker === chunk.speaker && item.isUser === chunk.isUser) {
            matchingChunks.set(chunk.chunkId, item.text);
        } else {
            mismatchedFloors.add(chunk.floor);
            blockedChunkIds.push(chunk.chunkId);
        }
    }
    for (const [floor, expected] of current) {
        if (expected.size !== storedCounts.get(floor)) mismatchedFloors.add(floor);
    }
    const safeAtoms = atoms.filter(({ floor }) => {
        if (!chat[floor] || floor >= (store?.sourceInvalidFromFloor ?? Infinity)) return false;
        const digest = byFloor[floor]?.sourceDigest;
        return digest ? digest === digestAnchorSource(chat, floor) : !mismatchedFloors.has(floor)
            && !(chat[floor - 1]?.is_user && mismatchedFloors.has(floor - 1));
    });
    const summary = projectSummarySources(store, atoms, chat, mismatchedFloors);
    return {
        store: summary,
        atoms: safeAtoms,
        blockedChunkIds,
        changed: summary !== store || safeAtoms.length !== atoms.length || mismatchedFloors.size > 0,
        allowsChunk: (id, text) => matchingChunks.has(id) && (text === undefined || matchingChunks.get(id) === text),
    };
}
