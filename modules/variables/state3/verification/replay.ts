import type { Bundle, Condition, Diagnostic, Result } from '../types.js';
import { preparedFor, type FailureRecord } from '../runtime/failure-record.js';
import { digest } from '../definition/digest.js';
import { compileDefinition } from '../definition/compile.js';
import { equal } from '../engine/data.js';
import { calculationCause, diagnostic, reject, retryableCalculation } from '../engine/diagnostics.js';
import { assertOwnedRoots } from '../engine/validation.js';
import { inspectInput } from '../engine/input.js';
import { settle } from '../engine/settle.js';
import { checkOperands } from '../model/tools.js';
import { activeScript } from '../extensions/definition.js';
import { checkResult, canExpectRejection, verdict } from './expect.js';
import { parseRequest, type ExpectedCondition, type Step } from './request.js';
import { replayTrace, type TraceOptions } from './replay-trace.js';

export interface ReplayOptions extends TraceOptions { attempt?: number; signal?: AbortSignal; expect?: Step['expect'] }

// Keep structural evidence. Localized titles, field labels and descriptions
// do not belong in a verifyDraft expectation.
function conditionReason(condition: Condition): ExpectedCondition {
    if (condition.kind === 'function') {
        return { kind: condition.kind, id: condition.id, expected: condition.expected,
            ...(condition.denial ? { denial: { code: condition.denial.code } } : {}) };
    }
    if (condition.kind === 'any') {return { kind: condition.kind, conditions: condition.conditions.map(conditionReason) };}
    const operand = ({ kind, path, value, before }: Extract<Condition, {kind: 'value'}>['operand']) =>
        ({ kind, path, value, ...(kind === 'field' ? { before: !!before } : {}) });
    if (condition.kind === 'comparison') {return { ...condition, left: operand(condition.left), right: operand(condition.right) };}
    return { ...condition, operand: operand(condition.operand) };
}

function reason({ code, operation, action, rule, path, member, condition, parameters, errors }: Diagnostic) {
    return { code, operation, action, rule, member, path: Array.isArray(path) && path.length ? path : undefined,
        condition: condition && conditionReason(condition),
        parameters: parameters?.map(({ keyword, path, params }) => ({ keyword, path, ...(Object.keys(params).length ? { params } : {}) })),
        errors: Array.isArray(errors) ? errors.map(({ keyword, schemaPath, instancePath, params }) => ({
            keyword, schemaPath, instancePath, ...(params && Object.keys(params).length ? { params } : {}),
        })) : undefined };
}

function evidence(issue: Diagnostic): object {
    const { origin, path, functionId, reason: detail, cause, field, target, actual, blame, stage, conflicting } = issue;
    return { ...reason(issue), origin, path, functionId, detail, field, target, actual, blame, stage, conflicting,
        cause: cause && typeof cause === 'object' && 'code' in cause ? evidence(cause as Diagnostic) : undefined };
}

function request(record: FailureRecord, input: unknown[], expect: unknown, attempt?: number) {
    const { target, state, stage } = record;
    const prepared = preparedFor(record, attempt);
    return parseRequest(JSON.parse(JSON.stringify({ cases: [{ name: stage + '-' + (target.floor + 1), state,
        steps: [{ stage, input, prepared, expect }] }] })));
}

export function canExportCheck(record: FailureRecord) {
    const attempt = record.attempts.at(-1);
    const check = attempt?.check;
    return !!attempt?.submission && !!check && ['input', 'settlement'].includes(check.point)
        && canExpectRejection(check.diagnostics);
}

export function regressionCase(record: FailureRecord) {
    if (!canExportCheck(record)) {reject('failure-no-check');}
    const attempt = record.attempts.at(-1)!;
    const compiled = compileDefinition(record.bundle);
    if (!compiled.validate(record.state)) {reject('failure-no-check');}
    return request(record, attempt.submission!.state, { reject: attempt.check!.diagnostics.map(reason) });
}

// Same AI operand checks, settlement and live root ownership. No host, tools,
// prepare/committed invocation, publication, network request or retry.
export async function replayRecord(record: FailureRecord, options: ReplayOptions = {}, draft?: Bundle) {
    const { attempt = record.attempts.length - 1, signal, expect } = options;
    const turn = record.attempts[attempt];
    const check = turn?.check;
    const incomplete = (diagnostics: Diagnostic[]) => ({ status: 'incomplete' as const, attempt, diagnostics });
    if (!turn) {return incomplete(attempt === -1 ? record.diagnostics : [{ code: 'failure-attempt' }]);}
    if (!turn.submission || !check || !['input', 'settlement'].includes(check.point)) {
        return incomplete(check?.diagnostics ?? (attempt === record.attempts.length - 1 ? record.diagnostics : [{ code: 'failure-no-submission' }]));
    }
    const input = turn.submission.state;
    const { stage, state, roots } = record;
    const prepared = preparedFor(record, attempt);
    try {
        signal?.throwIfAborted();
        const compiled = compileDefinition(draft ?? record.bundle);
        const version = digest(compiled.bundle);
        const trace = replayTrace(options);
        const inspected = inspectInput(structuredClone(input), compiled, stage, checkOperands);
        let result: Result;
        if (inspected.ok) {
            const prepares = activeScript(compiled.bundle, 'prepare');
            if (prepares && prepared === undefined || !prepares && prepared !== undefined) {return incomplete([{ code: 'prepared-missing' }]);}
            result = await settle(compiled, state, input, { stage, signal, prepared }, trace.watch);
            if (result.ok) {assertOwnedRoots(result.state, roots);}
        } else {result = inspected;}
        signal?.throwIfAborted();
        const { diagnostics } = result;
        // The original run can faithfully reproduce an absent field. A new
        // draft cannot claim success (or an intended refusal) on that basis.
        if (draft && trace.missingPreparation) {
            return { ...incomplete([trace.missingPreparation]), version, trace: trace.report() };
        }
        if (diagnostics.some(item => retryableCalculation(item)
            || ['function_worker_unavailable', 'function_aborted', 'prepared-missing', 'cancelled'].includes(calculationCause(item).code))) {
            return incomplete(diagnostics);
        }
        const matched = !result.ok && check.point === (inspected.ok ? 'settlement' : 'input')
            && equal(diagnostics.map(evidence), check.diagnostics.map(evidence))
            && equal(result.items?.map(item => item.status), check.items?.map(item => item.status));
        const checked = expect && await checkResult(compiled, state, result, request(record, input, expect, attempt).cases[0].steps[0].expect);
        const status = draft ? checked ? verdict(checked.checks) : result.ok ? 'accepted' : 'rejected' : matched ? 'reproduced' : 'different';
        return { status, attempt, version, matched, diagnostics, checks: checked?.checks, trace: trace.report(),
            ...(result.ok ? { changes: result.changes } : { statuses: result.items?.map(item => item.status) }) };
    } catch (error) {
        return incomplete([signal?.aborted ? { code: 'cancelled' } : diagnostic(error)]);
    }
}
