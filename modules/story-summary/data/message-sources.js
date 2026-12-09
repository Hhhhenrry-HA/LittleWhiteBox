import { createIdentifier } from '../../../shared/common/identifier.js';
import { getChatIdentity } from './chat-identity.js';

const read = message => ({ message, mes: message.mes, name: message.name, is_user: message.is_user });
const sameText = (source, message) => source && message && source.mes === message.mes
    && source.name === message.name && source.is_user === message.is_user;
const samePositions = (before, chat) => before.every((s, i) => s.message === chat[i]);
const earliest = (a, b) => a == null ? b : b == null ? a : Math.min(a, b);

// A delete notification reports a count, not an index. Only the same live
// message objects, in the same order, identify the deleted positions.
function matchDeletion(before, chat, remaining) {
    if (!Number.isInteger(remaining) || remaining !== chat.length || remaining >= before.length) return null;
    const removed = [], dependent = [];
    let j = 0;
    for (let i = 0; i < before.length; i++) {
        if (before[i].message !== chat[j]) { removed.push(i); continue; }
        // Only the first survivor after a gap can have a different prompt.
        // All other survivors cost one reference comparison, not a text read.
        if (removed.at(-1) === i - 1 && !before[i].is_user && (before[i - 1]?.is_user ? before[i - 1].message : null)
            !== (chat[j - 1]?.is_user ? chat[j - 1] : null)) dependent.push(i);
        j++;
    }
    return j === remaining ? { removed, dependent, length: before.length } : null;
}

export function createMessageSourceTracker() {
    let owner, metadata, baseline = [], generation = 0, completed = new WeakMap(), continuing;
    const pending = new Map();
    const sameOwner = ctx => !!owner && getChatIdentity(ctx) === owner && ctx.chatMetadata === metadata && Array.isArray(ctx.chat);
    const isLoaded = ctx => sameOwner(ctx) && ctx.chat.length >= baseline.length
        && (!baseline.length || baseline[0].message === ctx.chat[0]);
    const capture = ctx => ({ owner: getChatIdentity(ctx), generation, sources: ctx.chat.map(read) });
    const isCurrent = (s, ctx) => sameOwner(ctx) && s?.owner === owner && s.generation === generation
        && s.sources.length === ctx.chat.length && s.sources.every((v, i) => v.message === ctx.chat[i] && sameText(v, ctx.chat[i]));
    const inspect = ctx => sameOwner(ctx) ? pending.get(owner)?.change || null : null;
    function reset(ctx = {}) {
        owner = getChatIdentity(ctx);
        metadata = ctx.chatMetadata;
        baseline = (ctx.chat || []).map(read);
        continuing = null;
        completed = new WeakMap(baseline.map(s => [s.message, s]));
        generation++;
    }
    function retain(ctx, { kind = 'observed', floor, remaining, reloading, before } = {}) {
        if (getChatIdentity(ctx) === owner && ctx.chatMetadata !== metadata && baseline.length && samePositions(baseline, ctx.chat)) metadata = ctx.chatMetadata;
        if (!sameOwner(ctx)) return null;
        const chat = ctx.chat;
        const old = pending.get(owner)?.change;
        let move = null, replaced = null;
        if (kind === 'delete') {
            if (reloading || !(move = matchDeletion(baseline, chat, remaining))) return null;
        } else {
            if (!isLoaded(ctx) || !samePositions(baseline, chat)) return null;
            const prior = before || baseline[floor];
            if (['continue', 'swipe'].includes(kind) && prior?.message === chat[floor] && !sameText(prior, chat[floor])) replaced = floor;
        }
        if (!move && replaced === null) {
            // Edits only refresh the observation point. In particular, a later
            // append never inherits the cost of an earlier punctuation change.
            // Keep the pre-swipe text until the delayed host notification.
            if (kind === 'edit' && baseline[floor]?.message === chat[floor]) baseline[floor] = read(chat[floor]);
            for (let i = baseline.length; i < chat.length; i++) baseline.push(read(chat[i]));
            return old || null;
        }
        const op = { id: createIdentifier(), at: Date.now(), ...(move ? { move } : { floor: replaced }) };
        const queue = [...(old?.operations || []), op];
        const start = move ? move.removed[0] : replaced;
        const change = {
            operations: queue, newest: queue.at(-1), fromFloor: earliest(old?.fromFloor, move?.removed[0] ?? null),
            historyFromFloor: earliest(old?.historyFromFloor, start), rollbackFromFloor: earliest(old?.rollbackFromFloor, start),
            structural: !!move || !!old?.structural, deletion: !!move || !!old?.deletion,
            anchorFloors: replaced === null ? [] : [replaced], bodyFloors: replaced === null ? [] : [replaced],
            editedFloors: [start],
        };
        if (move) {
            // matchDeletion already proved which references survived. Carry their
            // existing observations to the new positions without reading any prose.
            let from = move.removed[0], to = from;
            for (const deleted of move.removed) {
                if (deleted > from) baseline.copyWithin(to, from, deleted);
                to += deleted - from;
                from = deleted + 1;
            }
            if (from < baseline.length) baseline.copyWithin(to, from);
            baseline.length = chat.length;
        } else baseline[replaced] = read(chat[replaced]);
        for (let i = baseline.length; i < chat.length; i++) baseline.push(read(chat[i]));
        pending.set(owner, { chatId: ctx.chatId, change });
        generation++;
        return change;
    }
    return {
        capture, isCurrent, isLoaded, inspect, retain, reset,
        captureRead(ctx) {
            const epoch = generation, tail = ctx.chat.at(-1), length = ctx.chat.length;
            return current => sameOwner(current) && generation === epoch && current.chat.length === length && current.chat.at(-1) === tail;
        },
        beginGeneration(ctx, type) {
            const message = ctx.chat?.at(-1);
            continuing = type === 'continue' && sameOwner(ctx) && message && !message.is_user ? read(message) : null;
        },
        takeContinuation(ctx, floor) {
            const before = continuing;
            continuing = null;
            return sameOwner(ctx) && before?.message === ctx.chat[floor] && !sameText(before, ctx.chat[floor]) ? before : null;
        },
        forget(id) { for (const [key, entry] of pending) if (entry.chatId === id) pending.delete(key); },
        resolveRollback(snapshot, ctx) {
            const change = inspect(ctx);
            if (change && isCurrent(snapshot, ctx)) change.rollbackFromFloor = null;
        },
        switchChat(ctx) { const same = !!owner && owner === getChatIdentity(ctx); reset(ctx); return same; },
        observeCompletion(ctx, floor) {
            const msg = ctx.chat[floor];
            if (!sameOwner(ctx) || !msg || msg.is_user || sameText(completed.get(msg), msg)) return false;
            completed.set(msg, read(msg)); return true;
        },
        async synchronize(ctx, apply, readCurrent = () => ctx, { retained = false } = {}) {
            if (!sameOwner(ctx) || !readCurrent()) return { status: 'stale' };
            if (!retained) retain(ctx);
            if (!isLoaded(ctx)) return { status: 'deferred' };
            const entry = pending.get(owner);
            if (!entry) return { status: 'unchanged' };
            const { change } = entry;
            const key = owner;
            const result = await apply(change);
            if (!['not_needed', 'rolled_back'].includes(result?.status)) return { status: result?.status || 'failed', change, result };
            const next = pending.get(key);
            if (next === entry) pending.delete(key);
            else if (next && next.change.operations[0] === change.operations[0]) {
                next.change.operations = next.change.operations.slice(change.operations.length);
            }
            return { status: readCurrent() && key === owner ? 'synced' : 'stale', change, result };
        },
    };
}
