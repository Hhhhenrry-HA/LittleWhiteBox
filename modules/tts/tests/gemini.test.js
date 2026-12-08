import { Buffer } from 'node:buffer';
import test from 'node:test';
import assert from 'node:assert/strict';
import { listSpeechModels, searchVoices } from '../providers/gemini/api.js';
import { buildCacheKey, synthesize } from '../providers/gemini/synthesis.js';
import { normalizeSettings, resolveApiBase } from '../providers/gemini/config.js';

const audio = { event_type: 'step.delta', delta: { type: 'audio', data: 'AAABAA==' } };
const terminal = status => ({ event_type: 'interaction.completed', interaction: { status } });
const encode = event => new TextEncoder().encode(`data: ${JSON.stringify(event)}\r\n\r\n`);
const sse = body => new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
const createCache = () => {
    const entries = new Map();
    return {
        entries,
        tryLoadLocalCache: async request => ({ entry: entries.get(buildCacheKey(request)) }),
        storeLocalCache: (key, blob) => entries.set(key, { blob }),
    };
};
const settings = { baseUrl: 'https://proxy.test/speech', apiKey: 'proxy-fixture', model: 'proxy-model' };

test('Gemini model discovery follows pages on the chosen endpoint without changing the saved model', async t => {
    const newSettings = {};
    normalizeSettings(newSettings);
    assert.equal(newSettings.model, 'gemini-3.8-flash-tts');
    const saved = { ...settings, model: 'gemini-3.8-flash-lite-tts' };
    normalizeSettings(saved);
    const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
        const endpoint = new URL(url);
        assert.equal(endpoint.origin + endpoint.pathname, 'https://proxy.test/speech/v1beta/models');
        assert.equal(init.method, 'GET');
        assert.equal(init.headers['x-goog-api-key'], saved.apiKey);
        assert.equal(init.redirect, 'error');
        assert.equal(endpoint.searchParams.has('key'), false);
        return endpoint.searchParams.has('pageToken')
            ? Response.json({ models: [{ name: 'models/studio-tts' }, { name: 'models/studio-tts-v2' }] })
            : Response.json({ models: [{ name: 'models/gemini-text' }, { name: 'models/studio-tts' }], nextPageToken: 'next' });
    });
    assert.deepEqual(await listSpeechModels(saved), ['studio-tts', 'studio-tts-v2']);
    assert.equal(fetch.mock.callCount(), 2);
    assert.equal(new URL(fetch.mock.calls[1].arguments[0]).searchParams.get('pageToken'), 'next');
    assert.equal(saved.model, 'gemini-3.8-flash-lite-tts');
});

test('Gemini keeps custom paths and credentials scoped to the selected endpoint, including directory search', async t => {
    const calls = t.mock.method(globalThis, 'fetch', async () => Response.json({ voices: [
        { id: 'custom', display_name: 'Proxy Voice' },
    ] }));
    assert.equal(resolveApiBase(''), 'https://generativelanguage.googleapis.com/v1beta');
    assert.equal(resolveApiBase('https://proxy.test/speech/v1beta/'), 'https://proxy.test/speech/v1beta');
    assert.throws(() => resolveApiBase('https://proxy.test/speech?key=value'));
    const result = await searchVoices(settings, { query: 'warm', language: 'en-US', gender: '', pageToken: 'next' });
    assert.equal(result.voices[0].value, 'custom');
    const [url, options] = calls.mock.calls[0].arguments;
    assert.equal(url, 'https://proxy.test/speech/v1beta/voices?type=prebuilt&page_size=50&search=warm&language_code=en-US&page_token=next');
    assert.equal(options.headers['x-goog-api-key'], settings.apiKey);
    assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store');
});

test('3000 characters stream in one request; style is separate and completed WAV is reused only on the same service', async t => {
    let stream;
    const calls = t.mock.method(globalThis, 'fetch', async () => sse(new ReadableStream({
        start(controller) {
            stream = controller;
            const event = encode(audio);
            controller.enqueue(event.slice(0, 12));
            controller.enqueue(event.slice(12));
        },
    })));
    const text = '长'.repeat(3000);
    const options = { speaker: 'custom', emotion: '压低声音' };
    const cache = createCache();
    let firstChunk;
    const chunk = new Promise(resolve => { firstChunk = resolve; });
    const result = synthesize(text, options, { gemini: settings }, cache, 'message', firstChunk);
    assert.equal((await chunk).byteLength, 4);
    assert.equal(cache.entries.size, 0);
    stream.enqueue(encode(terminal('completed')));
    const wav = await result;
    assert.equal(wav.type, 'audio/wav');
    assert.equal(Buffer.from(await wav.slice(0, 4).arrayBuffer()).toString(), 'RIFF');
    assert.equal(wav.size, 48);
    assert.equal(await synthesize(text, options, { gemini: settings }, cache), wav);
    assert.equal(calls.mock.callCount(), 1);
    const [url, init] = calls.mock.calls[0].arguments;
    assert.equal(url, 'https://proxy.test/speech/v1beta/interactions');
    const body = JSON.parse(init.body);
    assert.equal(body.model, 'proxy-model');
    assert.equal(body.stream, true);
    assert.deepEqual(body.input[0].content[0], { type: 'text', text, annotations: [{ type: 'speech_metadata', style: options.emotion }] });
    let nextChunk;
    const other = new Promise(resolve => { nextChunk = resolve; });
    const second = synthesize(text, options, { gemini: { ...settings, baseUrl: 'https://proxy.test/other' } }, cache, 'message', nextChunk);
    await other;
    stream.enqueue(encode(terminal('completed')));
    await second;
    assert.equal(calls.mock.callCount(), 2);
});

test('Gemini does not cache interrupted, truncated or cancelled audio', async t => {
    let request;
    t.mock.method(globalThis, 'fetch', async (_url, { signal }) => sse(new ReadableStream({
        start(controller) {
            request = controller;
            controller.enqueue(encode(audio));
            signal?.addEventListener('abort', () => controller.error(signal.reason), { once: true });
        },
    })));
    const cache = createCache();
    for (const exit of [() => request.close(), () => request.enqueue(encode(terminal('incomplete'))), controller => controller.abort()]) {
        const controller = new AbortController();
        const result = synthesize('文本', { speaker: 'custom', signal: controller.signal }, { gemini: settings }, cache, 'message', () => exit(controller));
        await assert.rejects(result);
        assert.equal(cache.entries.size, 0);
    }
});

test('Gemini rejects an incompatible audio declaration before playback or caching', async t => {
    let declaration;
    t.mock.method(globalThis, 'fetch', async () => {
        const event = { ...audio, delta: { ...audio.delta, ...declaration } };
        return sse(new Blob([encode(event), encode(terminal('completed'))]));
    });
    const cache = createCache();
    for (declaration of [
        { mime_type: 'audio/mp3' }, { sample_rate: 16000 }, { channels: 2 },
        { mime_type: 'audio/L16;rate=16000;channels=2' },
        { mime_type: 'audio/L16;rate=24000;channels=2', channels: 1 },
    ]) {
        await assert.rejects(synthesize('文本', { speaker: 'custom' }, { gemini: settings }, cache, 'message',
            () => assert.fail('Incompatible audio reached playback')), { code: 'invalid_result' });
        assert.equal(cache.entries.size, 0);
    }
    declaration = { mime_type: 'audio/L16; Rate="24000"; Channels=1', sample_rate: 24000, channels: 1 };
    assert.equal((await synthesize('文本', { speaker: 'custom' }, { gemini: settings }, cache)).type, 'audio/wav');
});
