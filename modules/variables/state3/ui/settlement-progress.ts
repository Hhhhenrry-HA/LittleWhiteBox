import { COPY, playerErrorText, parameterIssueText, providerErrorText } from './copy.js';
import { parameterIssues } from '../definition/schema-fields.js';
import type { Definition, Result } from '../types.js';
import type { ErrorObject } from 'ajv';
import { element, expandableText, fold } from './result-elements.js';
import { brief, issueSummary, outcome } from './result-outcome.js';
import type { Step, Timeline } from '../runtime/reply-tasks.js';

function stepLabel(step: Step, definition?: Definition) {
    if (step.submitted !== undefined) {return step.submitted ? (step.resubmitted ? COPY.submittedAgain : COPY.submitted)(step.submitted) : step.withdrawn ? COPY.withdrawn : COPY.submittedEmpty;}
    if (!step.progress) {return COPY.steps[step.phase] ?? COPY.phaseLabel(step);}
    const issue = step.issue;
    if (issue) {
        const fields = issue.code === 'state-schema' && Array.isArray(issue.errors)
            ? parameterIssues(definition?.schema ?? {}, issue.errors as ErrorObject[]).map(parameterIssueText) : [];
        const reason = issue.code === 'constraint' ? issue.description : fields.length ? fields.join('；') : playerErrorText(issue, definition);
        return [reason, COPY.phaseLabel(step)].filter(Boolean).join(' · ');
    }
    const reason = step.phase === 'requesting' ? step.reason ? providerErrorText({ code: step.reason, status: step.status }) : COPY.retryFormat
        : step.reason && COPY.retryReasons[step.reason] || (step.phase === 'correcting' ? COPY.retryRules : '');
    return [reason, COPY.phaseLabel(step)].filter(Boolean).join(' · ');
}

export function taskSummary(task: Timeline) {
    const duration = (task.steps.at(-1)!.at - task.steps[0].at) / 1000;
    return COPY.summary(task.requests ?? 0, task.corrections ?? 0, Math.round(duration * 10) / 10, task.local, task.resumed);
}

export function showProgress(main: HTMLElement, task: Timeline, definition?: Definition) {
    const last = task.steps.at(-1)!;
    const status = element('p', undefined, 'lwb-state3-status');
    status.setAttribute('role', 'status');
    const tick = () => {
        status.textContent = COPY.elapsed(brief(stepLabel(last, definition)), Math.floor((Date.now() - last.at) / 1000));
    };
    tick();
    main.append(status);
    return setInterval(tick, 1000);
}

// A transport retry, a tool exchange and a correction can all start requests.
// Only actual dispatches start rows. Calculation and save retries stay local.
export function showProcess(main: HTMLElement, task: Timeline, result?: Result, definition?: Definition) {
    const { title, issue } = outcome(result, task);
    const last = task.steps.at(-1)!;
    if (task.finished) {main.append(element('p', taskSummary(task), 'lwb-state3-summary'));}
    const starts = task.steps.flatMap((step, i) => step.phase === 'sent' ? [i] : []);
    starts.forEach((start, i) => {
        const end = starts[i + 1];
        const steps = task.steps.slice(start, end);
        const processed = steps.find(step => step.phase === 'processing');
        const submission = steps.find(step => step.submitted !== undefined);
        const correction = steps.find(step => step.phase === 'correcting');
        const retry = steps.find(step => step.phase === 'requesting' && step.progress);
        const finish = processed ?? retry ?? (end !== undefined ? task.steps[end] : task.finished ? last : undefined);
        const row = element('section', undefined, 'lwb-state3-request');
        const head = element('div');
        head.append(element('strong', COPY.requestNumber(i + 1)));
        if (finish) {head.append(element('span', COPY.requestTime(finish.at - task.steps[start].at)));}
        row.append(head);
        if (submission) {row.append(element('small', stepLabel(submission, definition)));}
        const reason = correction ? stepLabel(correction, definition)
            : retry ? stepLabel(retry, definition)
                : end !== undefined ? steps.some(step => step.phase === 'tool') ? COPY.toolResponse : COPY.retryTransport
                    : !task.finished ? stepLabel(last, definition)
                        : issue ? [title, issueSummary(issue, definition)].join(' · ') : title;
        row.append(expandableText(reason, brief(reason, 84)));
        main.append(row);
    });
    if (!starts.length && task.finished) {main.append(element('strong', title));}
    main.append(fold(COPY.fullTimeline, body => {
        for (const step of task.steps) {
            const row = element('div');
            const label = step === last && task.finished ? [title, issue && issueSummary(issue, definition)].filter(Boolean).join(' · ') : stepLabel(step, definition);
            row.append(element('time', new Date(step.at).toTimeString().slice(0, 8)), element('span', label));
            body.append(row);
        }
    }, 'lwb-state3-progress'));
}
