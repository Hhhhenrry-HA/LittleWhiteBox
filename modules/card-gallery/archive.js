import { strFromU8, strToU8, Inflate, Zip, ZipPassThrough } from '../../libs/fflate.mjs';
import { dimensions, INVALID, MAX_BYTES, portable, totalBytes, verifyBytes, zipPath } from './model.js';

const FORMAT = 'littlewhitebox.card-gallery/1';
const MANIFEST = 'manifest.json';
const MAX_MANIFEST = 8 * 1024 * 1024;
const TOO_LARGE = '资源包超过 512 MB，请先压缩图片。';
const CHUNK = 16 * 1024;

export async function writeZip(items, read, progress, signal, manifest) {
    if (totalBytes(items) > MAX_BYTES) throw new Error(TOO_LARGE);
    const chunks = [];
    let size = 0;
    const zip = new Zip((error, bytes) => {
        if (error) throw error;
        size += bytes.length;
        if (size > MAX_BYTES) throw new Error(TOO_LARGE);
        chunks.push(new Blob([bytes]));
    });
    const add = (name, bytes) => {
        const entry = new ZipPassThrough(name);
        zip.add(entry);
        entry.push(bytes, true);
    };
    if (manifest) {
        if (manifest.length > MAX_MANIFEST) throw new Error(INVALID);
        add(MANIFEST, manifest);
    }
    for (const [index, item] of items.entries()) {
        signal?.throwIfAborted();
        const bytes = await read(item, index);
        signal?.throwIfAborted();
        verifyBytes(item, bytes);
        const path = zipPath(item);
        add(manifest ? path : path.slice('images/'.length), bytes);
        progress?.(index + 1, items.length);
    }
    zip.end();
    return new Blob(chunks, { type: 'application/zip' });
}

export function pack(book, read, progress, signal) {
    const manifest = strToU8(JSON.stringify({ format: FORMAT, book: portable(book) }));
    return writeZip(book.items, read, progress, signal, manifest);
}

// Locate entries from the ZIP directory: an image can contain the exact
// same byte patterns as a streaming ZIP header or end-of-entry marker.
async function extract(file, signal) {
    const footer = new DataView(await file.slice(-22).arrayBuffer());
    if (footer.byteLength !== 22 || footer.getUint32(0, true) !== 0x06054b50) throw new Error(INVALID);
    const count = footer.getUint16(10, true), length = footer.getUint32(12, true), start = footer.getUint32(16, true);
    if (length + start + 22 !== file.size || length > 2 * MAX_MANIFEST) throw new Error(INVALID);
    const directory = new DataView(await file.slice(start, start + length).arrayBuffer());
    const entries = new Map();
    let total = 0, offset = 0;
    for (let index = 0; index < count; index++) {
        signal?.throwIfAborted();
        const u16 = pos => directory.getUint16(offset + pos, true);
        const u32 = pos => directory.getUint32(offset + pos, true);
        if (u32(0) !== 0x02014b50 || (u16(8) & 1)) throw new Error(INVALID);
        const method = u16(10), compressed = u32(20), size = u32(24), header = u32(42);
        const name = strFromU8(new Uint8Array(directory.buffer, offset + 46, u16(28)));
        total += size;
        if (entries.has(name) || total > MAX_BYTES || !size || !compressed || ![0, 8].includes(method)
            || (name === MANIFEST ? size > MAX_MANIFEST : !name.startsWith('images/'))) throw new Error(INVALID);
        const local = new DataView(await file.slice(header, header + 30 + u16(28)).arrayBuffer());
        if (local.getUint32(0, true) !== 0x04034b50 || local.getUint16(8, true) !== method
            || local.getUint16(26, true) !== u16(28) || strFromU8(new Uint8Array(local.buffer, 30)) !== name) throw new Error(INVALID);
        const from = header + local.byteLength + local.getUint16(28, true);
        if (from + compressed > start || (!method && size !== compressed)) throw new Error(INVALID);
        const data = file.slice(from, from + compressed);
        entries.set(name, method ? await inflate(data, size, signal) : data);
        offset += 46 + u16(28) + u16(30) + u16(32);
    }
    if (offset !== length) throw new Error(INVALID);
    return entries;
}

// Our own images use ZIP's store method (zero-copy Blob slices). For deflated
// entries, bound actual output as well as the size declared in the directory.
async function inflate(data, size, signal) {
    const parts = [];
    let written = 0;
    const stream = new Inflate(bytes => {
        written += bytes.length;
        if (written > size) throw new Error(INVALID);
        parts.push(new Blob([bytes]));
    });
    for (let offset = 0; offset < data.size; offset += CHUNK) {
        signal?.throwIfAborted();
        const end = Math.min(offset + CHUNK, data.size);
        stream.push(new Uint8Array(await data.slice(offset, end).arrayBuffer()), end === data.size);
    }
    if (written !== size) throw new Error(INVALID);
    return new Blob(parts);
}

export async function unpack(file, inspect = dimensions, signal, progress) {
    if (file.size > MAX_BYTES) throw new Error(TOO_LARGE);
    try {
        const files = await extract(file, signal);
        const manifest = JSON.parse(strFromU8(new Uint8Array(await files.get(MANIFEST).arrayBuffer())));
        if (manifest.format !== FORMAT) throw new Error(INVALID);
        const book = portable(manifest.book);
        if (files.size !== book.items.length + 1) throw new Error(INVALID);
        const images = new Map();
        for (const [i, item] of book.items.entries()) {
            signal?.throwIfAborted();
            const entry = files.get(zipPath(item));
            if (entry?.size !== item.size) throw new Error(INVALID);
            verifyBytes(item, new Uint8Array(await entry.arrayBuffer()));
            const image = entry.slice(0, entry.size, item.mime);
            const size = await inspect(image);
            signal?.throwIfAborted();
            if (size.width !== item.width || size.height !== item.height) throw new Error(INVALID);
            images.set(item.digest, image);
            progress?.(i + 1, book.items.length);
        }
        return { book, images };
    } catch (cause) {
        signal?.throwIfAborted();
        throw new Error(INVALID, { cause });
    }
}

export function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
