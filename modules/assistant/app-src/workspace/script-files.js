import { readableCardWorkspacePath, storedCardWorkspacePath } from '../../../card-workspace/paths.js';
import { normalizeLocalDirectoryPath } from '../../shared/local-workspace-kernel.js';
import { workspaceReadEntries } from '../../shared/workspace-preconditions.js';
import { INTERNAL_WORKSPACE_TOOL_NAMES } from '../../shared/workspace-protocol.js';

// A script may read every line yet return only a count. Keep its read evidence
// within this invocation rather than marking the whole file as read by the model.
export function createWorkspaceScriptFiles({ runId, signal, readWorkspace, flush, callHostTool }) {
    const seen = new Map();
    const observe = entries => { for (const { path, expected } of entries) seen.set(path, expected); };
    const batch = INTERNAL_WORKSPACE_TOOL_NAMES.BATCH_WRITE_FILES;
    return Object.freeze({
        async list(directory = 'local/') {
            const prefix = normalizeLocalDirectoryPath(storedCardWorkspacePath(directory));
            if (!prefix) throw new Error(`local_path_required: ${directory}`);
            const { localSources } = await readWorkspace();
            return localSources.flatMap(source => source.files.filter(file => file.path.startsWith(prefix))
                .map(file => readableCardWorkspacePath(file.path)));
        },
        async read(publicPath) {
            const path = storedCardWorkspacePath(publicPath);
            if (!await flush({ toolName: 'Write', args: { path } })) throw new Error(`workspace_unsaved_changes: ${publicPath}`);
            const { localSources } = await readWorkspace();
            const entries = workspaceReadEntries(localSources, path);
            observe(entries);
            const { kind, file } = entries.find(item => item.scope === 'entry').expected;
            if (kind === 'directory') throw new Error(`Expected a text file, found a directory: ${publicPath}`);
            if (kind === 'absent') throw new Error(`local_file_not_found: ${publicPath}`);
            if (file.kind === 'image') throw new Error(`unsupported_text_file: ${publicPath}`);
            return file.content;
        },
        async write(files) {
            const args = { files: files.map(({ path, content }) => {
                if (typeof content !== 'string') throw new TypeError(`Expected text content: ${path}`);
                return { path: storedCardWorkspacePath(path), content };
            }) };
            const result = await callHostTool(batch, args, { runId, signal, scriptReads: new Map(seen),
                onWorkspaceObserved: observe });
            if (!result.ok) {
                const paths = (result.conflictPaths || []).map(readableCardWorkspacePath);
                throw Object.assign(new Error([result.error, ...paths].join(': ')), { code: result.error, details: { paths } });
            }
            return result.paths.map(readableCardWorkspacePath);
        },
    });
}
