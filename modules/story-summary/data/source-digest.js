import { inputDigest } from '../vector/utils/vector-input-digest.js';

const sourceText = message => message ? [message.name, message.is_user, message.mes] : null;

export const digestSummarySources = (chat, floors) =>
    inputDigest('summary-sources', JSON.stringify(floors.map(floor => sourceText(chat[floor]))));

export const digestAnchorSource = (chat, floor) =>
    inputDigest('anchor-source', JSON.stringify([sourceText(chat[floor]),
        chat[floor - 1]?.is_user ? sourceText(chat[floor - 1]) : null]));

// A live edit can supply the previous source for a legacy batch's edited
// floors without certifying the rest of that batch.
export function preserveLegacySummarySources(memory, previousBody) {
    const entries = Object.entries(previousBody);
    if (!entries.length) return memory;
    const { storySummary } = memory;
    let changed = false;
    const summaryHistory = (storySummary.summaryHistory || []).map(batch => {
        if (batch.source?.digest) return batch;
        const newSources = entries.filter(([floor]) => Number(floor) > (batch.previousEndMesId ?? -1)
            && Number(floor) <= batch.endMesId && !Object.hasOwn(batch.source?.previousBody || {}, floor));
        if (!newSources.length) return batch;
        changed = true;
        return { ...batch, source: { previousBody: { ...batch.source?.previousBody, ...Object.fromEntries(newSources) } } };
    });
    return changed ? { ...memory, storySummary: { ...storySummary, summaryHistory } } : memory;
}
