import { COPY as SERVICE, searchVoices } from './api.js';
import { recommendedVoices } from './catalog.js';
import { isConfigured, MODELS, OFFICIAL_URL, resolveApiBase } from './config.js';
import { CONNECTIONS } from '../../tts-relay-contract.js';
import { RELAY_COPY } from '../../tts-relay-client.js';
import markup from './settings-content.html?raw';

export { markup };

const $ = id => document.getElementById(id);
const COPY = {
    dirty: '请先保存连接设置。',
    recommended: '精选音色',
    empty: '没有匹配的音色。',
    searching: '正在搜索…',
    online: count => `在线音色 · ${count}`,
    preview: '试听', favorite: '收藏', favorited: '已收藏', use: '设为默认', default: '默认朗读', remove: '移除',
};
export function mount({ showView, report, preview, pending, save }) {
    let settings;
    let directory;
    let online;
    let searchError = '';

    function status(id, message = '', error = false) {
        $(id).textContent = message;
        $(id).dataset.error = String(error);
    }

    const draft = () => ({
        baseUrl: $('address').value.trim(), connection: $('delivery').value, apiKey: $('key').value.trim(), model: $('model').value.trim(),
    });
    const connectionChanged = () => settings && Object.entries(draft()).some(([key, value]) => value !== settings[key]);

    function renderVoices(list, voices, saved) {
        const active = list.contains(document.activeElement) ? document.activeElement : null;
        const favorites = settings?.favorites ?? [];
        list.replaceChildren(...voices.map(voice => {
            const row = document.createElement('li');
            row.className = 'voice-row';
            const identity = document.createElement('div');
            const name = document.createElement('strong');
            name.textContent = voice.name;
            identity.append(name);
            if (voice.tags?.length) {
                const details = document.createElement('small');
                details.textContent = voice.tags.join(' · ');
                identity.append(details);
            }
            const actions = document.createElement('div');
            actions.className = 'voice-actions';
            function action(label, id, handler, disabled = false) {
                const button = document.createElement('button');
                button.type = 'button';
                button.textContent = label;
                button.dataset.action = id;
                button.dataset.voice = voice.value;
                button.disabled = disabled;
                button.setAttribute('aria-label', `${label}：${voice.name}`);
                button.addEventListener('click', handler);
                actions.append(button);
            }
            action(COPY.preview, 'preview', () => startPreview(voice));
            if (saved) {
                const chosen = settings.defaultVoice === voice.value;
                if (chosen) {
                    const label = document.createElement('span');
                    label.className = 'current';
                    label.textContent = COPY.default;
                    actions.append(label);
                } else action(COPY.use, 'default', () => save({ defaultVoice: voice.value }));
                action(COPY.remove, 'remove', () => save({
                    favorites: favorites.filter(item => item.value !== voice.value), ...(chosen ? { defaultVoice: '' } : {}),
                }));
            } else {
                const exists = favorites.some(item => item.value === voice.value);
                action(exists ? COPY.favorited : COPY.favorite, 'favorite', () => addFavorite(voice), exists);
            }
            row.append(identity, actions);
            return row;
        }));
        if (active) {
            const next = [...list.querySelectorAll('button')].find(button => !button.disabled &&
                button.dataset.voice === active.dataset.voice && button.dataset.action === active.dataset.action);
            (next ?? list.querySelector('button'))?.focus({ preventScroll: true });
        }
    }

    function renderLibrary() {
        const voices = online?.voices ?? recommendedVoices($('query').value);
        status('search-status', directory ? COPY.searching : searchError || (voices.length ?
            (online ? COPY.online(voices.length) : COPY.recommended) : COPY.empty), Boolean(searchError && !directory));
        $('featured').hidden = !online && !directory && !searchError;
        $('more').hidden = !online?.next;
        $('more').disabled = Boolean(directory);
        renderVoices($('results'), voices, false);
    }

    function renderControls(syncConnection = false) {
        if (syncConnection) {
            $('address').value = settings.baseUrl;
            $('delivery').value = settings.connection;
            $('model').value = settings.model;
            $('key').value = settings.apiKey;
        }
        for (const id of ['address', 'delivery', 'key', 'model', 'reset-address']) $(id).disabled = !settings || pending() === 'connection';
        $('save-connection').disabled = Boolean(pending()) || !connectionChanged();
    }

    function renderFavorites() {
        const { favorites } = settings;
        $('favorite-count').textContent = favorites.length || '';
        $('no-favorites').hidden = favorites.length !== 0;
        renderVoices($('saved-voices'), favorites, true);
    }

    function addFavorite({ value, name }, afterSave) {
        if (!settings || settings.favorites.some(voice => voice.value === value)) return;
        save({ favorites: [...settings.favorites, { value, name }] }, { afterSave });
    }

    function connected() {
        if (!settings || pending()) return false;
        if (connectionChanged() || !isConfigured(settings)) {
            report(connectionChanged() ? COPY.dirty : SERVICE.configure, true);
            showView('connection');
            $(connectionChanged() ? 'save-connection' : 'key').focus();
            return false;
        }
        return true;
    }

    function startPreview(voice) {
        if (!connected()) return;
        report();
        preview.start(voice);
    }

    function resetDirectory() {
        directory?.abort();
        directory = undefined;
        online = undefined;
        searchError = '';
        renderLibrary();
    }

    async function searchOnline(nextPage = false) {
        if (!connected()) return;
        report();
        directory?.abort();
        const controller = new AbortController();
        directory = controller;
        const filters = nextPage ? online.filters : { query: $('query').value, language: $('language').value, gender: $('gender').value };
        renderLibrary();
        try {
            const result = await searchVoices(settings, { ...filters, pageToken: nextPage ? online.next : '' }, controller.signal);
            if (directory !== controller) return;
            online = { filters, next: result.next, voices: nextPage ? [...online.voices, ...result.voices] : result.voices };
            searchError = '';
        } catch (error) {
            if (directory === controller) searchError = error.message;
        } finally {
            if (directory === controller) {
                directory = undefined;
                renderLibrary();
            }
        }
    }

    $('address').placeholder = OFFICIAL_URL;
    $('delivery').append(new Option('浏览器直连', CONNECTIONS.direct), new Option('由酒馆发送', CONNECTIONS.server));
    for (const model of MODELS) $('models').append(new Option(model, model));
    window.addEventListener('pagehide', () => directory?.abort());
    function editAddress() {
        $('key').value = '';
        $('address').setCustomValidity('');
        renderControls();
    }
    $('address').addEventListener('input', editAddress);
    $('reset-address').addEventListener('click', () => {
        if (!$('address').value) return;
        $('address').value = '';
        editAddress();
        $('address').focus();
    });
    for (const id of ['key', 'model']) $(id).addEventListener('input', () => renderControls());
    $('delivery').addEventListener('change', () => {
        $('address').setCustomValidity('');
        renderControls();
    });
    $('connection').addEventListener('submit', event => {
        event.preventDefault();
        if (!connectionChanged()) return;
        const next = draft();
        try { resolveApiBase(next.baseUrl, next.connection === CONNECTIONS.server); }
        catch {
            $('address').setCustomValidity(RELAY_COPY.invalidAddress);
            $('address').reportValidity();
            return;
        }
        save(next, { section: 'connection', afterSave() {
            preview.stop();
            resetDirectory();
        } });
    });
    $('browse-voices').addEventListener('click', () => showView('library'));
    $('search').addEventListener('submit', event => {
        event.preventDefault();
        searchOnline().catch(error => console.error('[Gemini TTS]', error));
    });
    $('query').addEventListener('input', () => { if (!online) renderLibrary(); });
    for (const id of ['language', 'gender']) $(id).addEventListener('change', () => {
        if (online || directory) searchOnline().catch(error => console.error('[Gemini TTS]', error));
    });
    $('featured').addEventListener('click', resetDirectory);
    $('more').addEventListener('click', () => {
        searchOnline(true).catch(error => console.error('[Gemini TTS]', error));
    });
    $('add-voice').addEventListener('submit', event => {
        event.preventDefault();
        const id = $('voice-id').value;
        const name = $('voice-name').value;
        const value = id.trim();
        if (value) addFavorite({ value, name: name.trim() || value }, () => {
            if ($('voice-id').value === id && $('voice-name').value === name) $('add-voice').reset();
        });
    });
    return {
        refreshControls: renderControls,
        update(next, patch) {
            settings = next;
            renderControls(!patch || Object.hasOwn(patch, 'baseUrl'));
            if (!patch || Object.hasOwn(patch, 'favorites') || Object.hasOwn(patch, 'defaultVoice')) {
                renderFavorites();
                renderLibrary();
            }
        },
    };
}
