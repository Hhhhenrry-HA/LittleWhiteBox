import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { crc32, deflateSync } from 'node:zlib';
import { strToU8, unzipSync, zipSync } from '../../../libs/fflate.mjs';
import { sha256 } from '../../../libs/js-sha256.mjs';
import { assignItem, FIELD, fileName, fingerprint, newBook, portable, publication, references, stem, validateBook } from '../model.js';
import { createStore } from '../storage.js';
import { imageUrl, INDEX, spriteUrl } from '../sprites.js';
import { active, store as galleryStore } from '../service.js';
import { runGallery } from '../assistant.js';
import db from '../../assistant/shared/session-db.js';
import { writeWorkspaceImages } from '../../assistant/shared/workspace-images.js';
import { pack, unpack } from '../archive.js';

function pixel(red, extra = []) {
    const chunk = (type, data) => {
        const payload = Buffer.concat([Buffer.from(type), data]);
        const entry = Buffer.alloc(payload.length + 8);
        entry.writeUInt32BE(data.length);
        payload.copy(entry, 4);
        entry.writeUInt32BE(crc32(payload), payload.length + 4);
        return entry;
    };
    return new Uint8Array(Buffer.concat([
        Buffer.from('89504e470d0a1a0a', 'hex'),
        chunk('IHDR', Buffer.from('00000001000000010802000000', 'hex')),
        ...extra.map(data => chunk('lwBg', data)),
        chunk('IDAT', deflateSync(Buffer.from([0, red, 40, 230]))),
        chunk('IEND', Buffer.alloc(0)),
    ]));
}
const png = pixel(0);
const dimensions = () => ({ width: 1, height: 1 });
const metadata = bytes => ({ ...dimensions(), size: bytes.length, mime: 'image/png', digest: sha256(bytes) });
const images = (...entries) => new Map(entries.map(bytes => [sha256(bytes), bytes]));
function fixture(name = '开心立绘.png') {
    const book = newBook('同名作品');
    assignItem(book, { group: '角色立绘', name: stem(name) }, metadata(png));
    return book;
}

// Model the host's multipart names, raw path listing, and replace-by-stem behavior.
function account() {
    const files = new Map(), uploads = [];
    const request = async (url, body, signal) => {
        signal?.throwIfAborted();
        if (url.startsWith('/api/sprites/get?')) {
            const folder = new URL(url, 'https://test.invalid').searchParams.get('name');
            return Response.json([...files.keys()].filter(path => path.startsWith('/characters/' + folder + '/'))
                .map(path => ({ path: decodeURIComponent(path) + '?t=123' })));
        }
        if (!body) return files.has(url) ? new Response(files.get(url)) : new Response(null, { status: 404 });
        const upload = body instanceof FormData;
        const { name, spriteName, avatar } = upload ? Object.fromEntries(body) : body;
        assert.equal(url, '/api/sprites/' + (upload ? 'upload' : 'delete'));
        assert.ok(!name.includes('/'));
        const base = spriteUrl(name, spriteName);
        for (const path of files.keys()) if (path.slice(0, path.lastIndexOf('.')) === base) files.delete(path);
        if (upload) {
            const path = base + avatar.name.slice(avatar.name.lastIndexOf('.'));
            files.set(path, new Uint8Array(await avatar.arrayBuffer()));
            if (name !== INDEX) uploads.push(path);
        }
        return Response.json({ ok: true });
    };
    return { open: () => createStore(request), request, files, uploads };
}

// G1: Renaming or replacing one picture must retain its reference and not
// capture the same filename in a second group (wrong art after publication).
test('G1: stable readable references, group isolation and collisions', () => {
    const book = fixture(), first = book.items[0];
    const other = assignItem(book, { group: '回忆', name: first.name }, metadata(png));
    assert.notEqual(other.key, first.key);
    const before = references(first.key);
    first.name = '新立绘';
    const replacement = assignItem(book, { replace: first.key }, { ...metadata(png), mime: 'image/webp' });
    assert.equal(replacement.id, first.id);
    assert.equal(fileName(replacement), '新立绘.webp');
    assert.deepEqual(references(replacement.key), before);
    other.key = first.key;
    assert.throws(() => validateBook(book));
});

