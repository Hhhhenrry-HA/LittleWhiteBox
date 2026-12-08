import { resolveSpeaker, SETTINGS_KEY } from './config.js';
import { FISH_COPY, MP3_MIME } from './api.js';
import { describeError, synthesize } from './synthesis.js';
import { replaceMessageVoiceMarkers } from '../../tts-message-markup.js';

export { normalizeSettings, playbackPreferences } from './config.js';
export { buildCacheKey, describeError, normalizeEmotion, synthesize } from './synthesis.js';

export const settingsPath = 'modules/tts/providers/fish/settings.html';
export const settingsKey = SETTINGS_KEY;
export const voicePatch = defaultVoice => ({ [settingsKey]: { defaultVoice } });
export const speedPatch = speed => ({ [settingsKey]: { speed } });

export function prepareSegments(segments, config) {
    if (!config[settingsKey]?.apiKey) return { playable: [], missing: [FISH_COPY.keyRequired] };
    const playable = segments.map(segment => ({
        ...segment,
        // Fish interprets brackets as acting directions; keep the bubble's spoken words only.
        text: replaceMessageVoiceMarkers(segment.text, spoken => spoken),
        voiceId: resolveSpeaker(segment.speaker, config),
    }));
    return { playable, missing: [] };
}

export function enqueueMessage({ segments, messageId, batchId, config, player, cache, signal, updateState, updateQueueState }) {
    if (signal.aborted) return;
    if (!globalThis.MediaSource?.isTypeSupported(MP3_MIME)) {
        updateState({ status: 'error', error: FISH_COPY.streamingUnavailable });
        return;
    }
    updateState({ totalSegments: segments.length, currentSegment: 0, status: 'sending', error: '', cached: false });
    for (const [index, segment] of segments.entries()) {
        const { text, voiceId, emotion, context } = segment;
        player.enqueue({
            id: `msg-${messageId}-batch-${batchId}-seg-${index}`, messageId, segmentIndex: index, batchId, text,
            streamFactory: () => {
                const controller = new AbortController();
                const requestSignal = AbortSignal.any([signal, controller.signal]);
                return {
                    mimeType: MP3_MIME,
                    abort: () => controller.abort(),
                    async start(append, end) {
                        if (requestSignal.aborted) return;
                        updateQueueState({ status: 'sending', text, textLength: text.length, updatedAt: Date.now() });
                        await synthesize(text, {
                            speaker: voiceId, emotion, contextTexts: context ? [context] : [], signal: requestSignal,
                            onProgress: ({ state }) => {
                                if (state === 'cached') updateQueueState({ status: 'cached', cached: true });
                            },
                        }, config, cache, 'message', append);
                        if (!requestSignal.aborted) end();
                    },
                    onError(error) {
                        if (signal.aborted) return;
                        // Once one part fails, do not issue paid requests for the rest of this reading.
                        player.queue = player.queue.filter(item => item.messageId !== messageId || item.batchId !== batchId);
                        const message = error instanceof Error && !(error instanceof DOMException)
                            ? describeError(error)
                            : FISH_COPY.invalidAudio;
                        updateState({ status: 'error', error: message });
                    },
                };
            },
        });
    }
}
