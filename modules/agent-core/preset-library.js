import { AGENT_API_COPY, AGENT_API_ROLES, rolePresetName } from './api-roles.js';

export const PRESET_LIBRARY_COPY = Object.freeze({
    changed: '预设库已更新，请重新选择预设。',
    keepOne: '至少要保留一套预设',
    numericOrder: '名称为纯数字的预设会固定排在最前，无法调整到这个顺序',
});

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
    if (!Object.hasOwn(presets, source)) throw new Error(PRESET_LIBRARY_COPY.changed);
    const index = names.indexOf(source);
    if (type === 'delete') {
        if (names.length === 1) throw new Error(PRESET_LIBRARY_COPY.keepOne);
        const assigned = AGENT_API_ROLES.slice(1).filter(({ value }) => rolePresetName(config, value) === source);
        if (assigned.length) throw new Error(AGENT_API_COPY.inUse(assigned.map(({ value }) => value)));
        return { ...config, presets: Object.fromEntries(names.filter(key => key !== source).map(key => [key, presets[key]])),
            currentPresetName: config.currentPresetName === source ? names[index + 1] ?? names[index - 1] : config.currentPresetName };
    }
    if (!name || Object.hasOwn(presets, name)) throw new Error(PRESET_LIBRARY_COPY.changed);
    if (type === 'rename') {
        return { ...config, presets: Object.fromEntries(names.map(key => [key === source ? name : key, presets[key]])),
            ...Object.fromEntries(AGENT_API_ROLES.map(({ presetKey }) => [presetKey, config[presetKey] === source ? name : config[presetKey]])) };
    }
    if (type !== 'create' && type !== 'duplicate') throw new Error(PRESET_LIBRARY_COPY.changed);
    const entries = Object.entries(presets);
    entries.splice(index + 1, 0, [name, type === 'create' ? edit.preset : presets[source]]);
    return { ...config, presets: Object.fromEntries(entries), currentPresetName: type === 'create' ? name : config.currentPresetName };
}
