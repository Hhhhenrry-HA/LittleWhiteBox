import { AGENT_API_COPY } from '../../agent-core/api-roles.js';
import { observeBackgroundTask } from '../../../shared/common/async-errors.js';

/** @param {HTMLSelectElement} select */
export function bindVariableApiModel(select) {
    const output = document.createElement('small');
    output.setAttribute('role', 'status');
    output.style.overflowWrap = 'anywhere';
    output.style.minWidth = '0';
    let revision = 0;
    async function update() {
        const generation = ++revision;
        const role = select.value;
        output.textContent = '';
        try {
            const status = await window.xiaobaixAgent?.getStatus();
            if (generation === revision) output.textContent = status?.[role]?.model || AGENT_API_COPY.missing(role);
        } catch (error) {
            if (generation === revision) output.textContent = error.message;
        }
    }
    const refresh = () => { observeBackgroundTask(update(), { source: import.meta.url, operation: 'refreshApiModel' }); };
    select.addEventListener('change', refresh);
    refresh();
    async function configure() {
        const parent = select.closest('dialog');
        const lifetime = new AbortController();
        const close = () => lifetime.abort();
        const active = () => parent.open && select.isConnected && !lifetime.signal.aborted;
        parent.addEventListener('close', close);
        const role = select.value;
        try {
            const { openVariableApiDialog } = await import('./agent-api-dialog.js');
            if (!active()) return;
            await openVariableApiDialog(role, lifetime.signal, active);
            if (active()) { refresh(); select.focus(); }
        } catch (error) {
            if (active()) throw error;
        } finally {
            parent.removeEventListener('close', close);
        }
    }
    return { element: output, configure };
}
