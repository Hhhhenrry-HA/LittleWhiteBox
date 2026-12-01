import { chromeIcon } from './chrome-icons.js';
import { SETTINGS_COPY as S } from './settings-menu.js';

const COPY = Object.freeze({
    title: '压缩设置',
    api: '后勤API',
    follow: '跟随主助手',
    missing: name => `${name}（已找不到）`,
});

export function compactionPanelMarkup() {
    return `<div class="xb-assistant-compaction-entry">
        <button id="xb-assistant-compaction-summary" type="button" class="xb-assistant-api-summary" aria-controls="xb-assistant-compaction-settings" aria-expanded="false">
            <span class="xb-assistant-api-summary-icon">${chromeIcon('compress')}</span>
            <span class="xb-assistant-api-summary-text"><strong>${COPY.title}</strong><small data-compaction-status></small></span>
        </button>
        <section id="xb-assistant-compaction-settings" class="xb-assistant-settings-page" aria-label="${COPY.title}" hidden>
            <header class="xb-assistant-api-popover-header"><strong>${COPY.title}</strong><button data-compaction-back type="button" class="xb-assistant-text-button">${S.back}</button></header>
            <div class="xb-assistant-api-popover-body">
                <label class="xb-assistant-compaction-field"><span>${COPY.api}</span><select id="xb-assistant-compaction-preset"></select></label>
            </div>
        </section>
    </div>`;
}

export function bindCompactionPanel(root, { bindPage, getConfig, getChoice, choose }) {
    const entry = root.querySelector('.xb-assistant-compaction-entry');
    const trigger = entry.querySelector('#xb-assistant-compaction-summary');
    const panel = entry.querySelector('#xb-assistant-compaction-settings');
    const select = panel.querySelector('select');
    const status = trigger.querySelector('[data-compaction-status]');
    let listedPresets, listedChoice;
    function refresh() {
        const presets = getConfig().presets;
        const selected = getChoice();
        if (presets === listedPresets && selected === listedChoice) return;
        listedPresets = presets;
        listedChoice = selected;
        const choices = ['', ...Object.keys(presets)];
        if (!choices.includes(selected)) choices.push(selected);
        select.replaceChildren(...choices.map(name => {
            const option = select.ownerDocument.createElement('option');
            option.value = name;
            option.disabled = !!name && !Object.hasOwn(presets, name);
            option.textContent = option.disabled ? COPY.missing(name) : name || COPY.follow;
            option.selected = name === selected;
            if (option.selected) status.textContent = option.textContent;
            return option;
        }));
        trigger.title = status.textContent;
    }
    bindPage({ entry, trigger, panel, closeButton: panel.querySelector('[data-compaction-back]'),
        beforeOpen: refresh, focusOnOpen: () => select });
    select.addEventListener('change', () => { choose(select.value); refresh(); });
    return { refresh };
}
