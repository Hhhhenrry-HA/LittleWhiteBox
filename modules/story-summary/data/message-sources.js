import { getChatIdentity } from './chat-identity.js';
import { digestSummarySources } from './source-digest.js';

const selection = message => ({ swipe_id: message?.swipe_id ?? 0, swipeCount: message?.swipes?.length ?? 0,
    swipeText: message?.swipes?.[message?.swipe_id ?? 0] });
const read = message => ({ message, mes: message?.mes, name: message?.name, is_user: message?.is_user, ...selection(message) });
const sameInput = (source, message) => !!source && source.mes === message?.mes
    && source.name === message?.name && source.is_user === message?.is_user;
const sameSelection = (source, message) => {
    const current = selection(message);
    // Removing an unselected candidate can renumber the active branch without
    // changing its source. Removing the active candidate can keep its index.
    if (current.swipeCount < source.swipeCount) return source.swipeText === current.swipeText && sameInput(source, message);
    return source.swipe_id === current.swipe_id;
};
const sameSource = (source, message) => sameInput(source, message) && sameSelection(source, message);
const equal = (source, message) => source?.message === message && sameSource(source, message);
const firstFloor = (a, b) => a === null ? b : b === null ? a : Math.min(a, b);
const unionFloors = (a, b) => [...new Set([...a, ...b])].sort((a, b) => a - b);

