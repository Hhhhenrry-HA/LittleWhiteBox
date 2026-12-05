import { getProviderLabel, PROVIDER_OPTIONS } from '../../../agent-core/provider-resolution.js';
import { COMPOSER_COPY as C } from './composer-copy.js';
import { chromeIcon } from './chrome-icons.js';

export function modelPickerMarkup() {
    return `<div class="xb-assistant-model-picker">
        <button type="button" class="xb-assistant-compose-control" aria-expanded="false" aria-controls="xb-assistant-model-menu" aria-label="${C.modelPicker}"><span></span>${chromeIcon('chevronDown')}</button>
        <div class="xb-assistant-compose-menu" id="xb-assistant-model-menu" hidden></div>
    </div>`;
}

export function bindModelPicker(root, { read, choose, disabled, saving }) {
    const box = root.querySelector('.xb-assistant-model-picker');
    const trigger = box.firstElementChild, menu = box.lastElementChild, doc = box.ownerDocument;
    let page = '', last;
    function close(focus = false) {
        page = '';
        menu.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
        if (focus) trigger.focus();
    }
    function row(label, value, action, { summary, mark } = {}) {
        const button = doc.createElement('button');
        button.type = 'button';
        button.className = 'xb-assistant-compose-menu-item';
        if (summary) {
            const caption = doc.createElement('small');
            caption.textContent = summary;
            button.append(caption);
        }
        const text = doc.createElement('span');
        text.textContent = label;
        button.append(text);
        if (value) button.dataset.field = value;
        if (mark) {
            const indicator = doc.createElement('span');
            indicator.setAttribute('aria-hidden', 'true');
            indicator.textContent = mark;
            button.append(indicator);
        }
        button.addEventListener('click', action);
        return button;
    }
    function show(next, focusField) {
        page = next;
        const data = last = read();
        menu.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        if (page === 'home') {
            menu.replaceChildren(...['model', 'provider'].map(field => row(
                field === 'model' ? data.model || C.model : getProviderLabel(data.provider),
                field, () => show(field, 'selected'), { summary: C[field], mark: '›' })));
        } else {
            const field = page;
            const options = field === 'model' ? data.models.map(value => ({ value, label: value })) : PROVIDER_OPTIONS;
            const back = row(field === 'model' ? C.chooseModel : C.chooseProvider, 'back', () => show('home', field), { summary: '‹' });
            back.classList.add('xb-assistant-picker-back');
            const list = doc.createElement('div');
            list.className = 'xb-assistant-picker-list';
            for (const option of options) {
                const selected = option.value === data[field];
                const item = row(option.label, selected ? 'selected' : '', () => {
                    choose(field, option.value);
                    refresh();
                    show('home', field);
                }, { mark: selected ? '✓' : '' });
                item.setAttribute('aria-pressed', String(selected));
                list.append(item);
            }
            if (!options.length) {
                const empty = doc.createElement('small');
                empty.textContent = C.noModels;
                list.append(empty);
            }
            menu.replaceChildren(back, list);
        }
        for (const button of menu.querySelectorAll('button')) button.disabled = saving();
        if (focusField) (menu.querySelector(`[data-field="${focusField}"]`) || menu.querySelector('button')).focus();
    }
    function refresh() {
        const data = read();
        trigger.firstElementChild.textContent = data.model || C.model;
        trigger.title = `${C.modelPicker} · ${getProviderLabel(data.provider)}`;
        trigger.disabled = disabled();
        if (trigger.disabled) close();
        else if (page && ['presetName', 'models', 'model', 'provider'].some(key => last[key] !== data[key])) show(page);
        if (page) for (const button of menu.querySelectorAll('button')) button.disabled = saving();
    }
    trigger.addEventListener('click', () => page ? close() : show('home', 'model'));
    root.addEventListener('click', event => { if (page && !event.composedPath().includes(box)) close(); });
    box.addEventListener('focusout', event => { if (event.relatedTarget && !box.contains(event.relatedTarget)) close(); });
    box.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || !page) return;
        event.preventDefault();
        event.stopPropagation();
        if (page === 'home') close(true);
        else show('home', page);
    });
    return { refresh };
}
