import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { createChatUi } from '../app-src/ui/chat-ui.js';
import { describeToolCall } from '../app-src/tooling.js';

// 验收：回看同一轮时，每段已存思考、播报和工具只在所属步骤出现一次；出错会漏读或错认模型说过的话。
test('a reopened tool turn shows each saved thought with its own batch, separate from the final reply', t => {
    const { document } = parseHTML('<html><body><div id="chat"><div></div></div></body></html>');
    const before = globalThis.document;
    globalThis.document = document;
    t.after(() => { globalThis.document = before; });
    const assistant = (content, notes, ids = []) => ({ role: 'assistant', content,
        thoughts: notes.map(text => ({ label: 'note', text })),
        toolCalls: ids.map(id => ({ id, name: 'Grep', arguments: JSON.stringify({ pattern: id }) })) });
    const done = id => ({ role: 'tool', toolCallId: id, toolName: 'Grep', content: '{"ok":true}' });
    const state = { editingMessageIndex: -1, messages: [
        { role: 'user', content: 'question' },
        assistant('progress A', ['thought A1', 'thought A2'], ['a', 'b']), done('a'), done('b'),
        assistant('', ['between batches']),
        assistant('progress B', [], ['c']), done('c'),
        assistant('', ['thought C'], ['d']), done('d'),
        assistant('', ['after last tool']),
        assistant('answer', ['final thought']),
    ] };
    const ui = createChatUi({ state, normalizeThoughtBlocks: items => items || [], normalizeAttachments: items => items || [] });
    const chat = document.getElementById('chat');
    ui.renderMessages(chat);
    chat.querySelector('.xb-assistant-process-toggle').click();
    const body = chat.querySelector('.xb-assistant-process-body');
    const contents = [...body.querySelectorAll('.xb-assistant-thought-content, .xb-assistant-process-text, .xb-assistant-operation-label')]
        .map(node => node.textContent.trim());
    const grep = pattern => describeToolCall('Grep', { pattern });
    assert.deepEqual(contents, ['thought A1', 'thought A2', 'progress A', grep('a'), grep('b'), 'between batches', 'progress B', grep('c'), 'thought C', grep('d')]);
    assert.deepEqual([...chat.querySelectorAll('.role-assistant .xb-assistant-thought-content')].map(node => node.textContent), ['after last tool', 'final thought']);
});
