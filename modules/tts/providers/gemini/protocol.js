import { resolveTtsBase } from '../../tts-relay-contract.js';
import { extractModelListIds } from '../../../../shared/common/model-list.js';

export const GEMINI_SERVICE = 'tts/gemini';
export const OFFICIAL_URL = 'https://generativelanguage.googleapis.com';
export const PCM_RATE = 24000;
export const PCM_MIME = 'audio/l16';
export const EVENT_STREAM = 'text/event-stream';
export const JSON_AUDIO = 'application/json';
export const GEMINI_ERRORS = Object.freeze({
    invalidRequest: 'gemini_invalid_request', invalidAddress: 'gemini_invalid_address',
    network: 'gemini_network', upstream: 'gemini_upstream',
    invalidAudio: 'gemini_invalid_audio', invalidCatalog: 'gemini_invalid_catalog', invalidModels: 'gemini_invalid_models',
});

export function resolveApiBase(value = '') {
    const base = resolveTtsBase(value, OFFICIAL_URL).replace(/\/v1$/, '');
    return base.endsWith('/v1beta') ? base : base + '/v1beta';
}

export const isOfficial = base => new URL(base).origin === OFFICIAL_URL;
const auth = (base, key) => !key ? {} : isOfficial(base) ? { 'x-goog-api-key': key } : { Authorization: 'Bearer ' + key };

export function modelsRequest(base, apiKey, pageToken) {
    const url = new URL(isOfficial(base) ? base + '/models' : base.replace(/\/v1beta$/, '/v1/models'));
    if (isOfficial(base)) url.searchParams.set('pageSize', '100');
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    return { url: url.href, method: 'GET', headers: auth(base, apiKey) };
}

export function parseModels(data) {
    const next = data?.nextPageToken ?? '';
    if ((!Array.isArray(data?.models) && !Array.isArray(data?.data)) || typeof next !== 'string') throw new TypeError('Invalid Gemini model list');
    return { models: extractModelListIds(data), next };
}

export function catalogRequest(base, apiKey, { query, language, gender, pageToken }) {
    const params = new URLSearchParams({ type: 'prebuilt', page_size: '50' });
    if (query.trim()) params.set('search', query.trim());
    if (language) params.set('language_code', language);
    if (gender) params.set('gender', gender);
    if (pageToken) params.set('page_token', pageToken);
    return { url: base + '/voices?' + params, method: 'GET', headers: auth(base, apiKey) };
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
    if (!isOfficial(base)) {
        const { model, voice, text, style } = speech;
        return {
            url: base + '/models/' + encodeURIComponent(model) + ':generateContent', method: 'POST',
            headers: { ...auth(base, apiKey), 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: style ? style + '\n\n' + text : text }] }],
                generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } },
            }),
        };
    }
    return {
        url: base + '/interactions', method: 'POST',
        headers: { ...auth(base, apiKey), 'Content-Type': 'application/json', Accept: EVENT_STREAM },
        body: JSON.stringify(speechBody(speech)),
    };
}

export const speechContentType = base => isOfficial(base) ? EVENT_STREAM : JSON_AUDIO;
export const matchesContentType = (header, type) => typeof header === 'string' && header.split(';')[0].trim().toLowerCase() === type;
