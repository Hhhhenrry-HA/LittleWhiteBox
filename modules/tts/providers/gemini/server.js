import { TTS_OPERATIONS } from '../../tts-relay-contract.js';
import { errorResult, onlyKeys, readTtsCatalog, requestPublicTts, streamTtsResult } from '../../tts-relay-server.js';
import { catalogRequest, EVENT_STREAM, GEMINI_ERRORS, isEventStream, parseCatalog, resolveApiBase, speechRequest } from './protocol.js';

function validFilters(filters) {
    const keys = ['query', 'language', 'gender', 'pageToken'];
    return onlyKeys(filters, keys) && keys.every(key => typeof filters[key] === 'string');
}

function validSpeech(speech) {
    const required = ['model', 'voice', 'text'];
    return onlyKeys(speech, [...required, 'style']) &&
        required.every(key => typeof speech[key] === 'string' && speech[key].trim()) && typeof speech.style === 'string';
}

export async function runGeminiService(operation, input, { signal }) {
    const search = operation === TTS_OPERATIONS.search;
    if (!search && operation !== TTS_OPERATIONS.speak) return errorResult(404, 'service_operation_unavailable');
    if (!onlyKeys(input, ['baseUrl', 'apiKey', search ? 'filters' : 'speech']) ||
        typeof input.baseUrl !== 'string' || typeof input.apiKey !== 'string' || !/^[\x21-\x7e]*$/.test(input.apiKey) ||
        !(search ? validFilters(input.filters) : validSpeech(input.speech))) {
        return errorResult(400, GEMINI_ERRORS.invalidRequest);
    }
    let base;
    try { base = resolveApiBase(input.baseUrl, true); }
    catch { return errorResult(400, GEMINI_ERRORS.invalidAddress); }
    const { apiKey, filters, speech } = input;
    const request = search ? catalogRequest(base, apiKey, filters) : speechRequest(base, apiKey, speech);
    const invalidPayload = search ? GEMINI_ERRORS.invalidCatalog : GEMINI_ERRORS.invalidAudio;
    let upstream;
    try {
        upstream = await requestPublicTts(request, signal, search ? 30_000 : 300_000);
    } catch (error) {
        signal.throwIfAborted();
        if (error.code === 'destination_not_public') return errorResult(400, GEMINI_ERRORS.invalidAddress);
        if (error.code === 'upstream_http') return errorResult(error.status, GEMINI_ERRORS.upstream);
        if (error.code === 'invalid_payload') return errorResult(502, invalidPayload);
        return errorResult(502, GEMINI_ERRORS.network);
    }
    if (search) {
        try { return { json: parseCatalog(await readTtsCatalog(upstream)) }; }
        catch {
            signal.throwIfAborted();
            return errorResult(502, invalidPayload);
        }
    }
    if (!isEventStream(upstream.headers['content-type'])) {
        upstream.destroy();
        return errorResult(502, invalidPayload);
    }
    return streamTtsResult(upstream, EVENT_STREAM);
}
