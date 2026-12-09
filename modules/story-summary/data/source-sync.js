import { rollbackSummaryIfNeeded } from './store.js';
import { acknowledgeSourceOperations, commitSummaryMemory, getPublishedSummaryMemory, hasSavedSourceBatch, hasSavedSourceOperation, retireSummaryMemorySources, waitForMemoryCommit } from './memory-commit.js';
import { applySourceOperations, didApplySourceOperations } from '../vector/storage/source-operation.js';

export function retainSourceChange(tracker, context, options) {
    const previous = tracker.inspect(context);
    const change = tracker.retain(context, options);
    if (change && change !== previous) retireSummaryMemorySources(context.chatId, { operation: change.newest });
    return change;
}

export async function synchronizeSourceCaches(tracker, context, {
    kind = 'observed', floor = null, remaining, retained = false,
    isCurrent = () => true, getCurrentContext = () => context,
} = {}) {
    const { chatId } = context;
    const owns = () => isCurrent() && getCurrentContext()?.chatId === chatId && tracker.isLoaded(getCurrentContext());
    if (!isCurrent()) return { status: 'stale' };
    if (!retained) retainSourceChange(tracker, context, { kind, floor, remaining });
    const flush = async () => {
        if (!await waitForMemoryCommit() || !owns()) return { status: 'deferred' };
        const previous = getPublishedSummaryMemory();
        const ops = previous.storySummary.sourceOperations;
        if (!ops?.length) return { status: 'not_needed' };
        // Confirm the host has saved the exact floor moves before touching any
        // paid records. A failed cache transaction leaves that decision on disk.
        const validate = () => { if (!owns()) throw Object.assign(new Error('summary_chat_changed_before_save'), { code: 'summary_chat_changed_before_save' }); };
        const processed = new Set(ops.map(op => op.id));
        const durable = ops.some(op => op.move) || previous.storySummary.sourceRollbackFromFloor != null || hasSavedSourceOperation(processed);
        const applied = await didApplySourceOperations(chatId, ops);
        if (!owns()) return { status: 'stale' };
        const boundary = previous.storySummary.sourceRollbackFromFloor;
        const result = boundary == null || applied ? { status: 'not_needed' } : await rollbackSummaryIfNeeded({
            sourceChange: { rollbackFromFloor: boundary, fromFloor: null, anchorFloors: [], bodyFloors: [], operationId: ops.at(-1).id },
            invalidateSourceCache: async () => {}, isCurrent: owns,
        });
        if (!owns()) return { status: 'stale' };
        if (['deferred', 'stale'].includes(result.status) || result.status === 'failed'
            && !['history_discontinuous', 'source_boundary_invalid'].includes(result.reason)) return result;
        if (!applied) {
            const staged = getPublishedSummaryMemory();
            const work = (staged.storySummary.sourceOperations || []).filter(op => processed.has(op.id));
            if (work.length !== ops.length) return { status: 'deferred' };
            if (durable && !(boundary != null && hasSavedSourceBatch(work))) await commitSummaryMemory(chatId, staged, { previous: staged, validate });
            if (!owns()) return { status: 'stale' };
            await applySourceOperations(chatId, work, { context: getCurrentContext(), memory: staged, validate }, durable);
            if (!owns()) return { status: 'stale' };
        }
        // The atomic local receipt makes a disk copy of this marker harmless.
        // Let the next ordinary host save remove it instead of uploading the chat again.
        acknowledgeSourceOperations(chatId, processed, validate);
        return result;
    };
    if (!tracker.inspect(context) && getPublishedSummaryMemory().storySummary.sourceOperations?.length) {
        return { status: 'recovered', result: await flush() };
    }
    return tracker.synchronize(context, flush, () => isCurrent() ? getCurrentContext() : null, { retained: true });
}