// G2: Different pixels, names and bytes survive a 100-image publication.
// A corrupt entry must be rejected before any installed pack is touched.
test('G2: publish and install 100 different PNGs across accounts', async () => {
    const book = fixture(), originals = [png];
    for (let n = 1; n < 100; n++) {
        // A valid ancillary PNG chunk can span read boundaries and contain
        // ZIP signatures. These bytes belong to the image, not the archive.
        originals.push(pixel(n, n === 1 ? [Buffer.alloc(300000), Buffer.from('504b0304504b0708', 'hex')] : []));
        assignItem(book, { name: '场景 ' + n }, metadata(originals[n]));
    }
    const file = await pack(book, (_, i) => originals[i]);
    const entries = unzipSync(new Uint8Array(await file.arrayBuffer()));
    assert.deepEqual(entries['images/角色立绘/开心立绘.png'], png);
    const parsed = await unpack(file, dimensions);
    assert.deepEqual(parsed.book, portable(book));
    assert.equal(parsed.images.size, 100);
    const repacked = await unpack(new Blob([zipSync(entries)]), dimensions);
    assert.deepEqual(new Uint8Array(await repacked.images.get(sha256(originals[1])).arrayBuffer()), originals[1]);
    const player = account();
    await player.open().save(undefined, parsed.book, parsed.images, { published: true });
    const [saved] = await player.open().list();
    assert.equal(player.uploads.length, 100);
    assert.deepEqual(portable(saved), portable(book));
    for (const [i, item] of saved.items.entries()) assert.deepEqual(await player.open().read(saved, item), originals[i]);
    entries['images/角色立绘/开心立绘.png'] = strToU8('damaged');
    await assert.rejects(unpack(new Blob([zipSync(entries)]), dimensions));
    delete entries['images/角色立绘/开心立绘.png'];
    await assert.rejects(unpack(new Blob([zipSync(entries)]), dimensions));
});

// G3: Repairing missing art or uninstalling a same-title gallery cannot
// accidentally remove files from a different work.
test('G3: independent works, repair, stale writes and uninstall', async () => {
    const user = account(), store = user.open();
    const [a, b] = await Promise.all([store.save(undefined, fixture(), images(png)), user.open().save(undefined, fixture(), images(png))]);
    assert.equal((await store.list()).length, 2);
    await store.save(a, a, images(png));
    assert.equal(user.uploads.length, 2);
    user.files.delete(imageUrl(a, a.items[0]));
    assert.deepEqual(await store.missing(a), a.items);
    const repaired = await store.save(a, a, images(png));
    assert.deepEqual(await store.read(repaired, repaired.items[0]), png);
    await assert.rejects(store.save(a, a, images(png)));
    await store.discard(repaired);
    assert.deepEqual(await user.open().read(b, b.items[0]), png);
    await store.discard(b);
    assert.equal(user.files.size, 0);
});

// G4: A failed card write cannot hide a working pack or destroy a deleted
// picture. Reload must offer the completed upload without a second upload.
test('G4: delayed binding keeps the previous revision until confirmed', async () => {
    const user = account(), store = user.open(), next = pixel(42);
    const before = await store.save(undefined, fixture(), images(png));
    const after = fixture('微笑.png');
    after.id = before.id;
    assignItem(after, { replace: '微笑' }, metadata(next));
    await assert.rejects(store.save(before, after, images(next), {
        pending: { avatar: 'a.png' },
        bind: async () => { throw new Error('offline'); },
    }));
    const records = await user.open().list(before.id);
    assert.deepEqual(active(records), [before]);
    assert.deepEqual(await store.read(before, before.items[0]), png);
    const draft = records.find(record => record.local.pending);
    let confirmed = false;
    const saved = await user.open().resume(draft, { bind: async () => { confirmed = true; } });
    assert.ok(confirmed);
    assert.deepEqual(await store.read(saved, saved.items[0]), next);
    assert.equal(user.files.has(imageUrl(before, before.items[0])), false);
    assert.equal(user.uploads.length, 2);
});

// G8: Editing an old local pack cannot pretend to be a newer release.
// Downloading an unchanged release must keep its version.
test('G8: only a changed publication advances the release version', async () => {
    const store = account().open();
    const before = await store.save(undefined, { ...fixture(), version: 5 }, images(png), { published: true });
    const next = structuredClone(before);
    next.items[0].name = '新名称';
    const saved = await store.save(before, next);
    assert.equal(saved.version, 5);
    assert.equal(saved.local.published, fingerprint(before));
    assert.equal(publication(saved).version, 6);
    assert.equal(publication(before).version, 5);
    assert.equal(publication(saved).items[0].file, undefined);
    assert.equal(publication(saved).local, undefined);
});

// G9: Concurrent saves based on one revision must preserve both sets of
// artwork until the author chooses, including across independent clients.
test('G9: two writers leave independent recoverable edits', async () => {
    const user = account();
    const old = await user.open().save(undefined, fixture(), images(png));
    const gate = Promise.withResolvers();
    let waiting = 0;
    const client = () => createStore(async (url, body, signal) => {
        if (body instanceof FormData && body.get('name') === INDEX && waiting < 2) {
            if (++waiting === 2) gate.resolve();
            await gate.promise;
        }
        return user.request(url, body, signal);
    });
    const a = client(), b = client();
    const left = structuredClone(old), right = structuredClone(old);
    assignItem(left, { replace: '开心立绘' }, metadata(pixel(1)));
    assignItem(right, { replace: '开心立绘' }, metadata(pixel(2)));
    const results = await Promise.allSettled([
        a.save(old, left, images(pixel(1))), b.save(old, right, images(pixel(2))),
    ]);
    assert.ok(results.some(result => result.status === 'rejected'));
    const rows = await user.open().list(old.id);
    const changes = rows.filter(row => row.local.revision !== old.local.revision);
    assert.equal(changes.length, 2);
    assert.deepEqual(new Set(changes.map(row => row.items[0].digest)), new Set([left.items[0].digest, right.items[0].digest]));
    for (const row of changes) await a.read(row, row.items[0]);
    const chosen = await b.save(changes[0], changes[0], new Map(), { resolve: rows });
    assert.deepEqual(await a.list(old.id), [chosen]);
    await a.read(chosen, chosen.items[0]);
});

