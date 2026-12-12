import { COPY } from './copy.js';
import { element } from './result.js';
import type { Step, Timeline } from '../runtime/reply-tasks.js';

function stepLabel(step: Step) {
    if (!step.progress) {return COPY.steps[step.phase] ?? COPY.phaseLabel(step);}
    const reason = step.reason && COPY.retryReasons[step.reason] || (step.phase === 'correcting' ? COPY.retryRules
        : step.phase === 'requesting' ? step.reason ? COPY.retryReason(step.status) : COPY.retryFormat : '');
    return [reason, COPY.phaseLabel(step)].filter(Boolean).join(' · ');
}

export function showProgress(main: HTMLElement, task: Timeline, retry?: 'local' | 'model' | 'save') {
    const last = task.steps.at(-1)!;
    const details = element('details', undefined, 'lwb-state3-progress');
    details.open = last.phase !== 'success';
    details.append(element('summary', COPY.timeline));
    for (const step of task.steps) {
        const row = element('div');
        row.append(element('time', new Date(step.at).toTimeString().slice(0, 8)), element('span', stepLabel(step)));
        details.append(row);
    }
    if (retry) {details.append(element('p', retry === 'save' ? COPY.retryDisk : retry === 'local' ? COPY.retryLocal : COPY.retryPaid));}
    if (task.finished) {main.append(details); return;}
    const status = element('p', undefined, 'lwb-state3-status');
    const tick = () => {status.textContent = COPY.elapsed(stepLabel(last), Math.floor((Date.now() - last.at) / 1000));};
    tick();
    main.append(status, details);
    return setInterval(tick, 1000);
}
