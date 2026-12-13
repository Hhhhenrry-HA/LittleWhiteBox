import { activeStyleFiles, getActiveParamsPreset } from './settings-model.js';
import { getCurrentUserHandle } from '../../../../../../../user.js';
import { characterLibraryFromSettings, selectEnabledCharacters } from '../../shared/character-library.js';
import { referenceForProvider } from '../../shared/character-reference.js';
import { holdNovelReferenceFiles } from '../novelai/character-reference-lifecycle.js';

export function referencesInCast(bindings, cast) {
    const ids = new Set(cast.map(character => character.libraryCharacterId));
    return bindings.filter(binding => ids.has(binding.id));
}

export function captureReferenceSettings(provider, settings, shared, cast) {
    const enabled = selectEnabledCharacters(characterLibraryFromSettings(shared));
    const bindings = [];
    for (const character of enabled) {
        const file = referenceForProvider(character, provider);
        if (character.id && file) bindings.push({ id: character.id, file });
    }
    const characterReferences = cast ? referencesInCast(bindings, cast) : bindings;
    return { ...settings, characterReferences };
}

export function holdReferenceSnapshot(settings) {
    const files = (settings.characterReferences ?? []).map(binding => binding.file);
    files.push(...activeStyleFiles(getActiveParamsPreset(settings)));
    if (files.length) return holdNovelReferenceFiles(getCurrentUserHandle(), files);
}

export async function withHeldReferences(settings, run) {
    const release = holdReferenceSnapshot(settings);
    try { return await run(settings); }
    finally { release?.(); }
}
