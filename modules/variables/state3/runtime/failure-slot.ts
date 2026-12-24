import type { ChatMessage, Context } from './host.js';
import { parseFailureFile, preparedFor, type FailureRecord } from './failure-record.js';
import type { Json, Path, Result } from '../types.js';
import { getAt } from '../engine/data.js';
import { reject } from '../engine/diagnostics.js';
import { replayRecord, regressionCase, canExportCheck, type ReplayOptions } from '../verification/replay.js';
import { variableBundleFromFiles } from '../definition/card-files.js';
import type { Draft } from '../definition/authoring.js';

export const DIAGNOSTIC_BUDGET = 4 * 1024 * 1024;
const encoder = new TextEncoder();
export const dataSize = (value: unknown) => encoder.encode(JSON.stringify(value)).byteLength;
type ReadOptions = { part?: 'state' | 'bundle' | 'prepared' | 'tools' | 'diagnostics'; path?: Path; attempt?: number; operation?: number };
const identity = (result: Result) => result.ok && result.receipt ? result.receipt : result;

function summary(record: FailureRecord, id: string, imported: boolean) {
    const { stage, target, time, version, rejected } = record;
    return { id, imported, stage, target: { floor: target.floor, swipeId: target.swipeId }, time, version, rejected,
        code: record.diagnostics[0].code, canExportCheck: canExportCheck(record),
        attempts: record.attempts.map(({ request, submission, tool, check, transport }, index) => ({
            index, request, tool, transport, count: submission?.state.length, point: check?.point,
            issueCount: check?.diagnostics.length, issues: check?.diagnostics.slice(0, 4).map(({ code, operation, action, rule }) =>
                ({ code, operation: typeof operation === 'number' ? operation : undefined,
                    action: typeof action === 'string' ? action.slice(0, 96) : undefined, rule: typeof rule === 'string' ? rule.slice(0, 96) : undefined })),
        })) };
}

// The only retained snapshot is a detached JSON payload. UI and tools keep
// just its identity. In particular no callback holds the previous payload.
export function createFailureSlot(context: () => Context, changed: () => void) {
    let slot: { bytes: Uint8Array; info: ReturnType<typeof summary>; avatar: string; results: WeakSet<object>; current(): boolean } | undefined;
    function prune() {if (slot && !slot.current()) {slot = undefined;}}
    function requireSlot(id: string) {
        prune();
        if (!slot || slot.info.id !== id) {reject('failure-expired');}
        return slot;
    }
    const text = (id: string) => new TextDecoder().decode(requireSlot(id).bytes);
    const read = (id: string): FailureRecord => JSON.parse(text(id));
    function capture(record: FailureRecord, message?: ChatMessage, sameVersion?: () => boolean) {
        const json = JSON.stringify(record);
        const bytes = encoder.encode(json);
        if (bytes.byteLength > DIAGNOSTIC_BUDGET) {
            if (!message) {reject('failure-large');}
            return { overflow: json };
        }
        const { chat, chatId, characters, characterId } = context();
        const avatar = characters[characterId]?.avatar;
        const id = Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('');
        slot = { bytes, avatar, info: summary(record, id, !message), results: new WeakSet(), current() {
            const now = context();
            return now.chat === chat && now.chatId === chatId && now.characters[now.characterId]?.avatar === avatar
                && (!message || now.chat.includes(message) && !!sameVersion?.());
        } };
        return { id };
    }
    async function replay(id: string, options: ReplayOptions = {}, draft?: Draft) {
        const entry = requireSlot(id);
        if (draft && draft.avatar !== entry.avatar) {reject('stale-target');}
        const bundle = draft && variableBundleFromFiles(draft.root, draft.files);
        const report = await replayRecord(read(id), options, bundle);
        requireSlot(id);
        return report;
    }
    return {
        capture, prune, clear() {slot = undefined;},
        bind(id: string | undefined, result: Result) {
            if (slot && slot.info.id === id) {slot.results.add(identity(result));}
        },
        owns(result: Result) {return slot?.results.has(identity(result));},
        get bytes() {return slot?.bytes.byteLength ?? 0;},
        listFailures() {prune(); return slot ? [structuredClone(slot.info)] : [];},
        getFailure(id: string, options: ReadOptions = {}) {
            const { part, path, attempt, operation } = options;
            if (part === undefined && attempt === undefined) {return structuredClone(requireSlot(id).info);}
            const record = read(id);
            if (part !== undefined) {
                if (!['state', 'bundle', 'prepared', 'tools', 'diagnostics'].includes(part)) {reject('failure-part');}
                if (part === 'prepared' && attempt !== undefined && !record.attempts[attempt]) {reject('failure-attempt');}
                const source = part === 'prepared' ? preparedFor(record, attempt) : record[part];
                return getAt(source as Json | undefined, path ?? []);
            }
            const turn = record.attempts[attempt!];
            if (!turn) {reject('failure-attempt');}
            if (operation === undefined) {return turn;}
            const state = turn.submission?.state;
            if (!state || !Object.hasOwn(state, operation)) {reject('failure-operation');}
            return { item: state[operation], ...turn.check?.items?.[operation] };
        },
        replayFailure: (id: string, options?: ReplayOptions) => replay(id, options),
        verifyFailure: (id: string, draft: Draft, options?: ReplayOptions) => replay(id, options, draft),
        exportFile(id: string, asCheck = false) {return asCheck ? JSON.stringify(regressionCase(read(id)), null, 2) : text(id);},
        importFile(json: string) {
            if (encoder.encode(json).byteLength > DIAGNOSTIC_BUDGET) {reject('failure-large');}
            const { id } = capture(parseFailureFile(json));
            changed();
            return id!;
        },
    };
}
export type FailureSlot = ReturnType<typeof createFailureSlot>;
