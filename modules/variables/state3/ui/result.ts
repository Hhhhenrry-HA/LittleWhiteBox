import type { Result, Definition, Diagnostic, Pattern, SubmissionItem } from '../types.js';
import type { ErrorObject } from 'ajv';
import { COPY, conditionText, diagnosticHelp, diagnosticLocation, errorText, playerErrorText, parameterIssueText, restorationText } from './copy.js';
import { fieldName, parameterIssues } from '../definition/schema-fields.js';
import type { Timeline } from '../runtime/reply-tasks.js';
import { brief, issueSummary, outcome } from './result-outcome.js';
import { element, expandableText, fold } from './result-elements.js';
import { showChanges, showHistory } from './result-changes.js';
import { taskSummary } from './settlement-progress.js';

export { element };
export { resultLabel, resultStage } from './result-outcome.js';

export function showDiagnostics(root: HTMLElement, diagnostics: Diagnostic[], definition?: Definition, author = false) {
    for (const error of diagnostics) {
        const rule = [...(definition?.rules || []), ...(definition?.constraints || []), ...(definition?.triggers || [])].find(item => item.id === error.rule);
        const location = diagnosticLocation(error, definition), help = diagnosticHelp(error);
        if (location) {root.append(element('p', location));}
        root.append(element('p', [(author ? errorText : playerErrorText)(error, definition), !error.condition && !error.parameters ? rule?.description ?? error.description : undefined].filter(Boolean).join(' ')));
        if (help) {root.append(element('p', help));}
        if (Array.isArray(error.errors) && !error.parameters) {
            const fields = parameterIssues(error.code === 'state-schema' && definition ? definition.schema : {}, error.errors as ErrorObject[]);
            for (const field of fields) {root.append(element('p', parameterIssueText(field)));}
        }
        if (author) {
            const details = element('details'); details.append(element('summary', COPY.details));
            details.append(element('pre', JSON.stringify(error, null, 2)));
            root.append(details);
        }
    }
}
/** Rule check: whether the draft works, and the opening state it produces. */
export function showCheck(root: HTMLElement, result: Result) {
    root.replaceChildren();
    const warnings = result.warnings ?? [];
    const errors = warnings.filter(item => item.finding === 'error').length;
    const title = !result.ok ? COPY.checkFailed : errors ? COPY.reviewErrors(errors) :
        warnings.length ? COPY.reviewCount(warnings.length) : COPY.checkPassed;
    root.append(element('p', title, 'lwb-state3-status'));
    if (!result.ok) {showDiagnostics(root, result.diagnostics, undefined, true);}
    const location = (parts: Pattern) => parts.map(p => typeof p === 'string' ? p : '[' + p.scope + ']').join(' → ');
    for (const issue of warnings) {
        const path = Array.isArray(issue.path) ? location(issue.path) : '';
        const types = Array.isArray(issue.types) ? issue.types.map(t => COPY.parameterTypes[t] || t || '?').join('、') : '';
        let description = issue.code === 'function-missing' ? COPY.checkFunction :
            issue.code === 'unresolved-field' ? COPY.reviewField(path, issue.candidates as string[])
            : issue.code === 'operand-types' ? COPY.reviewTypes(String(issue.operator), types) : COPY.reviewContext;
        const entry = element('section', undefined, 'lwb-state3-extension');
        const { origin, finding, evidence } = issue;
        const heading = [issue.rule && COPY.diagnosticRule(issue.rule)];
        if (typeof issue.action === 'string' && issue.action !== issue.rule) {heading.unshift(COPY.checkAction(issue.action));}
        if (finding) {heading.unshift(COPY.finding[finding]);}
        if (finding && evidence) {
            const labels = (keys: string[]) => keys.map(k => COPY.parameterTypes[k] ?? COPY.checkTypes[k] ?? k).join(COPY.typeChoice);
            const where = issue.operator ? COPY.checkOperand(String(issue.operator), Number(issue.operand) + 1) : path || COPY.checkValue;
            description = issue.code === 'division-zero' ? COPY.checkDivision :
                issue.constraint ? COPY.checkConstraint(where, issue.constraint) :
                COPY.checkMismatch(where, labels(evidence[0].types), labels(issue.expected ?? []));
            if (issue.phase === 'correction-review') {description = COPY.checkReview + description;}
            if (issue.finding === 'conflict') {description += COPY.checkConflict;}
            const index = origin.lastIndexOf('effects');
            if (index >= 0) {heading.push(COPY.checkEffect(Number(origin[index + 1]) + 1));}
        }
        if (heading.some(Boolean)) {entry.append(element('strong', heading.filter(Boolean).join(' · ')));}
        entry.append(element('p', description, 'lwb-state3-source-description'));
        if (issue.binding) {entry.append(element('p', COPY.checkBinding((issue.bindings ?? [issue.binding]).map(location).join('、'))));}
        const parameter = evidence?.[0].parameter;
        if (parameter) {entry.append(element('p', COPY.checkParameter(location(parameter))));}
        const details = element('details');
        details.append(element('summary', COPY.reviewLocation), element('pre', location(origin)));
        for (const use of evidence?.slice(1) ?? []) {details.append(element('pre', COPY.checkUse(location(use.origin))));}
        for (const source of new Set(evidence?.flatMap(item => item.sources.map(location)))) {
            details.append(element('pre', COPY.checkSource(source)));
        }
        for (const condition of issue.conditions ?? []) {
            details.append(element('pre', COPY.checkBranch(location(condition.origin), condition.truth)));
        }
        entry.append(details); root.append(entry);
    }
    if (!result.ok) {return;}
    root.append(element('p', COPY.checkScope), element('p', COPY.checkNext));
    const opening = element('details'); opening.open = !warnings.length;
    opening.append(element('summary', COPY.checkOpening), element('pre', JSON.stringify(result.state, null, 2)));
    root.append(opening);
}

