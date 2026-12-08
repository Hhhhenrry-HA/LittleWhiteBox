import { MediaApiError, requireFields } from '../../../../shared/media-api.js';
import { sha256 } from '../../../../libs/js-sha256.mjs';
import { COPY, PCM_RATE, requestSpeech } from './api.js';
import { isConfigured, playbackPreferences, resolveApiBase, SETTINGS_KEY } from './config.js';
import { CONNECTIONS } from '../../tts-relay-contract.js';
import { speechBody } from './protocol.js';

const fields = ['speaker', 'model', 'format', 'speed', 'language', 'emotion', 'contextTexts', 'signal', 'onProgress'];
const WAV_HEADER_SIZE = 44;
export const normalizeEmotion = value => typeof value === 'string' ? value.trim() : '';
export const describeError = error => error.code === 'invalid_result' ? COPY.invalidAudio : error.message;

function prepareRequest(text, options, config, purpose) {
    requireFields(options, fields);
    const settings = config?.[SETTINGS_KEY];
    if (!isConfigured(settings)) {
        if (purpose === 'public') throw new MediaApiError('not_configured');
        throw new Error(COPY.configure);
    }
    if (typeof text !== 'string' || !text.trim()) throw new MediaApiError('invalid_request', { field: 'text' });
    const prefs = playbackPreferences(config);
    const { model = settings.model, speaker = prefs.defaultSpeaker, format = 'wav', emotion, language, speed = prefs.speed, contextTexts = [] } = options;
    for (const [key, value] of Object.entries({ model, speaker, emotion, language })) {
        if (value !== undefined && typeof value !== 'string') throw new MediaApiError('invalid_request', { field: key });
    }
    if (!model.trim()) throw new MediaApiError('invalid_request', { field: 'model' });
    if (!speaker.trim()) throw new Error(COPY.chooseVoice);
    if (format !== 'wav') throw new MediaApiError('invalid_request', { field: 'format' });
    if (!Number.isFinite(speed) || speed < 0.5 || speed > 2) throw new MediaApiError('invalid_request', { field: 'speed' });
    if (!Array.isArray(contextTexts) || contextTexts.some(cue => typeof cue !== 'string')) {
        throw new MediaApiError('invalid_request', { field: 'contextTexts' });
    }
    const style = [emotion, ...contextTexts, language?.trim() ? `Use the pronunciation for ${language.trim()}.` : '',
        speed === 1 ? '' : `Speak at ${speed}× normal pace.`].map(normalizeEmotion).filter(Boolean).join('\n');
    const { connection, apiKey = '' } = settings;
    return {
        base: resolveApiBase(settings.baseUrl, connection === CONNECTIONS.server), apiKey, connection,
        speech: { model: model.trim(), voice: speaker.trim(), text, style },
    };
}

export function buildCacheKey({ base, apiKey, speech }) {
    return `tts:gemini:${sha256(JSON.stringify([base, sha256(apiKey), speechBody(speech)]))}`;
}

function makeWav({ chunks, byteLength }) {
    const header = new ArrayBuffer(WAV_HEADER_SIZE);
    const view = new DataView(header);
    for (const [offset, value] of [[0, 0x52494646], [8, 0x57415645], [12, 0x666d7420], [36, 0x64617461]]) {
        view.setUint32(offset, value);
    }
    for (const [offset, value] of [[4, byteLength + 36], [16, 16], [24, PCM_RATE], [28, PCM_RATE * 2], [40, byteLength]]) {
        view.setUint32(offset, value, true);
    }
    for (const [offset, value] of [[20, 1], [22, 1], [32, 2], [34, 16]]) view.setUint16(offset, value, true);
    return new Blob([header, ...chunks], { type: 'audio/wav' });
}

export async function synthesize(text, options, config, cache, purpose = 'public', onChunk) {
    const request = prepareRequest(text, options, config, purpose);
    const { signal, onProgress } = options;
    signal?.throwIfAborted();
    const cached = await cache.tryLoadLocalCache(request);
    signal?.throwIfAborted();
    if (cached?.entry?.blob) {
        const audio = cached.entry.blob;
        onProgress?.({ state: 'cached' });
        if (onChunk) {
            const bytes = await audio.slice(WAV_HEADER_SIZE).arrayBuffer();
            signal?.throwIfAborted();
            onChunk(new Uint8Array(bytes));
        }
        return audio;
    }
    const audio = makeWav(await requestSpeech(request, options, onChunk));
    signal?.throwIfAborted();
    cache.storeLocalCache(buildCacheKey(request), audio, {
        text: text.slice(0, 200), textLength: text.length, speaker: request.speech.voice,
        resourceId: request.speech.model,
    });
    onProgress?.({ state: 'complete', receivedBytes: audio.size });
    return audio;
}
