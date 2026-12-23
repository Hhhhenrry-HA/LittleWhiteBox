import { createStore } from './storage.js';
import { request } from './sprites.js';
import { assignItem, binding, CONFLICT, FIELD, findItem, fingerprint, GalleryImageError, isGallery, keys, label, linkFor, MISSING, newBook, NO_CARD, prepare, publication, requirements, same, validateBook } from './model.js';
import { download, pack } from './archive.js';
import { characterEntries } from './charx.js';
import { publicationSource } from './publication.js';

export const store = createStore(request);
export const updates = new EventTarget();
export const changed = () => updates.dispatchEvent(new Event('changed'));
const warn = error => toastr.warning('图库已保存，旧文件清理未完成。' + error.message, '', { escapeHtml: true });
export const active = books => books.filter(book => !book.local?.pending);

export function current() {
    const ctx = SillyTavern.getContext();
    return ctx.groupId ? undefined : ctx.characters[ctx.characterId];
}

export function target(card = current()) {
    if (!card?.avatar) throw new Error(NO_CARD);
    return { avatar: card.avatar, name: card.name, link: structuredClone(binding(card)) };
}

export function assertTarget(owner) {
    const card = current();
    if (card?.avatar !== owner.avatar || !same(binding(card), owner.link)) throw new Error(CONFLICT);
}

export function linkedBook(books, link) {
    return active(books).find(book => book.id === link?.id);
}

export async function checkBook(book, link, deep = false, signal, progress) {
    if (!book) return { ready: !link, installed: false, missing: Array.isArray(link?.keys) ? link.keys : [], outdated: false };
    const required = requirements(book, link);
    const missing = new Set(required.missing);
    for (const item of await store.missing(book, signal)) missing.add(item.key);
    if (deep) {
        let done = 0;
        for (const item of book.items) {
            signal?.throwIfAborted();
            if (!missing.has(item.key)) {
                try { await store.read(book, item, signal); }
                catch (error) {
                    signal?.throwIfAborted();
                    if (!(error instanceof GalleryImageError)) throw error;
                    console.warn(error);
                    missing.add(item.key);
                }
            }
            progress?.(++done, book.items.length);
        }
    }
    const { outdated } = required;
    return { installed: true, ready: !outdated && !missing.size, version: book.version, outdated, missing: [...missing] };
}

async function writeLink(owner, book, signal) {
    const { saveGalleryBinding } = await import('../card-workspace/host.js');
    assertTarget(owner);
    const next = linkFor(book);
    assertBinding(owner, book);
    await saveGalleryBinding(owner.avatar, FIELD, owner.link, next, signal);
    owner.link = next;
}

function assertBinding(owner, book) {
    const pending = book.local?.pending;
    if (pending?.avatar && (pending.avatar !== owner?.avatar
        || (!same(pending.expected, owner.link) && !same(owner.link, linkFor(book))))) throw new Error(CONFLICT);
}

export async function bind(owner, book, signal) {
    if (owner.link?.id === book.id && book.version < owner.link.version) throw new Error(MISSING);
    await store.assertCurrent(book.id, [book], signal);
    if ((await store.missing(book, signal)).length) throw new Error(MISSING);
    await writeLink(owner, book, signal);
    changed();
}

function options(owner, progress, signal) {
    return { progress, signal, warn, bind: (draft, abort) => writeLink(owner, draft, abort) };
}

export async function resume(owner, draft, progress, signal, repair) {
    assertBinding(owner, draft);
    try { return await store.resume(draft, { ...options(owner, progress, signal), repair }); }
    finally { changed(); }
}

export async function discardDraft(draft, signal) {
    const { avatar, expected } = draft.local.pending;
    if (avatar) {
        const { readCharacter } = await import('../card-workspace/host.js');
        const card = await readCharacter(avatar, signal);
        if (card.avatar !== avatar || !card.data || !same(binding(card), expected)) {
            throw new Error('角色卡关联已经变化，请先核对角色卡，或选择继续关联。');
        }
    }
    await store.discard(draft, signal);
    changed();
}

export async function resolveEdits(owner, chosen, records, progress, signal) {
    const pending = chosen.local.pending ?? {};
    assertBinding(owner, chosen);
    const updateBinding = owner?.link?.id === chosen.id && !same(owner.link.keys, keys(chosen));
    if (updateBinding && chosen.version < owner.link.version) throw new Error(MISSING);
    if (pending.avatar || updateBinding) assertTarget(owner);
    const check = await checkBook(chosen, null, true, signal, progress);
    if (!check.ready) throw new Error(MISSING);
    const link = pending.avatar || updateBinding
        ? { avatar: owner.avatar, expected: owner.link } : {};
    try {
        return await store.save(chosen, chosen, new Map(), {
            ...options(owner, progress, signal), resolve: records, pending: link,
        });
    } finally { changed(); }
}

