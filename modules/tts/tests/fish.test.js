import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import 'fake-indexeddb/auto';
import { getTtsProvider, migrateTtsSelection } from '../providers/registry.js';
import { readTtsConfig, mergeTtsConfig, settingsView } from '../tts-config.js';
import { createDirectorySearch } from '../providers/fish/catalog.js';
import { searchVoices } from '../providers/fish/api.js';
import { favoritePatch, removeFavoritePatch } from '../providers/fish/config.js';
import { getCacheEntry, setCacheEntry, updateCacheEntry } from '../tts-cache.js';

const provider = getTtsProvider('fish');
const fish = await provider.load();
const defaultSpeaker = { value: 'fish-first', name: '第一个声音' };
const config = () => readTtsConfig({ fish: { apiKey: 'fixture', favorites: [defaultSpeaker], defaultVoice: defaultSpeaker.value },
    volc: { seed3ApiKey: 'other fixture', mySpeakers: [{ value: 'female_1', name: '晓晓' }], defaultSpeaker: 'female_1' } }, fish).config;

// Node has no browser decoder. The real decoder is exercised in browser acceptance.
function mockDecoder(t, decode = async () => {}) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'OfflineAudioContext');
    globalThis.OfflineAudioContext = class { decodeAudioData(bytes) { return decode(bytes); } };
    t.after(() => {
        if (descriptor) Object.defineProperty(globalThis, 'OfflineAudioContext', descriptor);
        else delete globalThis.OfflineAudioContext;
    });
}

// Must retain each provider's saved voices and the selected model after reload (data loss / wrong voice).
test('Fish favorites are separate from discovery and from Doubao settings', () => {
    const starting = config();
    assert.deepEqual(favoritePatch(starting.fish, { ...defaultSpeaker, name: '另一名字' }), {});
    const added = { value: 'fish-next', name: '第二个声音' };
    const saved = mergeTtsConfig(starting, { fish: { ...favoritePatch(starting.fish, added), model: 's3-pro' } }, 'fish');
    const reloaded = readTtsConfig(JSON.parse(JSON.stringify(saved)), fish).config;
    assert.deepEqual(reloaded.volc, starting.volc);
    assert.equal(reloaded.fish.model, 's3-pro');
    assert.equal(fish.playbackPreferences(reloaded).defaultSpeaker, defaultSpeaker.value);
    const { voices } = provider.publicVoices(reloaded);
    assert.deepEqual(voices.map(voice => voice.id), [defaultSpeaker.value, added.value]);
    assert.equal(JSON.stringify(voices).includes(starting.fish.apiKey), false);
    assert.equal(Object.hasOwn(settingsView(reloaded, 'fish'), 'volc'), false);
    assert.deepEqual(removeFavoritePatch(reloaded.fish, defaultSpeaker.value), { favorites: [added], defaultVoice: '' });
    const host = { ttsProvider: 'fish', prevModuleStatesV2: { ttsProvider: 'fish' } };
    assert.equal(migrateTtsSelection(host), false);
});

// Directory calls must send the requested filters and no synthesis credentials (leak / wrong candidate).
test('Fish search queries only the public directory with the selected filters', async t => {
    t.mock.method(globalThis, 'fetch', async (url, init) => {
        const parsed = new URL(url);
        assert.equal(parsed.origin + parsed.pathname, 'https://api.fish.audio/model');
        assert.deepEqual(Object.fromEntries(parsed.searchParams), {
            page_size: '50', page_number: '1', sort_by: 'created_at', title: '温柔', language: 'ja', tag: 'female',
        });
        assert.equal(init.credentials, 'omit');
        assert.equal(init.cache, 'no-store');
        assert.equal(new Headers(init.headers).has('authorization'), false);
        assert.equal(url.includes('fixture'), false);
        return Response.json({ items: [{ _id: 'id', title: '音色', tags: ['female'] }] });
    });
    assert.deepEqual(await searchVoices({ query: ' 温柔 ', language: 'ja', gender: 'female', sort: 'created_at' }), [
        { value: 'id', name: '音色', tags: ['female'] },
    ]);
});

// A late response or a closed directory must not replace the current candidate list.
test('only the current Fish search may publish results', async () => {
    const updates = [];
    const requests = [];
    const directory = createDirectorySearch((...update) => updates.push(update), (_filters, signal) =>
        new Promise(resolve => requests.push({ resolve, signal })));
    const old = directory.run({ query: 'old' });
    const fresh = directory.run({ query: 'new' });
    assert.equal(requests[0].signal.aborted, true);
    requests[1].resolve(['new']);
    await fresh;
    requests[0].resolve(['old']);
    await old;
    const closed = directory.run({ query: 'closed' });
    directory.cancel();
    requests[2].resolve(['closed']);
    await closed;
    assert.deepEqual(updates.filter(([type]) => type === 'results'), [['results', ['new']]]);
});

