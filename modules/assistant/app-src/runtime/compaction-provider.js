import { resolveActiveProviderConfig } from '../../../agent-core/provider-resolution.js';
import { ACTIVITY_COPY } from '../ui/activity-copy.js';

export function resolveCompactionProviderConfig(config, presetName) {
    if (!presetName) return null;
    if (!Object.hasOwn(config.presets, presetName)) throw new Error(ACTIVITY_COPY.compactionPresetMissing(presetName));
    return resolveActiveProviderConfig(config, { presetName });
}
