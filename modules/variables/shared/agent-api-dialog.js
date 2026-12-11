import { agentApiRole, AGENT_API_COPY } from '../../agent-core/api-roles.js';
import { normalizeAgentConfig } from '../../agent-core/config.js';
import { loadSharedAgentSettings, saveSharedAgentSettings } from '../../agent-core/settings-repository.js';
import { createAgentSettingsPanel, pullModelsForProvider } from '../../agent-core/ui/settings-panel.js';
import { buildAgentSettingsPanelMarkup, syncAgentSettingsPanelFeedback, getAgentConfigSaveButtonState } from '../../agent-core/ui/settings-markup.js';
import { createSaveFeedback } from '../../agent-core/ui/save-feedback.js';
import surfaceCss from '../../agent-core/ui/settings-surface.css?inline';
import dialogCss from './agent-api-dialog.css?inline';

const COPY = Object.freeze({ back: '返回变量设置' });

// Both variable versions edit the shared presets here; the caller keeps its own
// update choice and dialog alive. Drafts and model-list requests end on close.
export async function openVariableApiDialog(role, signal, active) {
    const configPage = agentApiRole(role);
    const config = normalizeAgentConfig(await loadSharedAgentSettings());
    if (!active()) return;
    const state = { config, configPage, configDraft: null, configDirty: false,
        configFormSyncPending: true, configSave: { status: 'idle' }, pullStateByProvider: {} };
    const dialog = document.createElement('dialog');
    dialog.className = 'xb-variable-api-dialog xb-agent-settings-surface';
    dialog.setAttribute('aria-label', AGENT_API_COPY.configure);
    const style = document.createElement('style');
    style.textContent = surfaceCss + dialogCss;
    const header = document.createElement('header');
    const title = document.createElement('h2');
    title.textContent = AGENT_API_COPY.configure;
    const back = document.createElement('button');
    back.type = 'button'; back.textContent = COPY.back;
    header.append(title, back);
    const form = document.createElement('main');
    // eslint-disable-next-line no-unsanitized/property -- First-party shared form renderer; user values are assigned through form properties.
    form.innerHTML = buildAgentSettingsPanelMarkup({ activePage: configPage,
        showAssistantPermissions: false, showWebSettings: false, showInlineToast: false, delegatePresetHint: '' });
    const notice = document.createElement('output');
    notice.setAttribute('role', 'status');
    dialog.append(header, form, notice);
    const requests = new AbortController();
    let disposed = false;
    function render() {
        if (disposed) return;
        if (state.configFormSyncPending) {
            panel.syncConfigToForm(form);
            state.configFormSyncPending = false;
        }
        const saving = state.configSave.status === 'saving';
        syncAgentSettingsPanelFeedback(form, { configSave: state.configSave, isBusy: saving,
            canDeletePreset: Object.keys(state.config.presets).length > 1 });
        back.disabled = saving;
    }
    const feedback = createSaveFeedback(value => {
        state.configSave = value;
        notice.textContent = value.status === 'idle' ? '' : value.error || getAgentConfigSaveButtonState(value).title;
        notice.dataset.error = String(value.status === 'error');
        render();
    });
    const panel = createAgentSettingsPanel({ state, render,
        showToast(message) { notice.textContent = message; },
        pullModels: provider => pullModelsForProvider(provider, { signal: requests.signal }),
        async saveConfig({ requestId, payload }) {
            feedback.set({ status: 'saving', requestId });
            try {
                const result = await saveSharedAgentSettings(payload, { silent: false });
                panel.completePresetSave(requestId, result);
                feedback.set({ status: result.ok ? 'success' : 'error', requestId, error: result.error });
                return result;
            } catch (error) {
                panel.completePresetSave(requestId, { ok: false });
                feedback.set({ status: 'error', requestId, error: error.message });
                return { ok: false };
            }
        },
    });
    panel.bindSettingsPanelEvents(form);
    form.addEventListener('input', () => feedback.resetSuccess());
    form.addEventListener('change', () => feedback.resetSuccess());
    back.addEventListener('click', () => dialog.close());
    dialog.addEventListener('cancel', event => {
        if (state.configSave.status === 'saving') event.preventDefault();
    });
    document.head.append(style);
    document.body.append(dialog);
    try {
        render();
        const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
        dialog.showModal();
        signal.addEventListener('abort', () => dialog.close(), { signal: requests.signal });
        await closed;
    } finally {
        disposed = true;
        requests.abort();
        feedback.destroy();
        panel.destroy();
        dialog.remove();
        style.remove();
    }
}
