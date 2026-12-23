import { equalJson } from '../card-workspace/comparison.js';
import { request } from './sprites.js';
import { splitPortrait } from './charx.js';
import { binding } from './model.js';

const UNSAVED = '酒馆未确认角色卡保存成功。请打开当前角色，保存后再导出。';
const STALE = '角色卡已在别处更新，请重新载入角色后再导出。';
const WORLD = '关联世界书与卡内内容不一致，请确认世界书已保存并正确关联后再导出。';

// Both supported hosts catch save failures internally. Only a successful edit
// refreshes the character and emits CHARACTER_EDITED for that avatar.
export async function publicationSource(avatar, signal, save, worldInfoCache) {
    const { eventSource, eventTypes } = SillyTavern.getContext();
    const stored = await (await request('/api/characters/get', { avatar_url: avatar }, signal)).json();
    signal?.throwIfAborted();
    const form = document.getElementById('form_create');
    const ctx = SillyTavern.getContext();
    const before = ctx.characters[ctx.characterId];
    if (ctx.groupId || before?.avatar !== avatar || form?.getAttribute('actiontype') !== 'editcharacter'
        || form.elements.avatar_url.value !== avatar || !form.elements.json_data.value) throw new Error(UNSAVED);
    // The native save writes the whole form. Don't publish an old editor
    // snapshot over a card that was changed by another client.
    if (!equalJson(binding(JSON.parse(form.elements.json_data.value)), binding(stored))
        || (before.json_data !== stored.json_data && !equalJson(JSON.parse(before.json_data).data, stored.data))) throw new Error(STALE);
    const world = form.elements.world.value;
    let saved;
    const edited = ({ detail }) => {
        if (detail.character?.avatar === avatar && detail.character !== before) saved = detail.character;
    };
    eventSource.on(eventTypes.CHARACTER_EDITED, edited);
    try { await save(); }
    finally { eventSource.removeListener(eventTypes.CHARACTER_EDITED, edited); }
    signal?.throwIfAborted();
    if (!saved) throw new Error(UNSAVED);
    const response = await request('/api/characters/export', { avatar_url: avatar, format: 'png' }, signal);
    const source = splitPortrait(new Uint8Array(await response.arrayBuffer()));
    const data = source.card.data;
    // Native export clears the private favourite flag.
    const expected = { ...saved.data, extensions: { ...saved.data.extensions, fav: false } };
    if (!equalJson(data, expected)) throw new Error(STALE);
    if ((data.extensions?.world || '') !== world) throw new Error(WORLD);
    if (world) {
        const live = await (await request('/api/worldinfo/get', { name: world }, signal)).json();
        // The editor updates this cache before its debounced write reaches disk.
        const editing = worldInfoCache.get(world);
        if (editing && !equalJson(editing.entries, live.entries)) throw new Error(WORLD);
        const embedded = data.character_book;
        const entries = Object.values(live.entries ?? {});
        if (embedded?.name !== world || !Array.isArray(embedded.entries) || entries.length !== embedded.entries.length
            || entries.some(({ uid, content, key, disable }, i) => {
                const entry = embedded.entries[i];
                return entry.id !== uid || entry.content !== content || !equalJson(entry.keys, key) || entry.enabled !== !disable;
            })) throw new Error(WORLD);
    }
    return source;
}
