import { compileDefinition } from '../definition/compile.js';
import { clone, equal } from '../engine/data.js';
import { mergeAbortSignals } from '../../../../shared/common/abort-utils.js';
import { difference } from '../engine/difference.js';
import { displayChanges } from '../engine/delta-view.js';
import { initializeRoots, settle } from '../engine/settle.js';
import { variableRoots } from './variables.js';
import { reject, diagnostic } from '../engine/diagnostics.js';
import { validateState } from '../engine/validation.js';
import { checkpoint, digest, makeReceipt, rebase, recordOpeningSeedChanges, restoreOpeningSeeds, rewind, OPENING_SOURCE, isOpeningReceipt } from './history.js';
import { openingInput, openingSeedFields } from '../definition/openings.js';
import type { BeforeUpdate, Compiled, History, HostAdapter, Json, JsonObject, Receipt, Result, RunOptions, Snapshot, Success, SwipeRecord } from '../types.js';
import { modelSource } from '../definition/stages.js';
import { createExtensionRun, type ExtensionHost, type ExtensionBasis } from '../extensions/runtime.js';
import { inspectInput } from '../engine/input.js';

interface StageOptions extends RunOptions { index?: number; replace?: boolean }
interface ApplyOptions extends StageOptions { preview?: boolean; source?: string; beforeUpdate?: BeforeUpdate }
const success = (state: Json): Success => ({ ok: true, state, changes: [], provenance: [], actions: [], diagnostics: [] });