function makeCache() {
    const entries = new Map();
    return {
        entries,
        tryLoadLocalCache: async params => {
            const key = fish.buildCacheKey(params);
            return entries.has(key) ? { entry: entries.get(key) } : null;
        },
        storeLocalCache: (key, blob, meta) => entries.set(key, { blob, meta }),
    };
}

// Headers for the mocked decoder; browser acceptance uses real MP3 frames.
const mp3 = (payload = '') => Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0]), Buffer.from(payload)]);
const waveHeader = Buffer.from('RIFF0000WAVE');

// The model, voice, format and account must match the actual synthesized audio (wrong sound / repeat charge).
test('Fish preview and public synthesis use the exact request without changing the reading voice', async t => {
    mockDecoder(t);
    const calls = [];
    t.mock.method(globalThis, 'fetch', async (url, init) => {
        assert.equal(url, 'https://api.fish.audio/v1/tts');
        calls.push([init.headers.Authorization, init.headers.model, JSON.parse(init.body)]);
        return new Response(calls.at(-1)[2].format === 'wav' ? waveHeader : mp3(), {
            headers: { 'Content-Type': 'application/octet-stream' },
        });
    });
    const cfg = config();
    const cache = makeCache();
    await fish.synthesize('同一句', { speaker: 'candidate' }, cfg, cache, 'preview');
    await fish.synthesize('同一句', {}, cfg, cache);
    await fish.synthesize('同一句', {}, cfg, cache);
    const wave = await fish.synthesize('同一句', { model: 's3-pro', format: 'wav', language: 'ja', speed: 1.25 }, cfg, cache);
    assert.equal(wave.type, 'audio/wav');
    await fish.synthesize('同一句', {}, { ...cfg, fish: { ...cfg.fish, apiKey: 'another key' } }, cache);
    assert.deepEqual(calls, [
        ['Bearer fixture', 's3-pro-free', { text: '同一句', format: 'mp3', reference_id: 'candidate' }],
        ['Bearer fixture', 's3-pro-free', { text: '同一句', format: 'mp3', reference_id: defaultSpeaker.value }],
        ['Bearer fixture', 's3-pro', { text: '同一句', format: 'wav', reference_id: defaultSpeaker.value, prosody: { speed: 1.25 }, language: 'ja' }],
        ['Bearer another key', 's3-pro-free', { text: '同一句', format: 'mp3', reference_id: defaultSpeaker.value }],
    ]);
    assert.equal([...cache.entries.keys()].some(key => key.includes('fixture')), false);
    assert.equal(cfg.fish.defaultVoice, defaultSpeaker.value);
    await assert.rejects(fish.synthesize('同一句', { resourceId: 'doubao' }, cfg, cache), { code: 'unsupported_field' });
    await assert.rejects(fish.synthesize('同一句', {}, { ...cfg, fish: { ...cfg.fish, apiKey: '' } }, cache), { code: 'not_configured' });
    assert.equal(calls.length, 4);
});

// A third-party server must not replay another server's audio or change the original official cache.
test('Fish reuses each canonical API address separately, including nested third-party paths', async t => {
    mockDecoder(t);
    const fetch = t.mock.method(globalThis, 'fetch', async url => new Response(mp3(url), { headers: { 'Content-Type': 'audio/mpeg' } }));
    const cfg = config();
    const cache = makeCache();
    const withAddress = baseUrl => ({ ...cfg, fish: { ...cfg.fish, baseUrl } });
    for (const [baseUrl, endpoint] of [
        ['', 'https://api.fish.audio/v1/tts'],
        ['https://api.fish.audio/', 'https://api.fish.audio/v1/tts'],
        ['https://third.example/fish/', 'https://third.example/fish/v1/tts'],
        ['https://third.example/fish', 'https://third.example/fish/v1/tts'],
        ['https://third.example/other', 'https://third.example/other/v1/tts'],
    ]) {
        assert.equal(await (await fish.synthesize('同一句', {}, withAddress(baseUrl), cache)).slice(4).text(), endpoint);
    }
    assert.equal(fetch.mock.callCount(), 3);
});

