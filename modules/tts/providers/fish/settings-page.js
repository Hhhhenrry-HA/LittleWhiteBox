import { FISH_COPY } from './api.js';
import { createDirectorySearch, recommendedVoices } from './catalog.js';
import { favoritePatch, MODELS, removeFavoritePatch, SETTINGS_KEY } from './config.js';

const $ = id => document.getElementById(id);
const origin = window.location.origin;
const post = (type, payload) => window.parent.postMessage({ type: `xb-tts:${type}`, payload }, origin);
const COPY = {
    recommended: '推荐音色',
    noRecommendations: '推荐里没有匹配的音色，可以试试在线搜索。',
    searching: '正在搜索在线音色…',
    online: count => count ? `在线音色 · ${count}` : '没有找到匹配的音色，试试别的关键词。',
    dirty: '请先保存上方的 API Key 和合成模型。',
    saved: '已保存',
    favorited: name => `已收藏「${name}」`,
    alreadySaved: name => `「${name}」已在我的音色里`,
    defaultVoice: name => `已用「${name}」朗读`,
    renamed: name => `已改名为「${name}」`,
    removed: name => `已移除「${name}」`,
    generating: name => `正在生成「${name}」的试听…`,
    playing: name => `正在试听「${name}」`,
    previewFailed: '试听播放失败，请重试。',
    sample: '你好。故事才刚刚开始，你想听接下来发生了什么吗？',
    playback: '试听',
    favorite: '收藏',
    favoriteSaved: '已收藏',
    use: '设为默认',
    current: '默认朗读',
    rename: '改名',
    remove: '移除',
};

let config;
let pendingSave;
let preview;
let sequence = 0;
let gender = '';
let online = false;
let onlineResults;
let directoryState;
let renameId;

function status(id, message = '', error = false) {
    const node = $(id);
    node.textContent = message;
    node.dataset.error = String(error);
}

const directory = createDirectorySearch((state, voices) => {
    directoryState = state;
    if (state === 'results') onlineResults = voices;
    renderLibrary();
});

function renderLibrary() {
    const results = onlineResults ?? recommendedVoices($('query').value, gender);
    const label = directoryState === 'loading' ? COPY.searching :
        directoryState === 'failed' ? FISH_COPY.catalogUnavailable :
            onlineResults ? COPY.online(results.length) : results.length ? COPY.recommended : COPY.noRecommendations;
    status('search-status', label, directoryState === 'failed');
    $('recommendations').hidden = !online;
    renderVoices($('results'), results, false);
}

function focusView(view) {
    for (const button of document.querySelectorAll('[data-view]')) {
        const active = button.dataset.view === view;
        button.setAttribute('aria-pressed', String(active));
        $(button.dataset.view).hidden = !active;
    }
}

function renderVoices(list, voices, saved) {
    const active = list.contains(document.activeElement) ? document.activeElement : null;
    const favorites = new Set(config?.[SETTINGS_KEY].favorites.map(voice => voice.value));
    const activeId = config?.[SETTINGS_KEY].defaultVoice;
    list.replaceChildren(...voices.map(voice => {
        const row = document.createElement('li');
        row.className = 'voice-row';
        const title = document.createElement('div');
        const name = document.createElement('strong');
        name.textContent = voice.name;
        title.append(name);
        if (voice.tags?.length) {
            const tags = document.createElement('small');
            tags.textContent = voice.tags.slice(0, 3).join(' · ');
            title.append(tags);
        }
        const buttons = document.createElement('div');
        buttons.className = 'voice-actions';
        function action(text, id, run, disabled = false) {
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.action = id;
            button.dataset.voice = voice.value;
            button.textContent = text;
            button.setAttribute('aria-label', `${text}：${voice.name}`);
            button.disabled = disabled;
            button.addEventListener('click', run);
            buttons.append(button);
        }
        action(COPY.playback, 'preview', () => startPreview(voice));
        if (!saved) {
            const favorited = favorites.has(voice.value);
            action(favorited ? COPY.favoriteSaved : COPY.favorite, 'favorite', () => addFavorite(voice), favorited);
        } else {
            if (activeId === voice.value) {
                const current = document.createElement('span');
                current.className = 'current';
                current.textContent = COPY.current;
                buttons.append(current);
            } else {
                action(COPY.use, 'default', () => saveFish({ defaultVoice: voice.value }, COPY.defaultVoice(voice.name)));
            }
            action(COPY.rename, 'rename', () => openRename(voice));
            action(COPY.remove, 'remove', () => saveFish(removeFavoritePatch(config[SETTINGS_KEY], voice.value), COPY.removed(voice.name)));
        }
        row.append(title, buttons);
        return row;
    }));
    if (active) {
        const next = [...list.querySelectorAll('button')].find(button => !button.disabled &&
            button.dataset.voice === active.dataset.voice && button.dataset.action === active.dataset.action);
        next?.focus({ preventScroll: true });
    }
}

