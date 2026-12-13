'use strict';

const { isCharacterReferenceFile, READ_ERROR } = require('../providers/novelai/character-reference-contract.cjs');

// Per image request, across all reference images, before base64 expansion.
const MAX_REFERENCE_BYTES = 4 * 1024 * 1024;
const MAX_REFERENCE_IMAGES = 14;
const MIME_EXTENSIONS = Object.freeze({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' });
const MIME_TYPES = Object.freeze(Object.keys(MIME_EXTENSIONS));

function base64Size(data) {
    if (typeof data !== 'string' || !data || data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}(?![\s\S])/.test(data)) return -1;
    return data.length / 4 * 3 - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0);
}

function hasDeclaredSignature(data, mimeType) {
    const header = atob(data.slice(0, 16));
    switch (mimeType) {
        case 'image/png': return header.startsWith('\x89PNG\r\n\x1a\n');
        case 'image/jpeg': return header.startsWith('\xff\xd8\xff');
        case 'image/webp': return header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP';
        default: return false;
    }
}

function validateReferenceImages(value, field = 'referenceImages') {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.length > MAX_REFERENCE_IMAGES) throw new Error(`${field} must contain at most ${MAX_REFERENCE_IMAGES} images`);
    let total = 0;
    return Array.from(value, (reference, index) => {
        const { mimeType, data } = reference ?? {};
        if (!MIME_TYPES.includes(mimeType)) throw new Error(`${field}[${index}].mimeType must be PNG, JPEG or WebP`);
        const size = base64Size(data);
        if (size <= 0 || !hasDeclaredSignature(data, mimeType)) throw new Error(`${field}[${index}].data must contain base64 image bytes matching its MIME type`);
        total += size;
        if (total > MAX_REFERENCE_BYTES) throw new Error(`${field} exceeds the ${MAX_REFERENCE_BYTES} byte limit`);
        return { mimeType, data };
    });
}

const budgetError = () => Object.assign(new Error('参考图合计超过 4 MiB，请缩小或减少临时参考图后重试'), { code: 'character_reference_too_large' });

function validateCharacterFiles(files = [], manual = []) {
    if (!Array.isArray(files) || Array.from(files).some(file => !isCharacterReferenceFile(file))) throw new Error(READ_ERROR);
    if (files.length + manual.length > MAX_REFERENCE_IMAGES) throw new Error(`临时和角色参考图合计最多 ${MAX_REFERENCE_IMAGES} 张`);
    if (files.length && manual.reduce((total, image) => total + base64Size(image.data), 0) >= MAX_REFERENCE_BYTES) throw budgetError();
    return files;
}

async function resolveCharacterImages(request, load, compress, signal) {
    const { characterReferenceFiles, ...rest } = request;
    if (!characterReferenceFiles?.length) return request;
    const images = validateReferenceImages(request.referenceImages);
    const files = validateCharacterFiles(characterReferenceFiles, images);
    let remaining = MAX_REFERENCE_BYTES - images.reduce((total, image) => total + base64Size(image.data), 0);
    // Reserve space for the rest of the cast without decoding all portraits at once.
    for (const [index, file] of files.entries()) {
        signal?.throwIfAborted();
        const png = await load(file, signal);
        signal?.throwIfAborted();
        const budget = Math.floor(remaining / (files.length - index));
        let image = { mimeType: 'image/png', data: png };
        if (base64Size(png) > budget) {
            let jpeg;
            try { jpeg = await compress(png, budget, signal); }
            catch (cause) {
                signal?.throwIfAborted();
                throw Object.assign(new Error(READ_ERROR, { cause }), { code: 'character_reference_unreadable' });
            }
            signal?.throwIfAborted();
            if (!jpeg || base64Size(jpeg) > budget) throw budgetError();
            image = { mimeType: 'image/jpeg', data: jpeg };
        }
        remaining -= base64Size(image.data);
        images.push(image);
    }
    return { ...rest, referenceImages: validateReferenceImages(images) };
}

module.exports = Object.freeze({ base64Size, validateReferenceImages, validateCharacterFiles, resolveCharacterImages,
    MAX_REFERENCE_BYTES, MAX_REFERENCE_IMAGES, MIME_TYPES, MIME_EXTENSIONS });