// Two distinct facts: completed AI notifications, and successfully retired sources.
// Both are page-local. Notification deduplication can never confirm cache safety.
export function createMessageSourceTracker() {
    let owner = null;
    let sources = [];
    let generation = 0;
    let completions = new WeakMap();
    let emptyLoaded = false;
    let metadata;
    // Only unfinished consistency work survives an owner switch. The baseline
    // is borrowed, not copied again; success or chat deletion releases it.
    const pending = new Map();
    const sameOwner = context => owner !== null && getChatIdentity(context) === owner
        && context.chatMetadata === metadata && Array.isArray(context.chat);
    const matches = (baseline, chat) => baseline.length === chat.length
        && baseline.every((source, floor) => sameSource(source, chat[floor]));
    const samePositions = (baseline, chat) => baseline.every((source, floor) => source.message === chat[floor]);
    function isLoaded(context) {
        if (!sameOwner(context)) return false;
        const { chat } = context;
        const before = pending.get(owner)?.after || sources;
        if (!chat.length) return emptyLoaded || before.length === 0 && !!pending.get(owner);
        if (chat.length < before.length) return false;
        // Loaded messages have live identities. An array of parsed replacements
        // (even a nonempty prefix) becomes a baseline at CHAT_CHANGED.
        return !before.length || before.some(source => chat.includes(source.message));
    }
    const capture = context => ({ owner: getChatIdentity(context), generation, sources: context.chat.map(read) });
    const isCurrent = (snapshot, context) => snapshot?.owner === owner && getChatIdentity(context) === owner
        && isLoaded(context) && snapshot.generation === generation && snapshot.sources.length === context.chat.length
        && snapshot.sources.every((source, floor) => equal(source, context.chat[floor]));
    // Consume each native deletion at its notification boundary, not by count:
    // an intervening candidate addition can leave the total unchanged.
    // Deletion renumbers surviving branches, not their acknowledged prose.
    // A removed branch has no live index, even if its replacement has identical text.
    function rebaseDeletedSwipe(source, message, swipeId) {
        if (source?.message !== message) return source;
        return { ...source, swipeCount: message.swipes.length,
            swipe_id: source.swipe_id === swipeId ? -1 : source.swipe_id - Number(source.swipe_id > swipeId) };
    }
    function deletionStart(before, chat, remaining) {
        if (!Number.isInteger(remaining) || remaining !== chat.length || remaining >= before.length) return null;
        let index = 0;
        for (const message of chat) {
            while (index < before.length && before[index].message !== message) index++;
            if (index++ >= before.length) return null;
        }
        let floor = 0;
        while (floor < remaining && before[floor].message === chat[floor]) floor++;
        return floor;
    }
    function inspect(context, { kind = 'observed', floor: eventFloor = null, remaining, reloading = false } = {}) {
        const { chat } = context;
        if (!sameOwner(context)) return null;
        const entry = pending.get(owner);
        const deletedFrom = kind === 'delete' && !reloading
            ? deletionStart(entry?.after || sources, chat, remaining) : null;
        if (kind === 'delete' && deletedFrom === null) return null;
        if (deletedFrom === null && !isLoaded(context)) return null;
        // An empty observation at registration has no before-image. Adopt the
        // first body as a baseline, including when it precedes CHAT_CHANGED.
        if (!sources.length && !emptyLoaded && !entry) return null;
        const positions = new Map(chat.map((message, floor) => [message, floor]));
        const sharedLength = Math.min(sources.length, chat.length);
        let firstMoved = 0;
        while (firstMoved < sharedLength && sources[firstMoved].message === chat[firstMoved]) firstMoved++;
        const reordered = firstMoved < sharedLength && chat.length >= sources.length
            && sources.every(source => positions.has(source.message));
        const structuralFrom = firstFloor(deletedFrom, reordered ? firstMoved : null);
        const baseline = entry?.after || sources;
        if (structuralFrom === null && !samePositions(baseline, chat)) return null;
        const editedFloors = [];
        const bodyFloors = [];
        const previousBody = { ...entry?.change.previousBody };
        const anchorFloors = new Set();
        for (let floor = 0; floor < chat.length; floor++) {
            if (equal(baseline[floor], chat[floor])) continue;
            editedFloors.push(floor);
            if (!baseline[floor] || structuralFrom !== null && floor >= structuralFrom) continue;
            bodyFloors.push(floor);
            previousBody[floor] ??= digestSummarySources([baseline[floor]], [0]);
            anchorFloors.add(floor);
            if ((baseline[floor]?.is_user || chat[floor].is_user) && chat[floor + 1] && !chat[floor + 1].is_user) {
                anchorFloors.add(floor + 1);
            }
        }
        const obligation = entry?.change;
        // Explicit L2 replacement owns a newer source basis than unfinished
        // cache retirement. Never infer its undo from the old cache length.
        const rollbackSources = entry?.rollbackSources || baseline;
        let rollbackFromFloor = obligation?.rollbackFromFloor ?? null;
        rollbackFromFloor = firstFloor(rollbackFromFloor, deletedFrom);
        for (let floor = 0; floor < rollbackSources.length; floor++) {
            const source = rollbackSources[floor];
            // ST changes the chosen branch before its delayed swipe event.
            const currentFloor = positions.get(source.message);
            if (currentFloor !== undefined && !sameSelection(source, chat[currentFloor])) {
                rollbackFromFloor = firstFloor(rollbackFromFloor, Math.min(floor, currentFloor));
            }
        }
        if (kind === 'swipe' && rollbackSources[eventFloor] && chat[eventFloor]
            && !equal(rollbackSources[eventFloor], chat[eventFloor])) {
            rollbackFromFloor = firstFloor(rollbackFromFloor, eventFloor);
        }
        if (!editedFloors.length && structuralFrom === null && !obligation && rollbackFromFloor === null) return null;
        // Appended floors need indexing, but are not changes to existing history.
        const historyFromFloor = firstFloor(structuralFrom, bodyFloors[0] ?? null);
        return {
            fromFloor: firstFloor(obligation?.fromFloor ?? null, structuralFrom),
            historyFromFloor: firstFloor(obligation?.historyFromFloor ?? null, historyFromFloor),
            structural: structuralFrom !== null || !!obligation?.structural,
            editedFloors: unionFloors(obligation?.editedFloors || [], editedFloors),
            bodyFloors: unionFloors(obligation?.bodyFloors || [], bodyFloors),
            previousBody,
            deletion: deletedFrom !== null || !!obligation?.deletion,
            anchorFloors: unionFloors(obligation?.anchorFloors || [], anchorFloors),
            rollbackFromFloor,
        };
    }
    function reset(context = {}, loaded = false) {
        const { chat = [] } = context;
        owner = getChatIdentity(context);
        metadata = context.chatMetadata;
        emptyLoaded = loaded && chat.length === 0;
        sources = chat.map(read);
        const entry = pending.get(owner);
        if (entry) {
            if (matches(entry.after, chat)) {
                entry.after = sources;
                if (entry.rollbackSources) entry.rollbackSources = sources;
            } else if (chat.length || loaded) pending.delete(owner);
        }
        completions = new WeakMap(chat.map(message => [message, read(message)]));
        generation++;
    }
    function retain(context, options = {}) {
        // The host can replace metadata while applying settings without reloading
        // the message objects. Identical live positions keep the same owner.
        if (getChatIdentity(context) === owner && context.chatMetadata !== metadata
            && sources.length && samePositions(pending.get(owner)?.after || sources, context.chat)) {
            metadata = context.chatMetadata;
        }
        if (!sameOwner(context)) return null;
        const change = inspect(context, options);
        if (!change) {
            if (!sources.length && !emptyLoaded && context.chat.length && !pending.has(owner)) {
                sources = context.chat.map(read);
            }
            return null;
        }
        const previous = pending.get(owner);
        if (previous && matches(previous.after, context.chat) && options.kind !== 'swipe'
            && change.rollbackFromFloor === previous.change.rollbackFromFloor
            && change.fromFloor === previous.change.fromFloor) return previous.change;
        const after = context.chat.map(read);
        pending.set(owner, { ...previous, chatId: context.chatId, after, change });
        emptyLoaded = !after.length;
        return change;
    }
    return {
        capture, inspect, isCurrent, isLoaded, reset, retain,
        observeSwipeDeleted(context, { messageId, swipeId }) {
            if (getChatIdentity(context) !== owner) return;
            const message = context.chat[messageId];
            const rebase = baseline => baseline.map(source => rebaseDeletedSwipe(source, message, swipeId));
            sources = rebase(sources);
            const obligation = pending.get(owner);
            if (obligation) {
                obligation.after = rebase(obligation.after);
                if (obligation.rollbackSources) obligation.rollbackSources = rebase(obligation.rollbackSources);
            }
            if ([sources, obligation?.rollbackSources || []].some(baseline => baseline.some(source =>
                source.message === message && !sameSelection(source, message)))) generation++;
            const completion = completions.get(message);
            if (completion) completions.set(message, rebaseDeletedSwipe(completion, message, swipeId));
            retain(context);
        },
        forget(chatId) {
            for (const [key, entry] of pending) if (entry.chatId === chatId) pending.delete(key);
        },
        // Explicit L2 import/clear replaces the old undo obligation, not L0/L1 sources.
        // Call only after its confirmed commit, and never release a newer edit's work.
        resolveRollback(snapshot, context) {
            if (!isCurrent(snapshot, context)) return;
            retain(context);
            const obligation = pending.get(owner);
            if (obligation) {
                obligation.rollbackSources = snapshot.sources;
                obligation.change.rollbackFromFloor = null;
                obligation.change.previousBody = {};
            }
        },
        switchChat(context) {
            const reloaded = owner !== null && getChatIdentity(context) === owner;
            reset(context, true);
            return reloaded;
        },
        observeCompletion(context, floor) {
            const { chat } = context;
            const message = chat[floor];
            if (!sameOwner(context) || !message || message.is_user || equal(completions.get(message), message)) return false;
            completions.set(message, read(message));
            return true;
        },
        // Caller owns the existing serial consistency-write session. No second queue.
        async synchronize(context, apply, readCurrent = () => context, { retained = false } = {}) {
            if (getChatIdentity(context) !== owner || !readCurrent()) return { status: 'stale' };
            if (!retained) retain(context);
            if (!isLoaded(context)) return { status: 'deferred' };
            const entry = pending.get(owner);
            if (!entry) return { status: 'unchanged' };
            const { change } = entry;
            if (!matches(entry.after, context.chat)) return { status: 'deferred' };
            const snapshot = capture(context);
            const result = await apply(change);
            if (result?.status === 'deferred') return { status: 'deferred', change, result };
            if (!result || !['not_needed', 'rolled_back'].includes(result.status)) {
                return { status: result?.status === 'stale' ? 'stale' : 'failed', change, result };
            }
            const current = readCurrent();
            if (!current || pending.get(owner) !== entry || !isCurrent(snapshot, current)) return { status: 'stale', change, result };
            // Harmless candidate deletion during the write may have renumbered
            // the same branch. Do not restore its pre-notification indices.
            sources = current.chat.map(read);
            pending.delete(owner);
            return { status: 'synced', change, result };
        },
    };
}