function renderFavorites() {
    const favorites = config[SETTINGS_KEY].favorites;
    $('favorite-count').textContent = favorites.length || '';
    $('no-favorites').hidden = favorites.length !== 0;
    renderVoices($('saved-voices'), favorites, true);
}

function connectionDraft() {
    return { apiKey: $('key').value.trim(), model: $('model').value };
}

function connectionChanged() {
    const draft = connectionDraft();
    return config && (draft.apiKey !== config[SETTINGS_KEY].apiKey || draft.model !== config[SETTINGS_KEY].model);
}

function renderControls({ connection = false, reading = false } = {}) {
    if (connection) {
        const fish = config[SETTINGS_KEY];
        $('key').value = fish.apiKey;
        $('model').value = fish.model;
    }
    $('key').disabled = !config || pendingSave?.connection === true;
    $('model').disabled = $('key').disabled;
    $('save-connection').disabled = !!pendingSave || !connectionChanged();
    $('reading-controls').disabled = !config || Boolean(pendingSave);
    if (!config || !reading) return;
    $('auto-speak').checked = config.autoSpeak;
    $('show-floor').checked = config.showFloorButton;
    $('show-floating').checked = config.showFloatingButton;
}

function save(patch, message = COPY.saved, { connection = false, onSaved } = {}) {
    if (!config || pendingSave) return;
    const requestId = ++sequence;
    pendingSave = { requestId, connection, message, onSaved };
    status('action-status');
    renderControls();
    post('save-config', { requestId, patch });
}

function saveFish(patch, message, options) {
    save({ [SETTINGS_KEY]: patch }, message, options);
}

function addFavorite(voice, onSaved) {
    if (!config || pendingSave) return;
    const { value, name } = voice;
    const fish = config[SETTINGS_KEY];
    const patch = favoritePatch(fish, { value, name });
    if (!patch.favorites) {
        status('action-status', COPY.alreadySaved(fish.favorites.find(item => item.value === value).name));
        return;
    }
    saveFish(patch, COPY.favorited(name), { onSaved });
}

function openRename(voice) {
    if (pendingSave) return;
    renameId = voice.value;
    $('rename-name').value = voice.name;
    $('rename-voice').showModal();
    $('rename-name').select();
}

function stopPreview() {
    if (preview) post('test-cancel');
    preview = null;
    $('preview').hidden = true;
}

function startPreview(voice) {
    if (!config || pendingSave) return;
    if (connectionChanged() || !config[SETTINGS_KEY].apiKey) {
        status('action-status', connectionChanged() ? COPY.dirty : FISH_COPY.keyRequired, true);
        $('key').focus();
        return;
    }
    const previewId = `fish-${++sequence}`;
    preview = { previewId, name: voice.name };
    status('action-status');
    status('preview-status', COPY.generating(voice.name));
    $('preview').hidden = false;
    post('test-speak', { previewId, speaker: voice.value, text: COPY.sample });
}

function searchOnline() {
    online = true;
    directory.run({ query: $('query').value, language: $('language').value, gender, sort: $('sort').value })
        .catch(error => console.error('[Fish TTS]', error));
}