// G10: Stop after one upload, reopen and repair only the missing bytes.
// Re-sending already committed images wastes bandwidth and risks lost updates.
test('G10: cancelling an installation and reselecting the same ZIP', async () => {
    const user = account(), book = fixture(), other = pixel(90);
    assignItem(book, { name: '生气' }, metadata(other));
    const input = new Map([...images(png, other)].map(([digest, bytes]) => [digest, new Blob([bytes])]));
    const controller = new AbortController();
    await assert.rejects(user.open().save(undefined, book, input, {
        signal: controller.signal, published: true, pending: { install: true },
        progress: () => controller.abort(),
    }), { name: 'AbortError' });
    const [draft] = await user.open().list();
    assert.equal(user.uploads.length, 1);
    const saved = await user.open().resume(draft, { repair: input });
    assert.equal(user.uploads.length, 2);
    assert.deepEqual(portable(saved), portable(book));
});

// G11: A failed directory scan can look like an empty directory on the
// host. Cleanup must leave confirmed art intact even then.
test('G11: loss of the index listing during cleanup preserves the confirmed work', async () => {
    const user = account();
    const before = await user.open().save(undefined, fixture(), images(png));
    const edited = structuredClone(before);
    assignItem(edited, { replace: '开心立绘' }, metadata(pixel(12)));
    let uploads = 0, scans = 0, warning;
    const store = createStore(async (url, body, signal) => {
        if (body instanceof FormData && body.get('name') === INDEX) uploads++;
        if (uploads === 2 && url.endsWith('name=' + INDEX) && ++scans >= 2) return Response.json([]);
        return user.request(url, body, signal);
    });
    const saved = await store.save(before, edited, images(pixel(12)), { warn: error => { warning = error; } });
    assert.ok(warning);
    assert.deepEqual(await user.open().list(), [saved]);
    assert.deepEqual(await user.open().read(saved, saved.items[0]), pixel(12));
    await user.open().discard(saved);
    assert.equal(user.files.size, 0);
});

// G12: Retrying an interrupted assistant batch must reuse the original
// workspace files, upload only missing bytes and preserve the old references.
test('G12: assistant retries a batch after reopening the workspace', async t => {
    const user = account(), book = fixture(), avatar = 'author.png';
    assignItem(book, { name: '生气' }, metadata(png));
    const saved = await user.open().save(undefined, book, images(png));
    const keys = saved.items.map(item => item.key);
    const card = { avatar, name: book.title, data: { extensions: { [FIELD]: { id: book.id, version: 1, keys } } } };
    globalThis.SillyTavern = { getContext: () => ({ characters: [card], characterId: 0 }) };
    globalThis.Image = class {
        naturalWidth = 1;
        naturalHeight = 1;
        async decode() {}
    };
    t.after(async () => {
        delete globalThis.SillyTavern;
        delete globalThis.Image;
        await db.delete();
    });
    for (const [name, method] of Object.entries(user.open())) t.mock.method(galleryStore, name, method);
    const batch = keys.map((key, i) => ({ key, sourcePath: 'local/actor-' + i + '.png' }));
    await writeWorkspaceImages(batch.map(({ sourcePath }, i) => ({ path: sourcePath, blob: new Blob([pixel(i + 1)], { type: 'image/png' }) })));
    const args = { avatar, action: 'replace', images: batch, mode: 'original' };
    const controller = new AbortController();
    await assert.rejects(runGallery(args, { signal: controller.signal, progress(done, _total, sizes) {
        if (!sizes && done === 1) controller.abort();
    } }), { name: 'AbortError' });
    const status = await runGallery({ action: 'check' });
    assert.equal(status.pending, true);
    assert.equal(status.ready, false);
    assert.equal(user.uploads.length, 2);
    db.close();
    await db.open();
    const result = await runGallery(args);
    assert.deepEqual(result.items.map(item => item.key), keys);
    assert.equal(user.uploads.length, 3);
    const [after] = await user.open().list();
    for (const [i, item] of after.items.entries()) assert.deepEqual(await user.open().read(after, item), pixel(i + 1));
    assert.equal((await runGallery({ action: 'check' })).ready, true);
});
