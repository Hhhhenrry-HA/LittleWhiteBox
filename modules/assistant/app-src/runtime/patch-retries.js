import { sha256 } from '../../../../libs/js-sha256.mjs';
import { normalizeLocalSourcePath } from '../../shared/local-workspace-kernel.js';
import { readableCardWorkspacePath } from '../../../card-workspace/paths.js';
import { captureWorkspacePath } from '../../shared/workspace-preconditions.js';

// Scoped to one model loop. File failures and conflicts with a fresh observation
// are evidence; permission and transport errors don't establish file contents.
export function createPatchRetryGuard() {
    const failed = new Set();
    const thisBatch = new Set();
    const pending = [];
    function fingerprint(args, sources, conflicts) {
        const hash = sha256.create().update(JSON.stringify(args, (_, v) =>
            v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v));
        const paths = new Set(args.files.flatMap(f => [f.path, f.moveTo].filter(Boolean).map(normalizeLocalSourcePath)));
        for (const path of conflicts) paths.add(path);
        hash.update(JSON.stringify(conflicts));
        const contents = new Map();
        for (const source of sources || []) for (const file of source.files) {
            if (paths.has(file.path)) contents.set(file.path, file);
        }
        for (const path of paths) {
            const file = contents.get(path);
            const value = file?.kind === 'image' ? file.blobId : file?.content;
            const kind = file ? file.kind || 'text' : conflicts.includes(path) ? captureWorkspacePath(sources, path).kind : 'absent';
            hash.update(JSON.stringify([kind, value?.length]));
            if (typeof value === 'string') hash.update(value);
        }
        return hash.hex();
    }
    const pendingPath = sources => pending.find(item => fingerprint(item.args, sources, item.conflicts) === item.baselineKey)?.path || '';
    return {
        // A new conflict receipt may reveal that an earlier pending target has
        // changed again. Only compare it here; never give this snapshot to the model.
        checkConflict(snapshot) {
            for (let i = pending.length - 1; i >= 0; i--) {
                const item = pending[i];
                if (fingerprint(item.args, snapshot, item.conflicts) !== item.key) pending.splice(i, 1);
            }
        },
        observe(args, result, sources, conflictSnapshot) {
            if (result?.phase !== 'failed' || !result.issue?.path || !Array.isArray(args?.files)
                || !args.files.every(file => typeof file?.path === 'string' && (!file.moveTo || typeof file.moveTo === 'string'))) return;
            const conflicts = result.conflictPaths || [];
            const key = fingerprint(args, conflictSnapshot ?? sources, conflicts);
            if (failed.has(key)) pending.push({ args, key, conflicts, path: readableCardWorkspacePath(result.issue.path),
                baselineKey: conflictSnapshot ? fingerprint(args, sources, conflicts) : key });
            thisBatch.add(key);
        },
        pendingPath,
        stoppedPath(sources) {
            for (const key of thisBatch) failed.add(key);
            thisBatch.clear();
            const path = pendingPath(sources);
            pending.length = 0;
            return path;
        },
    };
}
