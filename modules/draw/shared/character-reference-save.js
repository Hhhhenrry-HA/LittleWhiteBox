import { createIdentifier } from '../../../shared/common/identifier.js';
import { getSharedDrawSettings, updateSharedDrawSettingsPersistent } from './draw-settings.js';
import { characterReference, REFERENCE_PROVIDERS, setCharacterReference } from './character-reference.js';
import contract from '../providers/novelai/character-reference-contract.cjs';
import { CHARACTER_REFERENCE_COPY as COPY, encodeReferenceBytes } from '../providers/novelai/character-reference-files.js';
import { holdNovelReferenceFiles, queueNovelReferenceCleanup, cancelNovelReferenceCleanup } from '../providers/novelai/character-reference-lifecycle.js';

export async function saveCharacterReference(provider, { characterId, bytes, toggle, expectedFile }, owner, getHeaders) {
    if (!REFERENCE_PROVIDERS.includes(provider)
        || !getSharedDrawSettings().characterTags.some(character => character.id === characterId)) {
        throw new Error(COPY.saveFailed);
    }
    let uploaded;
    let release;
    try {
        if (toggle !== undefined) {
            if (!REFERENCE_PROVIDERS.includes(toggle?.provider) || typeof toggle.enabled !== 'boolean') throw new Error(COPY.invalid);
        } else if (bytes !== null) {
            if (!contract.isCharacterReferencePng(bytes)) throw new Error(COPY.invalid);
            uploaded = `lwb-novel-character-ref-${createIdentifier()}.png`;
            release = holdNovelReferenceFiles(owner, [uploaded]);
            queueNovelReferenceCleanup(owner, [uploaded]);
            const response = await fetch('/api/files/upload', { method: 'POST', headers: getHeaders(),
                signal: AbortSignal.timeout(10000),
                body: JSON.stringify({ name: uploaded, data: encodeReferenceBytes(bytes) }) });
            if (!response.ok) throw new Error(COPY.saveFailed);
        }
        let saved;
        const ok = await updateSharedDrawSettingsPersistent(settings => {
            const character = settings.characterTags.find(item => item.id === characterId);
            if (!character) return;
            const current = characterReference(character);
            if (expectedFile !== undefined && (current?.file ?? null) !== expectedFile) return;
            if (toggle) {
                if (!current) return;
                const providers = REFERENCE_PROVIDERS.filter(id =>
                    id === toggle.provider ? toggle.enabled : current.providers.includes(id));
                saved = { file: current.file, providers };
            } else {
                saved = uploaded ? { file: uploaded, providers: current?.providers ?? [provider] } : null;
            }
            setCharacterReference(character, saved);
        }, '', { editNovelReference: true });
        if (!ok || saved === undefined) throw new Error(COPY.saveFailed);
        if (uploaded) cancelNovelReferenceCleanup(owner, uploaded);
        return saved;
    } finally {
        release?.();
    }
}
