import type { Bundle, Diagnostic, ExtensionTrace, Failure, Json, SubmissionItem, UpdateStage } from '../types.js';
import type { Submission } from '../model/updater.js';
import type { Timeline } from './reply-tasks.js';
import type { SettlementService } from './service.js';
import { digest } from '../definition/digest.js';
import { compileDefinition } from '../definition/compile.js';
import { assertJson } from '../engine/data.js';
import { reject } from '../engine/diagnostics.js';

// A stage also owns the host, pending saves and callbacks. Only borrow it until
// completion; the failure slot must never keep the running stage or chat alive.
export type Basis = Pick<Awaited<ReturnType<SettlementService['stage']>>, 'snapshot' | 'bundle' | 'roots' | 'target' | 'extensions'>;
export type AttemptPhase = 'submission' | 'input' | 'prepare' | 'settlement' | 'publish';
export type ObserveUpdate = (index: number, event: { staged: Basis } | { point: AttemptPhase; result: Failure }) => void;
export interface AttemptCheck {
    point: AttemptPhase;
    items?: Omit<SubmissionItem, 'item'>[];
    diagnostics: Diagnostic[];
}
interface Attempt {
    request?: number;
    submission?: Submission;
    check?: AttemptCheck;
    tool?: boolean;
    transport?: { code?: string; status?: number };
}
export interface FailureRecord {
    format: 'state3-failure-1';
    version: string;
    bundle: Bundle;
    state: Json;
    roots: string[];
    target: Basis['target'];
    stage: UpdateStage;
    time: number;
    prepared?: Json;
    tools: Pick<ExtensionTrace, 'name' | 'input' | 'output' | 'error'>[];
    attempts: Attempt[];
    diagnostics: Diagnostic[];
    rejected: boolean;
}

// The stage produces preparation once. Only attempts that passed prepare
// were allowed to use it; an earlier input error never saw a later quote.
export function preparedFor(record: FailureRecord, index = record.attempts.length - 1) {
    const point = record.attempts[index]?.check?.point;
    return point === 'settlement' || point === 'publish' ? record.prepared : undefined;
}

// Never include provider bodies, undecodable response text or a host script's
// invocation context (which contains the passage and another copy of state).
function evidence(issue: Diagnostic): Diagnostic {
    const { code, reason, cause } = issue;
    if (code === 'model-request' || code === 'model-delivery-unknown') {
        const provider = cause as Diagnostic | undefined;
        return { code, cause: { code: provider?.code, status: provider?.status } };
    }
    if (code === 'model-submission' && reason !== 'conflicting-operands') {
        return { code, reason, operation: issue.operation, errors: issue.errors, conflicting: issue.conflicting };
    }
    if (code === 'extension-execution') {return { code, path: issue.path, extension: issue.extension, message: issue.message };}
    return issue;
}

export function attemptCheck(point: AttemptPhase, result: Failure): AttemptCheck {
    return { point, diagnostics: result.diagnostics.map(evidence),
        items: result.items?.map(({ status, diagnostics }) => ({ status, diagnostics: diagnostics?.map(evidence) })) };
}

export function failureRecord(task: Timeline, basis: Basis, diagnostics: Diagnostic[], rejected: boolean): FailureRecord {
    const attempts: Attempt[] = [];
    let active: Attempt | undefined;
    for (const step of task.steps) {
        if (step.phase === 'sent') {
            active = { request: attempts.length + 1 };
            attempts.push(active);
        }
        if (!active && (step.submission || step.check)) {active = {}; attempts.push(active);}
        if (!active) {continue;}
        if (step.submission) {active.submission = step.submission;}
        if (step.check) {active.check = step.check;}
        if (step.phase === 'tool') {active.tool = true;}
        if (step.phase === 'requesting' && step.progress) {active.transport = { code: step.reason, status: step.status };}
    }
    const { target, snapshot, roots, bundle, extensions } = basis;
    return {
        format: 'state3-failure-1', version: digest(bundle), bundle, roots, target, stage: task.stage,
        time: task.steps.at(-1)!.at, state: snapshot, rejected, attempts, diagnostics: diagnostics.map(evidence),
        prepared: extensions.calls.find(call => call.kind === 'prepare')?.output,
        tools: extensions.calls.flatMap(({ kind, name, input, output, error }) => kind === 'tool' ? [{ name, input, output, error }] : []),
    };
}

export function parseFailureFile(text: string): FailureRecord {
    let value: FailureRecord;
    try {value = JSON.parse(text);} catch {reject('failure-file');}
    const issues = (list: Diagnostic[]) => Array.isArray(list) && list.length > 0
        && list.every(item => typeof item?.code === 'string' && item.code.length > 0);
    if (value?.format !== 'state3-failure-1' || !['before', 'after'].includes(value.stage)
        || !Number.isSafeInteger(value.target?.floor) || !Number.isSafeInteger(value.target?.swipeId)
        || value.target.floor < 0 || value.target.swipeId < 0
        || !Number.isSafeInteger(value.time) || typeof value.rejected !== 'boolean'
        || !value.state || typeof value.state !== 'object' || Array.isArray(value.state)
        || !Array.isArray(value.roots) || value.roots.some(root => typeof root !== 'string')
        || !issues(value.diagnostics) || !Array.isArray(value.attempts) || !Array.isArray(value.tools)
        || value.tools.some(tool => typeof tool?.name !== 'string' || !Object.hasOwn(tool, 'input'))) {reject('failure-file');}
    assertJson(value as unknown);
    for (const attempt of value.attempts) {
        if (!attempt || typeof attempt !== 'object' || Array.isArray(attempt)
            || attempt.request !== undefined && !Number.isSafeInteger(attempt.request)
            || attempt.tool !== undefined && typeof attempt.tool !== 'boolean'
            || attempt.submission !== undefined && !Array.isArray(attempt.submission?.state)) {reject('failure-file');}
        const check = attempt.check;
        if (check === undefined) {continue;}
        if (!['settlement', 'input', 'submission', 'publish', 'prepare'].includes(check?.point) || !issues(check.diagnostics)
            || check.items !== undefined && (!Array.isArray(check.items) || check.items.length !== attempt.submission?.state.length
                || check.items.some(item => !['static-passed', 'passed', 'rejected', 'unchecked'].includes(item?.status)
                    || item.diagnostics !== undefined && !issues(item.diagnostics)))) {reject('failure-file');}
    }
    if (digest(compileDefinition(value.bundle).bundle) !== value.version) {reject('failure-file');}
    return value;
}