// eslint-disable-next-line no-restricted-syntax -- Only this same-origin settings host can reply.
window.addEventListener('message', event => {
    if (event.source !== window.parent || event.origin !== origin) return;
    const { type, payload } = event.data ?? {};
    switch (type) {
        case 'xb-tts:config':
            config = payload;
            renderControls({ connection: true, reading: true });
            renderFavorites();
            renderLibrary();
            break;
        case 'xb-tts:config-saved':
        case 'xb-tts:config-save-error': {
            if (payload.requestId !== pendingSave?.requestId) break;
            const previous = pendingSave;
            pendingSave = null;
            const saved = type === 'xb-tts:config-saved';
            config = saved ? payload : payload.config;
            renderControls({ connection: saved && previous.connection, reading: true });
            renderFavorites();
            renderLibrary();
            if (saved) previous.onSaved?.();
            status('action-status', saved ? previous.message : payload.message, !saved);
            break;
        }
        case 'xb-tts:test-state':
            if (payload.previewId !== preview?.previewId) break;
            if (payload.state === 'playing') status('preview-status', COPY.playing(preview.name));
            else {
                stopPreview();
                if (payload.state === 'error' || payload.state === 'blocked') status('action-status', COPY.previewFailed, true);
            }
            break;
        case 'xb-tts:test-error':
            if (payload.previewId !== preview?.previewId) break;
            stopPreview();
            status('action-status', payload.message, true);
            break;
    }
});

for (const model of MODELS) $('model').append(new Option(model, model));
$('close').addEventListener('click', () => post('close'));
window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented && !$('rename-voice').open) post('close');
});
window.addEventListener('pagehide', directory.cancel);
$('key').addEventListener('input', () => renderControls());
$('model').addEventListener('change', () => renderControls());
$('connection').addEventListener('submit', event => {
    event.preventDefault();
    if (connectionChanged()) saveFish(connectionDraft(), COPY.saved, { connection: true });
});
for (const button of document.querySelectorAll('[data-view]')) {
    button.addEventListener('click', () => focusView(button.dataset.view));
}
for (const button of document.querySelectorAll('[data-gender]')) {
    button.addEventListener('click', () => {
        gender = button.dataset.gender;
        for (const option of document.querySelectorAll('[data-gender]')) option.setAttribute('aria-pressed', String(option === button));
        if (online) searchOnline();
        else renderLibrary();
    });
}
$('search').addEventListener('submit', event => { event.preventDefault(); searchOnline(); });
$('query').addEventListener('input', () => { if (!online) renderLibrary(); });
for (const id of ['language', 'sort']) $(id).addEventListener('change', searchOnline);
$('recommendations').addEventListener('click', () => {
    directory.cancel();
    online = false;
    onlineResults = undefined;
    directoryState = undefined;
    renderLibrary();
});
$('browse-voices').addEventListener('click', () => focusView('library'));
$('add-voice').addEventListener('submit', event => {
    event.preventDefault();
    const value = $('voice-id').value.trim();
    if (value) addFavorite({ value, name: $('voice-name').value.trim() || value }, () => $('add-voice').reset());
});
$('cancel-rename').addEventListener('click', () => $('rename-voice').close());
$('rename-form').addEventListener('submit', event => {
    event.preventDefault();
    const name = $('rename-name').value.trim();
    if (!name) return;
    const favorites = config[SETTINGS_KEY].favorites.map(voice => voice.value === renameId ? { ...voice, name } : voice);
    $('rename-voice').close();
    saveFish({ favorites }, COPY.renamed(name));
});
for (const [id, key] of [['auto-speak', 'autoSpeak'], ['show-floor', 'showFloorButton'], ['show-floating', 'showFloatingButton']]) {
    $(id).addEventListener('change', event => save({ [key]: event.target.checked }));
}
$('stop-preview').addEventListener('click', stopPreview);
renderLibrary();
post('ready');