test('Fish sends a custom model to its third-party service but blocks unknown IDs on the billed official API', async t => {
    mockDecoder(t);
    const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(mp3(), { headers: { 'Content-Type': 'audio/mpeg' } }));
    const cfg = config();
    const cache = makeCache();
    const model = 'private-voice-engine';
    await assert.rejects(fish.synthesize('文本', { model }, cfg, cache), { code: 'invalid_request' });
    assert.equal(fetch.mock.callCount(), 0);
    await fish.synthesize('文本', {}, { ...cfg, fish: { ...cfg.fish, baseUrl: 'https://third.example/fish', model } }, cache);
    assert.equal(fetch.mock.callCount(), 1);
    assert.equal(fetch.mock.calls[0].arguments[1].headers.model, model);
});

function prepareFloor(t, segments, { supported = true, cache = makeCache() } = {}) {
    const original = globalThis.MediaSource;
    globalThis.MediaSource = { isTypeSupported: format => supported && format === 'audio/mpeg' };
    t.after(() => {
        if (original) globalThis.MediaSource = original;
        else delete globalThis.MediaSource;
    });
    const controller = new AbortController();
    const player = { queue: [], enqueue(item) { this.queue.push(item); } };
    const cfg = config();
    const { playable } = fish.prepareSegments(segments, cfg);
    const states = [];
    fish.enqueueMessage({
        segments: playable, messageId: 1, batchId: 1, config: cfg, cache, signal: controller.signal,
        player, updateState: state => states.push(state), updateQueueState: () => {},
    });
    return { player, controller, states };
}

// The full reply uses one request, and the first bytes must reach playback before EOF.
// Only a finished download may be reused; the old cache key must still match (delay / duplicate billing).
test('Fish streams a long floor before EOF then reuses the complete audio', async t => {
    mockDecoder(t);
    const text = '长'.repeat(3000);
    const cache = makeCache();
    const calls = [];
    let server;
    const fetch = t.mock.method(globalThis, 'fetch', async (_url, init) => {
        calls.push(JSON.parse(init.body));
        return new Response(new ReadableStream({ start(controller) { server = controller; controller.enqueue(mp3('first')); } }), {
            headers: { 'Content-Type': 'audio/mpeg' },
        });
    });
    const { player } = prepareFloor(t, [{ text }], { cache });
    const first = player.queue.shift().streamFactory();
    assert.equal(fetch.mock.callCount(), 0);
    let received;
    const receipt = new Promise(resolve => { received = resolve; });
    const played = [];
    let ended = false;
    const pending = first.start(chunk => { played.push(...chunk); received(); }, () => { ended = true; });
    await receipt;
    assert.deepEqual(Buffer.from(played), mp3('first'));
    assert.equal(ended, false);
    assert.equal(cache.entries.size, 0);
    assert.deepEqual(calls, [{ text, format: 'mp3', reference_id: defaultSpeaker.value }]);
    server.enqueue(Buffer.from('last'));
    server.close();
    await pending;
    assert.equal(ended, true);
    assert.equal(cache.entries.size, 1);
    const replay = await fish.synthesize(text, {}, config(), cache);
    assert.deepEqual(Buffer.from(await replay.arrayBuffer()), mp3('firstlast'));
    assert.equal(fetch.mock.callCount(), 1);
});

// Audio-shaped HTTP responses are not recordings until the payload can be decoded.
test('Fish rejects undecodable, mislabeled and wrong-format audio before it can be cached', async t => {
    mockDecoder(t, async bytes => {
        if (Buffer.from(bytes).subarray(4).toString() === 'invalid') throw new DOMException('decode failed', 'EncodingError');
    });
    const cache = makeCache();
    const replies = [
        [mp3('invalid'), 'audio/mpeg'], [waveHeader, 'audio/wav'], [waveHeader, 'audio/mpeg'],
        [waveHeader, 'application/octet-stream'], [mp3('valid'), 'audio/mpeg'],
    ];
    const fetch = t.mock.method(globalThis, 'fetch', async () => {
        const [data, type] = replies.shift();
        return new Response(data, { headers: { 'Content-Type': type } });
    });
    for (let i = 0; i < 4; i++) {
        await assert.rejects(fish.synthesize('同一句', {}, config(), cache), { code: 'invalid_result' });
        assert.equal(cache.entries.size, 0);
    }
    const valid = await fish.synthesize('同一句', {}, config(), cache);
    assert.equal(await valid.slice(4).text(), 'valid');
    assert.equal(await fish.synthesize('同一句', {}, config(), cache), valid);
    assert.equal(fetch.mock.callCount(), 5);
});

