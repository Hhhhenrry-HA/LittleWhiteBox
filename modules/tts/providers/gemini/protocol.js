import { resolveTtsBase } from '../../tts-relay-contract.js';

export const GEMINI_SERVICE = 'tts/gemini';
export const OFFICIAL_URL = 'https://generativelanguage.googleapis.com';
export const PCM_RATE = 24000;
export const PCM_MIME = 'audio/l16';
export const EVENT_STREAM = 'text/event-stream';
export const GEMINI_ERRORS = Object.freeze({
    invalidRequest: 'gemini_invalid_request', invalidAddress: 'gemini_invalid_address',
    network: 'gemini_network', upstream: 'gemini_upstream',
    invalidAudio: 'gemini_invalid_audio', invalidCatalog: 'gemini_invalid_catalog', invalidModels: 'gemini_invalid_models',
});

export function resolveApiBase(value = '', viaServer = false) {
    const base = resolveTtsBase(value, OFFICIAL_URL, viaServer);
    return base.endsWith('/v1beta') ? base : base + '/v1beta';
}

const auth = key => key ? { 'x-goog-api-key': key } : {};

export function modelsRequest(base, apiKey, pageToken) {
    const params = new URLSearchParams({ pageSize: '100' });
    if (pageToken) params.set('pageToken', pageToken);
    return { url: base + '/models?' + params, method: 'GET', headers: auth(apiKey) };
}

export function parseModels({ models = [], nextPageToken: next = '' }) {
    if (!Array.isArray(models) || typeof next !== 'string') throw new TypeError('Invalid Gemini model list');
    // ListModels has no audio-output filter. Suggest IDs marked TTS; other aliases can be entered by hand.
    const ids = models.flatMap(model => {
        const name = typeof model?.name === 'string' ? model.name.replace(/^models\//, '') : '';
        return /(?:^|[-_./])tts(?:$|[-_./])/i.test(name) ? [name] : [];
    });
    return { models: ids, next };
}

export function catalogRequest(base, apiKey, { query, language, gender, pageToken }) {
    const params = new URLSearchParams({ type: 'prebuilt', page_size: '50' });
    if (query.trim()) params.set('search', query.trim());
    if (language) params.set('language_code', language);
    if (gender) params.set('gender', gender);
    if (pageToken) params.set('page_token', pageToken);
    return { url: base + '/voices?' + params, method: 'GET', headers: auth(apiKey) };
}

export function parseCatalog({ voices = [], next_page_token: next = '' }) {
    if (!Array.isArray(voices) || typeof next !== 'string') throw new TypeError('Invalid Gemini catalog');
    return {
        voices: voices.filter(voice => typeof voice?.id === 'string' && voice.id).map(voice => ({
            value: voice.id, name: typeof voice.display_name === 'string' && voice.display_name || voice.id,
            tags: [voice.description, voice.language_code, voice.accent].filter(tag => typeof tag === 'string' && tag),
        })),
        next,
    };
}

export function speechBody({ model, voice, text, style }) {
    const transcript = { type: 'text', text };
    if (style) transcript.annotations = [{ type: 'speech_metadata', style }];
    return {
        model, input: [{ type: 'user_input', content: [transcript] }],
        response_format: { type: 'audio', mime_type: PCM_MIME, sample_rate: PCM_RATE },
        generation_config: { speech_config: [{ voice }] },
        stream: true, store: false,
    };
}

export function speechRequest(base, apiKey, speech) {
    return {
        url: base + '/interactions', method: 'POST',
        headers: { ...auth(apiKey), 'Content-Type': 'application/json', Accept: EVENT_STREAM },
        body: JSON.stringify(speechBody(speech)),
    };
}

export const isEventStream = type => type?.split(';')[0].trim().toLowerCase() === EVENT_STREAM;
