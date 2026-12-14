import { normalizeVertexConfig, parseVertexServiceAccount, VERTEX_PROVIDER, VERTEX_AUTH_MODES, VERTEX_COPY } from '../vertex-config.js';

import { connectionFieldPrefix as prefixFor } from './connection-fields.js';
const pendingImports = new WeakMap();

export function buildVertexSettingsMarkup(scope = 'main') {
    const id = prefixFor(scope);
    return `<div id="${id}-vertex" style="display:none">
        <label><span>${VERTEX_COPY.auth}</span><select id="${id}-vertex-authMode">${VERTEX_AUTH_MODES.map(mode => `<option value="${mode.value}">${mode.label}</option>`).join('')}</select></label>
        <label data-vertex-standard><span>${VERTEX_COPY.account}</span><input id="${id}-vertex-serviceAccountJson" type="password" autocomplete="off" spellcheck="false" /></label>
        <label data-vertex-standard><span>${VERTEX_COPY.chooseFile}</span><input id="${id}-vertex-file" type="file" accept=".json,application/json" aria-describedby="${id}-vertex-import" /></label>
        <div id="${id}-vertex-import" class="xb-assistant-inline-status" role="status" hidden></div>
        <label data-vertex-standard><span>${VERTEX_COPY.project}</span><input id="${id}-vertex-projectId" type="text" placeholder="${VERTEX_COPY.projectPlaceholder}" spellcheck="false" /></label>
        <label data-vertex-standard><span>${VERTEX_COPY.location}</span><input id="${id}-vertex-location" type="text" spellcheck="false" /></label>
        <label><span>${VERTEX_COPY.streamArguments}</span><select id="${id}-vertex-streamFunctionCallArguments"><option value="true">${VERTEX_COPY.streamOn}</option><option value="false">${VERTEX_COPY.streamOff}</option></select></label>
    </div>`;
}

export function readVertexSettings(root, value, scope = 'main') {
    const current = normalizeVertexConfig(value);
    const prefix = prefixFor(scope);
    return normalizeVertexConfig(Object.fromEntries(Object.entries(current).map(([key, entry]) =>
        [key, key === 'streamFunctionCallArguments'
            ? (root.querySelector(`#${prefix}-vertex-${key}`)?.value ?? String(entry)) !== 'false'
            : root.querySelector(`#${prefix}-vertex-${key}`)?.value ?? entry])));
}

function importFeedback(section, message = '', state = 'error') {
    const status = section.querySelector('[role="status"]');
    status.textContent = message;
    status.hidden = !message;
    for (const kind of ['loading', 'success', 'error']) {
        status.classList.toggle(`is-${kind}`, Boolean(message) && state === kind);
    }
}

export function guardVertexImport(root, scope = 'main') {
    const section = root.querySelector(`#${prefixFor(scope)}-vertex`);
    if (!pendingImports.has(section)) return false;
    section.querySelector('[role="status"]').scrollIntoView?.({ block: 'nearest' });
    return true;
}

export function clearSavedVertexImport(root, scope = 'main') {
    const section = root.querySelector(`#${prefixFor(scope)}-vertex`);
    if (section?.querySelector('[role="status"].is-success')) importFeedback(section);
}

export function syncVertexSettings(root, provider, value, scope = 'main') {
    const id = prefixFor(scope);
    const vertex = normalizeVertexConfig(value);
    const active = provider === VERTEX_PROVIDER;
    const section = root.querySelector(`#${id}-vertex`);
    if (section) {
        pendingImports.delete(section);
        importFeedback(section);
        section.style.display = active ? 'contents' : 'none';
        for (const [key, entry] of Object.entries(vertex)) {
            const input = root.querySelector(`#${id}-vertex-${key}`);
            if (input) input.value = entry;
        }
        for (const label of section.querySelectorAll('[data-vertex-standard]')) label.style.display = vertex.authMode === 'service-account' ? '' : 'none';
    }
    const base = root.querySelector(`#${id}-base-url`)?.closest('label');
    if (base) base.style.display = active && vertex.authMode !== 'relay' ? 'none' : '';
    const key = root.querySelector(`#${id}-api-key`)?.closest('label');
    if (key) key.style.display = active && vertex.authMode === 'service-account' ? 'none' : '';
}

export function bindVertexSettings(root, changed, { scope = 'main', onImportStart } = {}) {
    const id = prefixFor(scope);
    const section = root.querySelector(`#${id}-vertex`);
    const account = root.querySelector(`#${id}-vertex-serviceAccountJson`);
    account.addEventListener('input', () => {
        pendingImports.delete(section);
        importFeedback(section);
    });
    for (const key of Object.keys(normalizeVertexConfig())) {
        const event = ['authMode', 'streamFunctionCallArguments'].includes(key) ? 'change' : 'input';
        root.querySelector(`#${id}-vertex-${key}`).addEventListener(event, () => changed(key));
    }
    root.querySelector(`#${id}-vertex-file`).addEventListener('change', async event => {
        const input = event.currentTarget;
        const file = input.files?.[0];
        if (!file) return;
        input.value = '';
        pendingImports.set(section, file);
        importFeedback(section, VERTEX_COPY.reading, 'loading');
        onImportStart?.();
        let text;
        try {
            text = await file.text();
        } catch {
            text = null;
        }
        if (!input.isConnected || pendingImports.get(section) !== file) return;
        pendingImports.delete(section);
        if (text === null) return importFeedback(section, VERTEX_COPY.readFailed);
        try { parseVertexServiceAccount(text); }
        catch (error) { importFeedback(section, error.message); return; }
        account.value = text;
        changed('serviceAccountJson');
        importFeedback(section, VERTEX_COPY.imported, 'success');
    });
}
