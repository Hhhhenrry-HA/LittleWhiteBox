import { MediaApiError } from '../../../../shared/media-api.js';

const ORIGIN = 'https://api.fish.audio';
export const MP3_MIME = 'audio/mpeg';

export const FISH_COPY = Object.freeze({
    keyRequired: '请先保存 Fish Audio 的 API Key。',
    streamingUnavailable: '当前浏览器无法播放 Fish Audio 流式语音。',
    network: '连不上 Fish Audio，请检查网络后再试。',
    invalidAudio: 'Fish Audio 没有返回可播放的音频。',
    invalidCatalog: '音色库返回了无法读取的结果。',
    catalogUnavailable: '暂时连不上在线音色库，请重试。',
    authorization: 'Fish Audio 拒绝了请求，请检查 API Key 和音色权限。',
    balance: 'Fish Audio 余额不足，请检查账号。',
    limit: 'Fish Audio 请求达到上限，请稍后再试。',
    failed: status => `Fish Audio 合成失败（${status}）。`,
});

export async function searchVoices({ query, language, gender, sort }, signal) {
    const params = new URLSearchParams({ page_size: '50', page_number: '1', sort_by: sort });
    if (query.trim()) params.set('title', query.trim());
    if (language) params.set('language', language);
    if (gender) params.set('tag', gender);
    const response = await fetch(`${ORIGIN}/model?${params}`, { signal, credentials: 'omit' });
    if (!response.ok) throw new Error(FISH_COPY.catalogUnavailable);
    const { items } = await response.json();
    if (!Array.isArray(items)) throw new Error(FISH_COPY.invalidCatalog);
    return items.filter(voice => typeof voice?._id === 'string' && voice._id).map(voice => ({
        value: voice._id,
        name: typeof voice.title === 'string' && voice.title.trim() ? voice.title : voice._id,
        tags: Array.isArray(voice.tags) ? voice.tags.filter(tag => typeof tag === 'string') : [],
    }));
}

function responseError(status) {
    const message = status === 401 || status === 403 ? FISH_COPY.authorization :
        status === 402 ? FISH_COPY.balance : status === 429 ? FISH_COPY.limit : FISH_COPY.failed(status);
    return Object.assign(new Error(message), { status });
}

export async function requestSpeech({ apiKey, model, body }, { signal, onProgress }, onChunk) {
    onProgress?.({ state: 'generating' });
    let response;
    try {
        response = await fetch(`${ORIGIN}/v1/tts`, {
            method: 'POST', signal, credentials: 'omit', redirect: 'error',
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', model },
            body: JSON.stringify(body),
        });
    } catch (error) {
        signal?.throwIfAborted();
        throw new Error(FISH_COPY.network, { cause: error });
    }
    signal?.throwIfAborted();
    if (!response.ok) throw responseError(response.status);
    if (!response.body || !/^(audio\/|application\/octet-stream(?:;|$))/i.test(response.headers.get('content-type') || '')) {
        throw new MediaApiError('invalid_result');
    }

    const reader = response.body.getReader();
    const chunks = [];
    let receivedBytes = 0;
    try {
        while (true) {
            const { done, value } = await reader.read();
            signal?.throwIfAborted();
            if (done) break;
            chunks.push(value);
            receivedBytes += value.byteLength;
            onChunk?.(value);
            onProgress?.({ state: 'receiving', receivedBytes });
        }
    } catch (error) {
        signal?.throwIfAborted();
        throw new Error(FISH_COPY.network, { cause: error });
    } finally {
        reader.releaseLock();
    }
    if (!receivedBytes) throw new MediaApiError('invalid_result');
    return new Blob(chunks, { type: body.format === 'wav' ? 'audio/wav' : MP3_MIME });
}