function submissionTitle(item: unknown, definition?: Definition) {
    if (item && typeof item === 'object') {
        if ('action' in item && typeof item.action === 'string') {
            return definition?.actions.find(action => action.id === item.action)?.title ?? item.action;
        }
        if ('path' in item && Array.isArray(item.path) && item.path.every(key => typeof key === 'string')) {
            return fieldName(definition?.schema ?? {}, item.path);
        }
    }
    return COPY.parameterName;
}

function showSubmission(root: HTMLElement, items: SubmissionItem[], definition?: Definition) {
    root.append(fold(COPY.submittedList, body => {
        items.forEach(({ item, status, diagnostics }, index) => {
            const row = fold((index + 1) + '. ' + brief(submissionTitle(item, definition), 48), detail => {
                if (diagnostics) {showDiagnostics(detail, diagnostics, definition);}
                detail.append(element('pre', JSON.stringify(item, null, 2)));
            }, 'lwb-state3-operation');
            row.dataset.status = status;
            row.querySelector('summary')!.append(element('span', COPY.itemStatus[status]));
            body.append(row);
        });
    }, 'lwb-state3-change-group'));
}

function showFailure(root: HTMLElement, result: Result, task?: Timeline, definition?: Definition) {
    const { failure, issue, cancelled } = outcome(result, task);
    if (!failure) {return;}
    const items = 'items' in failure ? failure.items : undefined;
    if (!cancelled && issue) {
        const headline = issueSummary(issue, definition);
        if (items?.length && items.every(item => item.status === 'passed') && issue.operation === undefined) {
            root.append(element('strong', COPY.batchCheck));
        }
        root.append(element('p', brief(headline, 140), 'lwb-state3-cause'));
    }
    const effect = task?.rewound ? COPY.rollbackEffect : items?.length ? COPY.failedBatch(items.length) : COPY.failed;
    root.append(element('p', effect, 'lwb-state3-effect'));
    if (result.breakdown?.length) {root.append(element('p', COPY.keptEdits));}
    const condition = issue?.condition;
    if (condition?.kind === 'function' || condition?.kind === 'any') {
        root.append(fold(COPY.conditionDetails, body => body.append(element('p', conditionText(condition)))));
    }
    if (items?.length) {showSubmission(root, items, definition);}
    if (!cancelled && failure.diagnostics.length) {
        const details = element('details');
        details.append(element('summary', COPY.failureDetails));
        showDiagnostics(details, failure.diagnostics, definition);
        root.append(details);
    }
}

export function showResult(root: HTMLElement, result: Result, definition?: Definition, author = false, task?: Timeline, floor = false) {
    root.replaceChildren();
    const { title, failure, unsaved, tone } = outcome(result, task);
    const status = element('p', title, 'lwb-state3-status');
    status.setAttribute('role', 'status');
    status.dataset.tone = tone;
    root.append(status);
    if (unsaved) {
        const pending = task?.rewound && result.ok && !result.receipt;
        root.append(element('p', failure ? COPY.failurePending : pending ? COPY.rollbackPending : COPY.unconfirmed));
    }
    if (floor && failure) {showFailure(root, result, task, definition);}
    if (task?.steps.length) {
        root.append(element('p', taskSummary(task), 'lwb-state3-summary'));
    }
    if (!result.ok) {
        if (!floor) {showDiagnostics(root, result.diagnostics, definition, author);}
        showHistory(root, result.breakdown, definition, true);
        return;
    }
    if (!result.committed && result.changes.length) {root.append(element('p', COPY.previewed));}
    if (result.restoration?.length) {
        const warning = element('div'); warning.setAttribute('role', 'alert');
        for (const issue of result.restoration) {warning.append(element('p', restorationText(issue)));}
        if (result.restoration.some(issue => ['constraint', 'state-schema'].includes(issue.code))) {warning.append(element('p', COPY.conflictHelp));}
        root.append(warning);
    }
    showDiagnostics(root, result.diagnostics, definition, author);
    if ((!floor || !failure) && result.receipt?.beforeUpdate?.diagnostics.length) {
        showDiagnostics(root, result.receipt.beforeUpdate.diagnostics, definition, author);
    }
    if (task?.noChangeReason && task.unchanged) {
        const reason = COPY.aiJudgment(task.noChangeReason);
        root.append(expandableText(reason, brief(reason, 64), 'lwb-state3-reason'));
    }
    if (result.actions.length && !failure) {
        root.append(element('p', [COPY.actionsApplied(result.actions.length), !result.changes.length && COPY.noNetChange].filter(Boolean).join(' · '), 'lwb-state3-count'));
    }
    showChanges(root, result, definition, task, floor);
    if (!result.changes.length && !result.actions.length && (!result.committed || result.restoration)) {
        root.append(element('p', COPY.empty));
    }
}
