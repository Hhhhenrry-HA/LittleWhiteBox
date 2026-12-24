import type { State3Api } from '../runtime/api.js';
import type { FailureSlot } from '../runtime/failure-slot.js';
import { COPY } from './copy.js';
import { element } from './result-elements.js';

export function downloadJson(content: string, filename: string) {
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    const link = element('a'); link.href = url; link.download = filename;
    try {link.click();} finally {setTimeout(() => URL.revokeObjectURL(url), 0);}
}

export function offerFailureExport(json: string) {
    if (globalThis.confirm(COPY.failureOverflow)) {downloadJson(json, 'state3-failure.json');}
}

type Button = (label: string, action: () => void | Promise<void>) => HTMLButtonElement;
type Info = ReturnType<FailureSlot['listFailures']>[number];
export function failureTools(slot: FailureSlot, info: Info, api: State3Api, button: Button, close: () => void, handoff?: () => Promise<unknown>) {
    const { id, target, stage, imported } = info;
    const ask = button(COPY.investigate, async () => {
        const assertCurrent = () => {slot.getFailure(id);};
        assertCurrent();
        await handoff?.();
        assertCurrent();
        await api.openAssistant({ message: COPY.failureRequest(target.floor, stage), context: COPY.failureContext(id, imported), assertDraft: assertCurrent });
        close();
    });
    const files = element('div', undefined, 'lwb-state3-actions');
    files.append(button(COPY.exportFailure, () => {
        if (globalThis.confirm(COPY.exportFailureConfirm)) {downloadJson(slot.exportFile(id), 'state3-failure.json');}
    }));
    if (info.canExportCheck) {
        files.append(button(COPY.exportCheck, () => {
            if (globalThis.confirm(COPY.exportCheckConfirm)) {downloadJson(slot.exportFile(id, true), 'state3-check.json');}
        }));
    }
    return { ask, files };
}
