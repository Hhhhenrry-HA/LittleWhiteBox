import assert from 'node:assert/strict';
import test from 'node:test';
import { entry } from './helpers/story-summary-entry.js';
import { captureMemoryPlacement, createMemoryInjection } from '../generate/injection-placement.js';

// A swipe still has the answer being replaced at the end of chat while the
// host builds a prompt without it. The memory must land after the same floor
// as in the original request, so the swiped prompt matches the original.
function prepare(chat, reusedMemory = null) {
    return entry(['prepareMemoryPrompt'], {
        performance, MODULE_ID: 'test', xbLog: { info() {}, warn() {} },
        getContext: () => ({ chat, chatId: 'depth-chat' }),
        createRecallDiagnostics: () => ({}),
        recallReuse: { prepare: () => ({ ticket: null, memory: reusedMemory }) },
        getVectorConfig: () => ({ enabled: false }),
        getPublishedSummaryStore: () => ({ lastSummarizedMesId: 3, json: {} }),
        buildNonVectorPromptText: () => 'memory',
        getSummaryPanelConfig: () => ({}),
        ROLE_MAP: {}, extension_prompt_roles: { SYSTEM: 0 },
    }).prepareMemoryPrompt;
}

// The host's index is the ordinal after filtering, not the original floor.
// Duplicate prose deliberately prevents using message text as identity.
function published({ chat, included, type, api = 'openai', prefill = false, tools = false, reused, max = 10000 }) {
    const context = { chat, mainApi: api, chatCompletionSettings: { continue_prefill: prefill },
        isToolCallingSupported: () => tools };
    const projected = included.map((floor, index) => ({ ...chat[floor], floor, index }));
    if (type === 'swipe') projected.pop();
    const depthAt = captureMemoryPlacement(context, projected, type, max);
    return prepare(chat, reused)(type).then(result => ({
        projected, memory: createMemoryInjection(result, 1, depthAt),
    }));
}

test('fresh and reused memory land after the same visible summary boundary for normal, regenerate and swipe', async () => {
    const chat = Array.from({ length: 9 }, () => ({ mes: 'same' }));
    chat[0].is_system = chat[5].is_system = true;
    const included = [1, 2, 3, 4, 6, 7];
    for (const reused of [null, { text: 'memory', boundary: 3, role: 0 }]) {
        for (const type of ['normal', 'regenerate', 'swipe']) {
            const { projected, memory } = await published(type === 'swipe'
                ? { chat, included: [...included, 8], type, reused }
                : { chat: chat.slice(0, -1), included, type, reused });
            assert.equal(projected.at(-memory.depth - 1).floor, 3);
        }
    }
});

test('continuation keeps its boundary with and without prefill, including a tool floor and a later interceptor removal', async () => {
    for (const api of ['openai', 'textgenerationwebui']) {
        for (const prefill of [true, false]) {
            const chat = Array.from({ length: 12 }, () => ({ mes: 'same' }));
            chat[0].is_system = chat[2].is_system = chat[6].is_system = true;
            chat[2].extra = { tool_invocations: [] };
            const { projected, memory } = await published({ chat, included: [1, 2, 3, 4, 5, 7, 8, 9, 10, 11],
                type: 'continue', api, prefill, tools: true });
            const inspectedDepth = memory.depth;
            projected.splice(4, 1); // A later native interceptor removes an unsummarized message.
            const input = projected.slice();
            if (api === 'openai' && prefill) input.pop();
            if (api !== 'openai') projected.reverse(); // Native text assembly reverses in place.
            assert.equal(input.at(-memory.depth - 1).floor, 3);
            assert.equal(memory.depth, inspectedDepth - 1);
        }
    }
});

test('short history retains the two-message gap; a deep boundary still injects at the host limit', async () => {
    const chat = Array.from({ length: 8 }, () => ({ mes: 'same' }));
    const short = await published({ chat: chat.slice(0, 5), included: [0, 1, 2, 3, 4], type: 'normal' });
    const capped = await published({ chat, included: [0, 1, 2, 3, 4, 5, 6, 7], type: 'normal', max: 3 });
    assert.equal(short.memory.depth, 2);
    assert.equal(capped.memory.depth, 3);
});