// An upgrade must preserve good recordings, quarantine the bad one, and never pay for a retry on its own.
test('Fish validates old recordings once and removes only the damaged hit', async t => {
    let decodes = 0;
    mockDecoder(t, async () => { decodes++; });
    const fetch = t.mock.method(globalThis, 'fetch', async () =>
        new Response(mp3('replacement'), { headers: { 'Content-Type': 'audio/mpeg' } }));
    const cfg = config();
    const key = text => fish.buildCacheKey({ apiKey: cfg.fish.apiKey, model: cfg.fish.model,
        body: { text, format: 'mp3', reference_id: defaultSpeaker.value } });
    const good = await setCacheEntry(key('旧好'), new Blob([mp3('good')], { type: 'audio/mpeg' }), { text: '旧好' });
    await setCacheEntry(key('旧坏'), new Blob([waveHeader], { type: 'audio/mpeg' }), { text: '旧坏' });
    const cache = {
        tryLoadLocalCache: async request => ({ entry: await getCacheEntry(fish.buildCacheKey(request)) }),
        updateLocalCacheEntry: updateCacheEntry,
        storeLocalCache: setCacheEntry,
    };
    await assert.rejects(fish.synthesize('旧坏', {}, cfg, cache, 'message',
        () => assert.fail('A damaged recording reached playback')), { code: 'invalid_result' });
    assert.equal(await getCacheEntry(key('旧坏')), null);
    assert.equal(fetch.mock.callCount(), 0);
    for (let i = 0; i < 2; i++) {
        assert.equal(await (await fish.synthesize('旧好', {}, cfg, cache)).slice(4).text(), 'good');
    }
    assert.equal((await getCacheEntry(key('旧好'))).createdAt, good.createdAt);
    assert.equal(decodes, 1);
    assert.equal(fetch.mock.callCount(), 0);
    assert.equal(await (await fish.synthesize('旧坏', {}, cfg, cache)).slice(4).text(), 'replacement');
    assert.equal(fetch.mock.callCount(), 1);
});

// Stopping an in-flight read must discard late bytes and must not write an incomplete cache entry.
test('Fish stops a cancelled floor stream without writing or playing late audio', async t => {
    const cache = makeCache();
    let server;
    const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(new ReadableStream({
        start(controller) { server = controller; controller.enqueue(Buffer.from('first')); },
    }), { headers: { 'Content-Type': 'audio/mpeg' } }));
    const { player, controller } = prepareFloor(t, [
        { text: '第一段。[voice:轻声:气泡文字。]' }, { text: '第二段', speaker: defaultSpeaker.name },
    ], { cache });
    assert.equal(player.queue[0].text, '第一段。气泡文字。');
    const first = player.queue.shift().streamFactory();
    let received;
    const receipt = new Promise(resolve => { received = resolve; });
    const played = [];
    const pending = first.start(chunk => { played.push(...chunk); received(); }, () => assert.fail('A stopped stream ended as success'));
    await receipt;
    controller.abort();
    server.enqueue(Buffer.from('late'));
    server.close();
    await assert.rejects(pending, { name: 'AbortError' });
    await player.queue.shift().streamFactory().start(() => assert.fail('Cancelled audio played'), () => assert.fail('Cancelled audio ended'));
    assert.equal(Buffer.from(played).toString(), 'first');
    assert.equal(fetch.mock.callCount(), 1);
    assert.equal(cache.entries.size, 0);
});

// A stream failure may not buy the rest of the same batch, or discard another floor.
test('Fish aborts the remainder of a failed batch without retry or partial cache', async t => {
    const cache = makeCache();
    const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(new ReadableStream({
        start(controller) { controller.error(new Error('connection lost')); },
    }), { headers: { 'Content-Type': 'audio/mpeg' } }));
    const { player, states } = prepareFloor(t, [{ text: '一' }, { text: '二' }], { cache });
    const first = player.queue.shift().streamFactory();
    const otherFloor = { messageId: 2, batchId: 2 };
    player.queue.push(otherFloor);
    await assert.rejects(first.start(() => {}, () => assert.fail('A failed stream ended as success')), error => {
        first.onError(error);
        return true;
    });
    assert.deepEqual(player.queue, [otherFloor]);
    assert.equal(states.at(-1).status, 'error');
    assert.equal(cache.entries.size, 0);
    assert.equal(fetch.mock.callCount(), 1);
});

// An unsupported browser does not buy audio it cannot play.
test('Fish never submits a floor request when MP3 stream playback is unsupported', t => {
    const fetch = t.mock.method(globalThis, 'fetch');
    const { player, states } = prepareFloor(t, [{ text: '我想朗读' }], { supported: false });
    assert.equal(states.at(-1).status, 'error');
    assert.equal(player.queue.length, 0);
    assert.equal(fetch.mock.callCount(), 0);
});
