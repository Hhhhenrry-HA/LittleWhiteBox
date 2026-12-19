import { AGENT_API_ROLES, agentApiRole } from './api-roles.js';

export const PRESET_LIBRARY_COPY = Object.freeze({
    changed: '预设库已更新，请重新选择预设。',
    last: '至少要保留一套预设',
    numericOrder: '名称为纯数字的预设会固定排在最前，无法调整到这个顺序',
});

function presetUsers(config, source) {
    return AGENT_API_ROLES.filter(({ presetKey }) => config[presetKey] === source);
}

// The confirmation and the storage transaction must agree on the affected
// roles and the replacement. No second selection or intermediate save.
export function planPresetDeletion(config, source) {
    const names = Object.keys(config.presets);
    const index = names.indexOf(source);
    if (index < 0) throw new Error(PRESET_LIBRARY_COPY.changed);
    if (names.length === 1) throw new Error(PRESET_LIBRARY_COPY.last);
    const roles = presetUsers(config, source).map(role => role.value);
    const replacement = roles.length ? names[index + 1] ?? names[index - 1] : undefined;
    return { type: 'delete', source, roles, replacement };
}

function replaceBindings(config, source, target) {
    return Object.fromEntries(presetUsers(config, source).map(({ presetKey }) => [presetKey, target]));
}

// Both the editor preview and the storage transaction apply the same intent.
// Only the transaction owns the final preset contents, order and role bindings.
export function applyPresetLibraryEdit(config, edit) {
    const { presets } = config;
    const names = Object.keys(presets);
    const { type, source, name } = edit;
    if (type === 'reorder') {
        const order = [...new Set([...edit.names.filter(key => Object.hasOwn(presets, key)), ...names])];
        const ordered = Object.fromEntries(order.map(key => [key, presets[key]]));
        if (Object.keys(ordered).some((key, i) => key !== order[i])) throw new Error(PRESET_LIBRARY_COPY.numericOrder);
        return { ...config, presets: ordered };
    }
    const bind = target => {
        const { presetKey } = AGENT_API_ROLES.find(item => item.value === agentApiRole(edit.role));
        return { ...config, [presetKey]: target };
    };
    if (type !== 'create' && !Object.hasOwn(presets, source)) throw new Error(PRESET_LIBRARY_COPY.changed);
    if (type === 'select') return bind(source);
    if (type === 'update') {
        return { ...bind(source), presets: { ...presets, [source]: edit.preset } };
    }
    if (type === 'delete') {
        const { roles, replacement } = planPresetDeletion(config, source);
        const confirmed = edit.roles ?? [];
        if (edit.replacement !== replacement || confirmed.length !== roles.length || roles.some((role, i) => confirmed[i] !== role)) {
            throw new Error(PRESET_LIBRARY_COPY.changed);
        }
        return { ...config, presets: Object.fromEntries(names.filter(key => key !== source).map(key => [key, presets[key]])),
            ...replaceBindings(config, source, replacement) };
    }
    if (!name || Object.hasOwn(presets, name)) throw new Error(PRESET_LIBRARY_COPY.changed);
    if (type === 'rename') {
        return { ...config, presets: Object.fromEntries(names.map(key => [key === source ? name : key, presets[key]])),
            ...replaceBindings(config, source, name) };
    }
    if (type !== 'create' && type !== 'duplicate') throw new Error(PRESET_LIBRARY_COPY.changed);
    const entries = Object.entries(presets);
    entries.splice(names.indexOf(source) + 1, 0, [name, type === 'create' ? edit.preset : presets[source]]);
    return { ...(type === 'create' ? bind(name) : config), presets: Object.fromEntries(entries) };
}
