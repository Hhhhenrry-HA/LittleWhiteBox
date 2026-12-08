import { MediaApiError, requireFields } from '../../../../shared/media-api.js';
import { sha256 } from '../../../../libs/js-sha256.mjs';
import { DEFAULT_MODEL, MODELS, playbackPreferences, resolveSpeaker, SETTINGS_KEY } from './config.js';
import { FISH_COPY, requestSpeech } from './api.js';

const fields = ['speaker', 'model', 'format', 'speed', 'language', 'emotion', 'contextTexts', 'signal', 'onProgress'];
export const normalizeEmotion = value => typeof value === 'string' ? value.replace(/[[\]\s]+/g, ' ').trim() : '';
export const describeError = error => error.code === 'invalid_result' ? FISH_COPY.invalidAudio : error.message;

function prepareRequest(text, options, config, purpose) {
    requireFields(options, fields);
    const prefs = playbackPreferences(config);
    const { apiKey, model: savedModel = DEFAULT_MODEL } = config?.[SETTINGS_KEY] ?? {};
    const { model = savedModel, format = 'mp3', speed = prefs.speed, speaker, language, emotion, contextTexts = [] } = options;
    if (typeof text !== 'string' || !text.trim()) throw new MediaApiError('invalid_request', { field: 'text' });
    if (!MODELS.includes(model)) throw new MediaApiError('invalid_request', { field: 'model' });
    if (!['mp3', 'wav'].includes(format)) throw new MediaApiError('invalid_request', { field: 'format' });
    if (!Number.isFinite(speed) || speed < 0.5 || speed > 2) throw new MediaApiError('invalid_request', { field: 'speed' });
    for (const field of ['speaker', 'language', 'emotion']) {
        if (options[field] !== undefined && typeof options[field] !== 'string') throw new MediaApiError('invalid_request', { field });
    }
    if (!Array.isArray(contextTexts) || contextTexts.some(cue => typeof cue !== 'string')) {
        throw new MediaApiError('invalid_request', { field: 'contextTexts' });
    }
    if (!apiKey) {
        if (purpose === 'public') throw new MediaApiError('not_configured');
        throw Object.assign(new Error(FISH_COPY.keyRequired), { code: 'not_configured' });
    }

    const reference = purpose === 'manual' ? resolveSpeaker(speaker, config) : (speaker ?? prefs.defaultSpeaker).trim();
    const direction = [emotion, ...contextTexts].map(normalizeEmotion).filter(Boolean).map(cue => `[${cue}] `).join('');
    const body = { text: direction + text, format };
    if (reference) body.reference_id = reference;
    if (speed !== 1) body.prosody = { speed };
    if (language?.trim()) body.language = language.trim();
    return { apiKey, model, body };
}

export function buildCacheKey({ apiKey, model, body }) {
    // Reference IDs can point to private voices. Do not share cached audio across accounts.
    return `tts:fish:${sha256(JSON.stringify([sha256(apiKey), model, body]))}`;
}

export async function synthesize(text, options, config, cache, purpose = 'public', onChunk) {
    const request = prepareRequest(text, options, config, purpose);
    const { signal, onProgress } = options;
    signal?.throwIfAborted();
    const cached = await cache.tryLoadLocalCache(request);
    signal?.throwIfAborted();
    if (cached?.entry?.blob) {
        onProgress?.({ state: 'cached' });
        if (onChunk) {
            const bytes = new Uint8Array(await cached.entry.blob.arrayBuffer());
            signal?.throwIfAborted();
            onChunk(bytes);
        }
        return cached.entry.blob;
    }
    const audio = await requestSpeech(request, options, onChunk);
    signal?.throwIfAborted();
    const { body, model } = request;
    cache.storeLocalCache(buildCacheKey(request), audio, {
        text: text.slice(0, 200), textLength: text.length, speaker: body.reference_id || '', resourceId: model,
    });
    onProgress?.({ state: 'complete', receivedBytes: audio.size });
    return audio;
}
