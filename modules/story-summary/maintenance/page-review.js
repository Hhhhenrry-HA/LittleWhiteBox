import { requireMemory } from './errors.js';

// Only requests that explicitly cover a whole collection use this cursor.
// It belongs to one execution, independently of the model's working notes.
export function createPageReview(scope) {
    let next = { ...scope }, pending = null, readTurn = 0, reviewed = 0, pages = 0;
    const snapshot = () => ({ reviewed, pages, pending, next });
    const guidance = () => pending
        ? `Finish page ${pending.id} with EditMemory({reviewedPage:${pending.id}, edits:[...]}). Use edits:[] if unchanged. Look up missing records by key only.`
        : `Continue with ReadMemory(${JSON.stringify(next)}).`;

    function run(name, args, turn, execute) {
        if (!args || typeof args !== 'object' || Array.isArray(args)) return execute(args);
        if (name === 'ReadMemory' && args.collection === scope.collection && !args.key
            && !args.query && !args.ranges && args.limit !== 0) {
            requireMemory(next && !pending && (args.cursor || '') === (next.cursor || '')
                && (args.textOffset || 0) === (next.textOffset || 0)
                && (!args.view || args.view === scope.view), 'invalid_arguments', next || pending ? guidance() : 'Collection already reviewed.');
            const result = execute({ ...args, ...scope });
            next = result.next;
            // An excerpt cannot close a page until the last part has been read.
            if (!result.items.length || next?.textOffset) return result;
            pending = { id: pages + 1, keys: result.items.map(item => item.key) };
            readTurn = turn;
            return { ...result, pageId: pending.id, instruction: guidance() };
        }
        if (name !== 'EditMemory') return execute(args);
        if (!Object.hasOwn(args, 'reviewedPage')) {
            const result = execute(args);
            return pending ? { ...result, instruction: guidance() } : result;
        }

        const { reviewedPage, ...edit } = args;
        requireMemory(pending && readTurn < turn && reviewedPage === pending.id, 'invalid_arguments',
            'Acknowledge only a page received in an earlier response.', 'reviewedPage');
        const result = execute(edit);
        if (!['staged', 'unchanged'].includes(result.status)) return result;
        reviewed += pending.keys.length;
        pages++;
        pending = null;
        return { ...result, reviewed, pages, next };
    }
    return { run, snapshot, guidance, get done() { return !next && !pending; } };
}
