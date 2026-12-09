import { rollbackSummaryIfNeeded } from './store.js';
import { retireSummaryMemorySources } from './memory-commit.js';
import { deleteChunksAtFloor, deleteChunksFromFloor } from '../vector/storage/chunk-store.js';

// Source retirement belongs to the consistency writer, not completion/UI events.
// Ordinary prose edits keep canonical L2; deletion/swipe retain their undo policy.
export function retainSourceChange(tracker, context, options) {
    const change = tracker.retain(context, options);
    if (change?.fromFloor != null) retireSummaryMemorySources(context.chatId, { fromFloor: change.fromFloor });
    if (change?.anchorFloors.length) retireSummaryMemorySources(context.chatId, {
        floors: change.anchorFloors, previousBody: change.previousBody,
    });
    return change;
}

export function synchronizeSourceCaches(tracker, context, {
    kind = 'observed', floor = null, remaining, retained = false,
    isCurrent = () => true, getCurrentContext = () => context,
} = {}) {
    if (!isCurrent()) return Promise.resolve({ status: 'stale' });
    if (!retained) retainSourceChange(tracker, context, { kind, floor, remaining });
    return tracker.synchronize(context, change => rollbackSummaryIfNeeded({
        sourceChange: change,
        isCurrent: () => isCurrent() && tracker.isLoaded(getCurrentContext()),
        invalidateSourceCache: async () => {
            if (change.fromFloor !== null) await deleteChunksFromFloor(context.chatId, change.fromFloor);
            for (const editedFloor of change.bodyFloors) {
                if (change.fromFloor === null || editedFloor < change.fromFloor) await deleteChunksAtFloor(context.chatId, editedFloor);
            }
        },
    }), () => isCurrent() ? getCurrentContext() : null, { retained: true });
}
