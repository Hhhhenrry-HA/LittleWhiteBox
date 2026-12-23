import { GalleryArchiveError, isCharX, probeWork } from './archive.js';
import { CheckCharacterError, installWork, replacement } from './import-work.js';
import { linkedBook, store } from './service.js';

export function connectImports(input, drop, generating, { importTags, notifyPicker } = {}) {
    const controller = new AbortController();
    const { signal } = controller;
    const handle = files => !signal.aborted && files.some(isCharX) && !generating();
    const report = error => console.error('[CardGallery] Character import', error);

    async function install(file, read) {
        let toast;
        const close = () => {
            if (toast) toastr.clear(toast, { force: true });
            toast = undefined;
        };
        function progress(done, total) {
            if (signal.aborted) return;
            if (!toast) toast = toastr.info('正在安装角色图片…', '', { timeOut: 0, extendedTimeOut: 0 });
            toast?.find('.toast-message').text('正在处理角色图片 ' + done + ' / ' + total);
        }
        try {
            const incoming = await read(progress);
            const { book, character } = incoming;
            const old = linkedBook(await store.list(book.id, signal), book);
            const change = replacement(old, book);
            if (change && !window.confirm('导入「' + character.name + '」？\n' + change.warning)) return;
            await installWork(old, incoming, { progress, signal, generating, importTags, creating: close });
            toastr.success('已导入「' + character.name + '」和图库。', '', { escapeHtml: true });
        } catch (error) {
            if (signal.aborted) return;
            const options = { escapeHtml: true, timeOut: 12000 };
            if (error instanceof CheckCharacterError) {
                toastr.warning(error.message, '', options);
                return;
            }
            const reason = error instanceof GalleryArchiveError ? error.message + ' 请重新获取完整文件。' : error.message;
            toastr.warning('已跳过「' + file.name + '」。' + reason + ' 点击重新选择文件。', '', {
                ...options, onclick: () => input.click(),
            });
        } finally { close(); }
    }

    async function route(files, forward) {
        // Only inspect manifests before handing off the native batch. No image
        // decoding, upload, or replacement prompt can delay its characters.
        const readers = await Promise.all(files.map(file => probeWork(file, signal)));
        const ordinary = files.filter((_, i) => !readers[i]);
        if (ordinary.length) {
            try { await forward(ordinary); }
            catch (error) { report(error); }
        }
        for (const [i, read] of readers.entries()) {
            if (signal.aborted) return;
            if (read) await install(files[i], read);
        }
    }

    function onChange(event) {
        const files = Array.from(input.files);
        if (!handle(files)) return;
        const transfer = new DataTransfer();
        event.stopImmediatePropagation();
        input.value = '';
        route(files, ordinary => {
            for (const file of ordinary) transfer.items.add(file);
            input.files = transfer.files;
            // Invoke the native jQuery handler directly: we need its promise
            // so both batches cannot refresh the character list concurrently.
            return notifyPicker(input);
        }).catch(report);
    }

    const original = drop?.onDropCallback;
    function onDrop(files, event) {
        if (!handle(files)) return original.call(this, files, event);
        return route(files, ordinary => original.call(this, ordinary, event)).catch(report);
    }
    input?.addEventListener('change', onChange, true);
    if (original) drop.onDropCallback = onDrop;
    return () => {
        input?.removeEventListener('change', onChange, true);
        if (drop?.onDropCallback === onDrop) drop.onDropCallback = original;
        controller.abort();
    };
}
