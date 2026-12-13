import { characterReference, REFERENCE_PROVIDERS } from './character-reference.js';
import { CHARACTER_REFERENCE_COPY as COPY, CHARACTER_REFERENCE_FORMATS, characterReferenceUrl,
    prepareCharacterReferenceFile } from '../providers/novelai/character-reference-files.js';
import { observeBackgroundTask } from '../../../shared/common/async-errors.js';

const labels = { openai: 'GPT Image', gemini: 'Gemini', novelai: 'NovelAI（' + COPY.cost + '）' };

export function createCharacterReferenceEditor({ save, prepare, provider }) {
    // The character list can be redrawn while an upload is pending.
    const pending = new Map();
    return function mount(document, character) {
        const id = character.id;
        let ref = characterReference(character);
        const element = (tag, classes, text = '') => {
            const node = document.createElement(tag);
            node.className = classes;
            node.textContent = text;
            return node;
        };
        const row = element('div', 'nd-character-reference');
        const photo = element('img', '');
        photo.alt = COPY.label;
        photo.loading = 'lazy';
        const input = element('input', 'nd-character-reference-input');
        input.type = 'file';
        input.accept = CHARACTER_REFERENCE_FORMATS;
        input.hidden = true;
        const pick = element('button', 'btn btn-sm');
        const remove = element('button', 'btn btn-sm', COPY.remove);
        pick.type = remove.type = 'button';
        const status = element('span', 'status-text');
        status.setAttribute('role', 'status');
        const choices = element('div', 'character-reference-choices');
        const cost = element('small', 'form-hint', COPY.cost);
        choices.append(element('span', 'form-label', '应用于'));
        const switches = REFERENCE_PROVIDERS.map(provider => {
            const label = element('label', '');
            const box = element('input', '');
            box.type = 'checkbox';
            box.dataset.referenceProvider = provider;
            box.addEventListener('change', () => submit({ toggle: { provider, enabled: box.checked } }));
            label.append(box, labels[provider]);
            choices.append(label);
            return box;
        });
        row.append(element('span', 'form-label', COPY.label), photo, pick, remove, input, cost, choices, status);
        function render(next, error = '') {
            ref = next;
            const busy = pending.has(id);
            photo.hidden = remove.hidden = choices.hidden = !ref;
            cost.hidden = provider !== 'novelai' || Boolean(ref);
            if (ref) photo.src = characterReferenceUrl(ref.file);
            else photo.removeAttribute('src');
            pick.textContent = ref ? COPY.replace : COPY.add;
            for (const control of [pick, remove, ...switches]) control.disabled = busy;
            for (const box of switches) box.checked = ref?.providers.includes(box.dataset.referenceProvider) ?? false;
            status.classList.toggle('error', Boolean(error));
            status.textContent = busy ? COPY.saving : error;
        }
        async function update({ file, toggle }) {
            if (pending.has(id)) return;
            const operation = { render };
            pending.set(id, operation);
            const expectedFile = ref?.file ?? null;
            render(ref);
            try {
                await prepare?.(id);
                const change = toggle ? { toggle } : { bytes: file ? await prepareCharacterReferenceFile(file) : null };
                const result = await save({ characterId: id, expectedFile, ...change });
                pending.delete(id);
                operation.render(result);
            } catch (error) {
                pending.delete(id);
                operation.render(ref, error.message || COPY.saveFailed);
            }
        }
        function submit(change) {
            observeBackgroundTask(update(change), { source: import.meta.url, operation: 'saveCharacterReference' });
        }
        pick.addEventListener('click', () => input.click());
        remove.addEventListener('click', () => submit({ file: null }));
        input.addEventListener('change', () => {
            const file = input.files?.[0];
            input.value = '';
            if (file) submit({ file });
        });
        for (const event of ['input', 'change']) row.addEventListener(event, event => event.stopPropagation());
        if (pending.has(id)) pending.get(id).render = render;
        render(ref);
        return row;
    };
}