export async function installBook(previous, book, images, progress, signal, beforeCommit) {
    try {
        const drafts = await store.list(book.id, signal);
        if (linkedBook(drafts, book)?.local.revision !== previous?.local.revision) throw new Error(CONFLICT);
        const interrupted = drafts.find(entry => entry.local.pending?.install && fingerprint(entry) === fingerprint(book));
        const options = { progress, signal, warn, beforeCommit };
        if (interrupted) return await store.resume(interrupted, { ...options, repair: images });
        return await store.save(previous, book, images, { ...options, published: true, pending: { install: true } });
    } finally { changed(); }
}

export async function copyBook(source, progress, signal) {
    const copy = { ...newBook(source.title + '（副本）'), groups: source.groups, items: source.items };
    try { return await store.save(undefined, copy, copySources(source, signal), { progress, signal, warn }); }
    finally { changed(); }
}

function copySources(book, signal) {
    return new Map(book.items.map(item => [item.digest, () => store.read(book, item, signal)]));
}

export async function edit(owner, previous, change, { progress, signal, fork = false, retry } = {}) {
    assertTarget(owner);
    if (owner.link && (!isGallery(owner.link) || previous?.id !== owner.link.id)) throw new Error(MISSING);
    if (!previous && (await store.list(undefined, signal)).some(row => row.local.pending?.avatar === owner.avatar)) {
        throw new Error('这张卡有未完成的保存，请重新载入图库，选择「继续处理」。');
    }
    const book = previous ? structuredClone(previous) : newBook(owner.name);
    const images = fork ? copySources(previous, signal) : new Map();
    if (fork) {
        book.id = newBook(owner.name).id;
        book.title = owner.name;
        book.version = 1;
        delete book.local;
    }
    const result = await change(book, images);
    signal?.throwIfAborted();
    validateBook(book);
    assertTarget(owner);
    const requiresBinding = fork || !previous || !same(keys(previous), keys(book));
    if (requiresBinding && owner.link && previous.version < owner.link.version) throw new Error('请先导入这张卡所需的新版资源包。');
    if (requiresBinding && owner.link?.keys?.some(key => !previous.items.some(item => item.key === key))) {
        throw new Error('当前资源包缺少卡片引用，请先导入完整资源包，或在「更多」中确认同步角色卡引用。');
    }
    const pending = requiresBinding ? { avatar: owner.avatar, expected: owner.link } : {};
    if (retry) pending.retry = { token: retry, keys: result.map(item => item.key) };
    try {
        const saved = await store.save(fork ? undefined : previous, book, images, { ...options(owner, progress, signal), pending });
        return { book: saved, result };
    } finally { changed(); }
}

export async function addImage(book, images, spec, blob, options) {
    const { bytes, metadata } = await prepare(blob, options);
    const item = assignItem(book, spec, metadata);
    images.set(item.digest, new Blob([bytes], { type: item.mime }));
    return item;
}

export async function modify(book, images, key, action, args, signal) {
    const item = findItem(book, key);
    if (action === 'remove') {
        book.items.splice(book.items.indexOf(item), 1);
    } else if (action === 'rename') {
        if (args.name !== undefined) item.name = label(args.name);
        if (args.newKey !== undefined) item.key = label(args.newKey);
    } else if (action === 'move') {
        item.group = args.group === '' ? '' : label(args.group);
        if (item.group && !book.groups.includes(item.group)) book.groups.push(item.group);
    } else if (action === 'compress') {
        const blob = new Blob([await store.read(book, item, signal)], { type: item.mime });
        return addImage(book, images, { replace: key }, blob, { ...args, mode: 'webp' });
    } else throw new Error('请选择图片操作。');
    return item;
}

async function exportCharacter(owner, book, signal) {
    const { createOrEditCharacter } = await import('../../../../../../script.js');
    const { worldInfoCache } = await import('../../../../../world-info.js');
    assertTarget(owner);
    const source = await publicationSource(owner.avatar, signal, createOrEditCharacter, worldInfoCache);
    assertTarget(owner);
    return characterEntries(source, book, owner);
}

export async function exportBook(book, progress, signal, owner, format = 'zip') {
    if (!['zip', 'charx'].includes(format)) throw new Error('请选择 CharX 或 ZIP。');
    const complete = format === 'charx';
    if (complete && !owner) throw new Error(NO_CARD);
    if (owner) {
        assertTarget(owner);
        const status = await checkBook(book, owner.link, false, signal);
        if (!status.ready) throw new Error('请先补齐所需图片并核对资源包版本。');
    }
    await store.assertCurrent(book.id, [book], signal);
    const next = publication(book);
    const character = complete ? await exportCharacter(owner, next, signal) : undefined;
    const blob = await pack(next, (_, index) => store.read(book, book.items[index], signal), progress, signal, character);
    signal?.throwIfAborted();
    if (owner) assertTarget(owner);
    if (next.version !== book.version || !book.local.published) {
        await store.save(book, { ...book, version: next.version }, new Map(), { signal, published: true, warn });
        changed();
    } else await store.assertCurrent(book.id, [book], signal);
    signal?.throwIfAborted();
    if (owner) assertTarget(owner);
    const title = (complete ? owner.name : book.title).replace(/[\\/:*?"<>|]/g, '-');
    const name = title + (complete ? '-v' : '-图片资源包-v') + next.version + '.' + format;
    download(blob, name);
    return { name, size: blob.size, format };
}