export function createSettlementService<S extends Snapshot>(adapter: HostAdapter<S>, extensionHost?: ExtensionHost) {
    const definitions = new WeakMap<object, Compiled>();
    const assertCurrent = (snapshot: S) => { if (!adapter.isCurrent(snapshot)) {reject('stale-target');} };
    async function authorize({ signal, stage }: RunOptions = {}) {
        await (extensionHost?.requestAuthorization ?? extensionHost?.authorize)?.(adapter.bundle(), signal, stage);
        signal?.throwIfAborted();
    }
    async function checkRestoration(state: Json, signal?: AbortSignal) {
        try {
            const compiled = compileDefinition(adapter.bundle());
            return await validateState(compiled, { bundle: compiled.bundle, state: clone(state), params: {}, signal });
        } catch (error) { return [diagnostic(error)]; }
    }
    async function checkPublicRoots(compiled: Compiled, state: JsonObject, addedRoots: string[], signal?: AbortSignal) {
        const baseline = Object.fromEntries(Object.entries(state).filter(([root]) => !addedRoots.includes(root)));
        compiled.validate(baseline);
        const baselineErrors = clone(compiled.validate.errors ?? []);
        // The public state may lack fields supplied only by a greeting. Keep
        // those existing schema failures out of this step, then validate C in full.
        const publicSchema = ((value: Json) => {
            compiled.validate(value);
            publicSchema.errors = (compiled.validate.errors ?? []).filter(error =>
                !baselineErrors.some(previous => equal(previous, error)));
            return !publicSchema.errors.length;
        }) as Compiled['validate'];
        const issues = await validateState({ ...compiled, validate: publicSchema }, { bundle: compiled.bundle, state, params: {}, signal });
        return issues.filter(issue => {
            if (issue.code === 'state-schema') {return true;}
            const target = issue.target as string[] | undefined;
            const fields = issue.fields as { path: string[] }[] | undefined;
            return target && addedRoots.includes(target[0]) || fields?.some(({ path }) => addedRoots.includes(path[0]));
        });
    }
    async function publish(snapshot: S, history: History, records: SwipeRecord[], result: Success, notify: boolean, hostSaves = false, invalidateFrom?: number): Promise<Success> {
        assertCurrent(snapshot);
        // Validation and publication are synchronous. Only persistence may wait;
        // another selection must be able to restore this state while it waits.
        history.revision++;
        const save = adapter.publish(snapshot, { state: result.state, history, records, ...(invalidateFrom === undefined ? {} : { invalidateFrom }) });
        let persistence: Success['persistence'];
        try { if (!hostSaves) {await save();} }
        catch (error) { const cause = diagnostic(error); persistence = cause.code === 'save-unconfirmed' ? cause : { code: 'save-unconfirmed', cause }; }
        const published = { ...result, committed: true, ...(hostSaves ? {} : { saved: !persistence }), ...(persistence ? { persistence } : {}) };
        if (notify) {
            try { adapter.committed?.(published); }
            catch (error) { published.diagnostics.push({ code: 'notification-failed', cause: diagnostic(error) }); }
        }
        return published;
    }
    async function rollback({ index, signal }: RunOptions & { index?: number } = {}, queuedReply = false): Promise<Success> {
        const snapshot = adapter.capture(index), history = snapshot.history;
        adapter.assertMutable(snapshot, queuedReply); assertCurrent(snapshot); signal?.throwIfAborted();
        if (!history) {reject('not-enabled');}
        const records = clone(snapshot.records), suffix = records.slice(snapshot.index).flatMap(record => record.entries.filter(entry => !isOpeningReceipt(entry)));
        if (queuedReply ? !suffix.length : snapshot.lastReceiptIndex < snapshot.index) {return { ...success(clone(snapshot.state)), saved: true };}
        const state = rewind(history, snapshot.state, suffix);
        records.slice(snapshot.index).forEach(record => {record.entries = record.entries.filter(isOpeningReceipt);});
        // Persist the real rollback before any model call or new rule execution.
        // Failure/cancellation after this point leaves the rolled-back state intact.
        const updated = { ...clone(history), checkpoints: [] };
        restoreOpeningSeeds(updated, suffix);
        const publication = publish(snapshot, updated, records,
            { ...success(state), changes: displayChanges(difference(snapshot.state, state)), version: history.version }, true, false, queuedReply ? undefined : snapshot.index);
        const rolledBack = adapter.capture(snapshot.index);
        const result = await publication;
        assertCurrent(rolledBack); adapter.assertMutable(rolledBack, queuedReply);
        return result;
    }
    async function stage({ index, replace, signal, stage: preparedStage }: StageOptions = {}, runCommitted = true, queuedReply = false, onScript?: ExtensionBasis['onScript']) {
        const snapshot = adapter.capture(index), history = snapshot.history;
        const compiled = compileDefinition(adapter.bundle());
        if (!history) {reject('not-enabled');}
        const records = clone(snapshot.records), target = records[snapshot.index];
        if (!target) {reject('target-missing');}
        adapter.assertMutable(snapshot, queuedReply);
        // Replacement always means the whole floor and its suffix, not one source
        // merged back into already-confirmed later effects. Preview remains read-only.
        const suffix = replace ? records.slice(snapshot.index).flatMap(record => record.entries.filter(entry => !isOpeningReceipt(entry))) : [];
        const start = replace ? rewind(history, snapshot.state, suffix) : clone(snapshot.state);
        assertCurrent(snapshot);
        let consumed = false;
        let executionSnapshot = snapshot;
        let assertExecutionCurrent = () => assertCurrent(executionSnapshot);
        const extensions = createExtensionRun(compiled.bundle, { state: clone(start), target: snapshot.target, signal, onScript,
            assertCurrent: () => assertExecutionCurrent() }, extensionHost, undefined, compiled.tools);
        let candidate: { input: unknown; stage: RunOptions['stage']; prepared?: Json; result: Success } | undefined;
        async function commit(result: Success, source: string, beforeUpdate?: BeforeUpdate): Promise<Success> {
            if (consumed) {reject('stage-consumed');}
            assertCurrent(snapshot); adapter.assertMutable(snapshot, queuedReply); signal?.throwIfAborted();
            if (records.slice(snapshot.index + 1).some(record => record.entries.length)) {reject('stale-target');}
            const receipt = makeReceipt({ before: start, result, source, revision: history!.revision + 1,
                retainParams: target.entries.some(entry => entry.beforeUpdate) });
            if (beforeUpdate) {receipt.beforeUpdate = clone(beforeUpdate);}
            const next = clone(records);
            next[snapshot.index].entries = [...target.entries, receipt];
            const state = result.state;
            const updated: History = { ...clone(history!), version: digest(compiled.bundle), checkpoints: snapshot.index === records.length - 1 && !suffix.length ? clone(history!.checkpoints) : [] };
            recordOpeningSeedChanges(updated, receipt, records, result.displaced);
            consumed = true;
            if (snapshot.index === records.length - 1) {checkpoint(updated, state, snapshot.index, updated.revision + 1);}
            const hostSaves = snapshot.index === records.length - 1 && beforeUpdate !== undefined
                && ['applied', 'rejected', 'skipped'].includes(beforeUpdate.outcome);
            const publication = publish(snapshot, updated, next, { ...result, state, version: updated.version, receipt }, true, hostSaves);
            executionSnapshot = adapter.capture(snapshot.index);
            return publication;
        }
        const staged = {
            ok: true as const, snapshot: clone(start), bundle: clone(compiled.bundle), roots: clone(history.roots), target: snapshot.target,
            assertCurrent: () => assertExecutionCurrent(), extensions,
            async prepare(input: unknown, stage?: RunOptions['stage'], activeSignal?: AbortSignal, checkItem?: (item: JsonObject) => void) {
                const checked = inspectInput(clone(input), compiled, stage, checkItem);
                if (!checked.ok) {return checked;}
                try {
                    const prepared = await extensions.prepare(checked.input, stage, mergeAbortSignals(signal, activeSignal) ?? undefined);
                    return { ok: true as const, prepared };
                } catch (error) {
                    return { ok: false as const, diagnostics: [signal?.aborted || activeSignal?.aborted ? { code: 'cancelled' } : diagnostic(error)], extensions: { calls: clone(extensions.calls) } };
                }
            },
            async recordBefore(outcome: BeforeUpdate): Promise<Success> {
                if (replace && snapshot.lastReceiptIndex >= snapshot.index) {
                    assertCurrent(snapshot); consumed = true;
                    const rolledBack = await rollback({ index: snapshot.index, signal });
                    if (rolledBack.saved === false) {return rolledBack;}
                    signal?.throwIfAborted();
                    return (await stage({ index: snapshot.index, signal })).recordBefore(outcome);
                }
                return commit(success(clone(start)), modelSource('before'), outcome);
            },
            async run(input: unknown, { preview = true, source = 'api', signal: runSignal, stage: updateStage = preparedStage, beforeUpdate, prepared }: ApplyOptions = {}): Promise<Result> {
                if (consumed) {reject('stage-consumed');}
                if (source === OPENING_SOURCE) {reject('source-reserved', { source });}
                assertCurrent(snapshot); adapter.assertMutable(snapshot, queuedReply);
                const activeSignal = mergeAbortSignals(signal, runSignal) ?? undefined;
                if (!preview && prepared !== undefined) {reject('prepared-preview-only');}
                if (!preview) {await authorize({ signal: activeSignal, stage: updateStage }); assertCurrent(snapshot);}
                if (!preview && replace && snapshot.lastReceiptIndex >= snapshot.index) {
                    consumed = true;
                    const rolledBack = await rollback({ index: snapshot.index, signal: activeSignal });
                    if (rolledBack.saved === false) {return rolledBack;}
                    activeSignal?.throwIfAborted();
                    return (await stage({ index: snapshot.index, signal: activeSignal }, runCommitted)).run(input,
                        { preview: false, source, stage: updateStage, signal: activeSignal, beforeUpdate });
                }
                if (!preview) {
                    const checked = inspectInput(clone(input), compiled, updateStage);
                    if (!checked.ok) {return checked;}
                    try {prepared = await extensions.prepare(checked.input, updateStage, activeSignal);}
                    catch (error) {return { ok: false, diagnostics: [diagnostic(error)], extensions: { calls: clone(extensions.calls) } };}
                }
                const result = candidate && candidate.stage === updateStage && equal(candidate.input as Json, input as Json)
                    && equal(candidate.prepared as Json, prepared as Json)
                    ? clone(candidate.result) : await settle(compiled, start, input, { signal: activeSignal, stage: updateStage, prepared });
                const liveDetails = { calls: [...extensions.calls, ...(result.extensions?.calls || [])] };
                if (!result.ok) {return { ...result, ...(liveDetails.calls.length ? { extensions: liveDetails } : {}) };}
                if (Object.keys(result.state as JsonObject).some(root => !history.roots.includes(root))) {reject('unowned-root');}
                assertCurrent(snapshot); activeSignal?.throwIfAborted();
                candidate = { input: clone(input), stage: updateStage, prepared: clone(prepared), result: clone(result) };
                if (preview) {return { ...result, ...(liveDetails.calls.length ? { extensions: liveDetails } : {}), version: digest(compiled.bundle), committed: false };}
                const precedingCalls = extensions.calls.length;
                const published = await commit(result, source, beforeUpdate);
                try { if (runCommitted) {await extensions.committed(published, updateStage, activeSignal, async input => {
                    assertExecutionCurrent(); activeSignal?.throwIfAborted();
                    const next = await stage({ index: snapshot.index, signal: activeSignal }, false, queuedReply);
                    const result = await next.run(input, { preview: false, source: 'script:committed', stage: updateStage, signal: activeSignal });
                    assertExecutionCurrent = next.assertCurrent;
                    assertExecutionCurrent();
                    if (result.ok && result.committed) {
                        published.state = clone(result.state);
                        published.changes = displayChanges(difference(start, published.state));
                        published.actions.push(...clone(result.actions));
                        published.receipt = { ...published.receipt!, revision: result.receipt!.revision, delta: difference(start, published.state), actions: clone(published.actions) };
                        published.provenance.push(...clone(result.provenance));
                        published.diagnostics.push(...clone(result.diagnostics));
                        if (result.saved === undefined) {delete published.saved;} else {published.saved = result.saved;}
                        if (result.persistence) {published.persistence = result.persistence;} else {delete published.persistence;}
                    }
                    return result;
                });} }
                catch (error) { published.diagnostics.push({ ...diagnostic(error), code: 'extension-after-failed' }); }
                const calls = [...extensions.calls.slice(0, precedingCalls), ...(result.extensions?.calls || []), ...extensions.calls.slice(precedingCalls)];
                if (calls.length) {published.extensions = { calls };}
                return published;
            },
        };
        definitions.set(staged, compiled);
        return staged;
    }
    return {
        stage: (options?: StageOptions) => stage(options), rollback, authorize,
        modelStage: (index: number | undefined, signal: AbortSignal | undefined, queued: boolean, onScript: ExtensionBasis['onScript']) =>
            stage({ index, signal, replace: !queued }, true, queued, onScript),
        compiled: (staged: object) => definitions.get(staged)!,
        async recordBefore(index: number, outcome: BeforeUpdate, options: RunOptions = {}) {
            const staged = await stage({ index, replace: true, ...options });
            return staged.recordBefore(outcome);
        },
        async inspect() {
            const snapshot = adapter.capture();
            if (!snapshot.history) {return { ok: false as const, diagnostics: [{ code: 'not-enabled' }] };}
            const bundle = adapter.bundle();
            return { ...success(clone(snapshot.state)), version: digest(bundle), bundle: clone(bundle),
                receipt: snapshot.records[snapshot.index]?.entries.at(-1) };
        },
        async enable({ signal }: RunOptions = {}): Promise<Result> {
            let snapshot = adapter.capture();
            if (snapshot.history) {reject('already-enabled');}
            const compiled = compileDefinition(adapter.bundle());
            if (compiled.definition.openings) {
                const greeting = adapter.capture(0);
                if (!greeting.opening) {reject('opening-start-required');}
                snapshot = greeting;
            }
            await authorize({ signal }); assertCurrent(snapshot);
            const existing = snapshot.state as JsonObject;
            const roots = variableRoots(compiled.definition);
            const owned = Object.fromEntries(roots.filter(root => Object.hasOwn(existing, root)).map(root => [root, existing[root]]));
            const opening = Boolean(compiled.definition.openings && snapshot.opening);
            const base = { ...compiled.definition.initial, ...owned };
            const { state, replaced } = opening ? openingInput(compiled.definition, snapshot.openingIndex ?? snapshot.target.swipeId, base) : { state: base, replaced: [] };
            const result = await settle(compiled, state, [], { signal, initialize: true, existing: owned, replaced });
            if (!result.ok) {return result;}
            assertCurrent(snapshot); signal?.throwIfAborted();
            if (Object.keys(result.state as JsonObject).some(root => !roots.includes(root))) {reject('unowned-root');}
            const seedFields = opening ? openingSeedFields(compiled, base, owned, roots) : [];
            const history: History = { format: 3, roots, version: digest(compiled.bundle), revision: 0, checkpoints: [],
                openingMode: opening ? 'per-swipe' : 'common', ...(seedFields.length ? { openingSeedFields: seedFields } : {}) };
            const records = clone(snapshot.records);
            const receipt = opening ? makeReceipt({ before: base, result, source: OPENING_SOURCE, revision: 1 }) : undefined;
            if (receipt) {
                recordOpeningSeedChanges(history, receipt, records, [...replaced, ...result.displaced ?? []]);
                records[0].entries.push(receipt);
            }
            return publish(snapshot, history, records, { ...result, version: history.version, ...(receipt ? { receipt } : {}) }, false);
        },
        async initializeOpening({ signal }: RunOptions = {}): Promise<Result | undefined> {
            let snapshot = adapter.capture(0);
            const history = snapshot.history;
            if (history?.openingMode !== 'per-swipe' || !snapshot.opening || snapshot.records[0]?.entries.some(isOpeningReceipt)) {return;}
            const compiled = compileDefinition(adapter.bundle());
            const addedRoots = variableRoots(compiled.definition).filter(root => !history.roots.includes(root));
            const roots = [...history.roots, ...addedRoots];
            if (addedRoots.length) {snapshot = adapter.capture(0, addedRoots);}
            await authorize({ signal }); assertCurrent(snapshot);
            const publicStart = snapshot.state as JsonObject;
            let publicState = publicStart;
            if (addedRoots.length) {
                const fresh = addedRoots.filter(root => !Object.hasOwn(publicStart, root));
                if (fresh.length) {
                    const input = { ...publicStart, ...Object.fromEntries(fresh.map(root => [root, compiled.definition.initial[root]])) };
                    const prepared = await initializeRoots(compiled, input, fresh, signal);
                    if (!prepared.ok) {return prepared;}
                    publicState = prepared.state as JsonObject;
                    for (const root of new Set([...Object.keys(publicStart), ...Object.keys(publicState)])) {
                        if (!fresh.includes(root) && !equal(publicStart[root], publicState[root])) {
                            reject('unowned-root', { path: [root] });
                        }
                    }
                }
                const diagnostics = await checkPublicRoots(compiled, publicState, addedRoots, signal);
                if (diagnostics.length) {return { ok: false, diagnostics };}
                assertCurrent(snapshot);
            }
            const { state, replaced } = openingInput(compiled.definition, snapshot.openingIndex ?? snapshot.target.swipeId, publicState);
            const result = await settle(compiled, state, [], { signal, initialize: true, existing: publicState, replaced, seedFields: history.openingSeedFields });
            if (!result.ok) {return result;}
            assertCurrent(snapshot); signal?.throwIfAborted();
            if (Object.keys(result.state as JsonObject).some(root => !roots.includes(root))) {reject('unowned-root');}
            const records = clone(snapshot.records), updated = { ...clone(history), roots, version: digest(compiled.bundle), checkpoints: [] };
            const receipt = makeReceipt({ before: publicState, result, source: OPENING_SOURCE, revision: history.revision + 1 });
            recordOpeningSeedChanges(updated, receipt, records, [...replaced, ...result.displaced ?? []]);
            records[0].entries.push(receipt);
            return publish(snapshot, updated, records, { ...result, changes: displayChanges(difference(publicStart, result.state)), version: updated.version, receipt }, true);
        },
        async apply(input: unknown, options: ApplyOptions = {}) {
            const staged = await stage(options);
            return staged.run(input, { ...options, preview: false });
        },
        async preview(input: unknown, options: ApplyOptions = {}) {
            const staged = await stage(options);
            return staged.run(input, { ...options, preview: true });
        },
        async undo({ index, signal, all = false }: RunOptions & { index?: number; all?: boolean } = {}): Promise<Result> {
            const snapshot = adapter.capture(index), history = snapshot.history, records = clone(snapshot.records);
            adapter.assertMutable(snapshot);
            const target = records[snapshot.index];
            const removable = target ? target.entries.map(isOpeningReceipt).lastIndexOf(false) : -1;
            if (!history || removable < 0) {reject('nothing-to-undo');}
            if (all) {return rollback({ index: snapshot.index, signal });}
            const later = records.slice(snapshot.index + 1).flatMap(record => record.entries);
            const removed = target.entries.splice(removable, 1);
            const state = rewind(history, snapshot.state, [...removed, ...later]);
            records.slice(snapshot.index + 1).forEach(record => {record.entries = [];});
            signal?.throwIfAborted();
            const updated = { ...clone(history), checkpoints: [] };
            restoreOpeningSeeds(updated, [...removed, ...later]);
            return publish(snapshot, updated, records,
                { ...success(state), changes: displayChanges(difference(snapshot.state, state)), version: history.version }, true, false, snapshot.index);
        },
        async restoreSelection(previous: Receipt[], next: Receipt[] = [], { check = false, signal }: RunOptions & { check?: boolean } = {}): Promise<Result | undefined> {
            const snapshot = adapter.capture(), history = snapshot.history;
            if (!history || (!previous.length && !next.length)) {return;}
            const entries = clone(next);
            const updated = { ...clone(history), checkpoints: [] };
            restoreOpeningSeeds(updated, previous);
            const state = rebase(rewind(history, snapshot.state, previous), entries, updated);
            const rebased = new Map(entries.map(entry => [entry.id, entry]));
            const records = snapshot.records.map(record => ({ entries: record.entries.map(entry => rebased.get(entry.id) || entry) }));
            // Publish synchronously: validation warns about the restored state; it never vetoes a native swipe.
            const publication = publish(snapshot, updated, records,
                { ...success(state), changes: displayChanges(difference(snapshot.state, state)), version: history.version }, true);
            const validation = check ? checkRestoration(state, signal) : Promise.resolve([]);
            const [result, restoration] = await Promise.all([publication, validation]);
            return { ...result, restoration };
        },
    };
}
export type SettlementService = ReturnType<typeof createSettlementService>;
