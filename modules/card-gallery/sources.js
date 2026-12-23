import { base64ToBlob, parseBase64Image } from '../draw/shared/preview-image-url.js';
import { normalizeMediaUrl } from '../draw/shared/media-url.js';
import { button, el, input, modal, row } from './controls.js';

async function workspaceSources() {
    const { workspaceRepository } = await import('../assistant/shared/workspace-repository.js');
    const { flattenLocalSourceFiles } = await import('../assistant/shared/local-workspace-kernel.js');
    const { localSources } = await workspaceRepository.readWorkspace();
    return flattenLocalSourceFiles(localSources).filter(file => file.kind === 'image').map(file => ({
        name: file.name, title: file.path, read: () => workspaceRepository.readWorkspaceImageById(file.blobId),
    }));
}

async function drawingSources() {
    const { getGalleryMetadata, getPreview } = await import('../draw/shared/gallery-cache.js');
    return (await getGalleryMetadata()).filter(meta => meta.displayable).map(meta => {
        const title = (meta.characterName || '画图') + ' ' + new Date(meta.timestamp).toLocaleString();
        return { title, name: title.replace(/[\\/:*?"<>|]/g, '-'), async read(signal) {
            const preview = await getPreview(meta.imgId);
            const parsed = parseBase64Image(preview?.base64);
            if (parsed) return base64ToBlob(parsed.data, parsed.mime);
            const url = normalizeMediaUrl(preview?.savedUrl);
            if (!url) throw new Error('找不到这张画图记录。');
            const res = await fetch(url, { signal });
            if (!res.ok) throw new Error('图片读取失败。');
            return res.blob();
        } };
    });
}

export async function pickSource(root, drawings) {
    const records = await (drawings ? drawingSources() : workspaceSources());
    const dialog = modal(root, drawings ? '从画图记录选择' : '从助手工作区选择', 'picker');
    const selected = new Set(), urls = new Set();
    const grid = el('div', 'grid'), query = input('搜索图片');
    const confirm = button('添加', () => dialog.close('ok'), 'primary');
    dialog.append(row(query, confirm), grid);
    const jobs = new Map();
    let previews;
    const observer = new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
            if (!isIntersecting) continue;
            observer.unobserve(target);
            const record = jobs.get(target);
            if (!record) continue;
            record.read(previews.signal).then(blob => {
                if (!dialog.open || !target.isConnected) return;
                const url = URL.createObjectURL(blob);
                urls.add(url);
                target.src = url;
            }).catch(error => { target.alt = error.message; });
        }
    }, { root: grid, rootMargin: '100px' });
    function release() {
        previews?.abort();
        observer.disconnect();
        jobs.clear();
        for (const url of urls) URL.revokeObjectURL(url);
        urls.clear();
    }
    function render() {
        release();
        previews = new AbortController();
        grid.replaceChildren();
        for (const item of records.filter(record => record.title.toLowerCase().includes(query.value.toLowerCase()))) {
            const img = el('img');
            const btn = button('', () => {
                if (selected.has(item)) selected.delete(item); else selected.add(item);
                btn.classList.toggle('active', selected.has(item));
                confirm.textContent = '添加 ' + selected.size;
            }, 'tile');
            btn.classList.toggle('active', selected.has(item));
            btn.append(img, el('span', '', item.title));
            grid.append(btn);
            jobs.set(img, item);
            observer.observe(img);
        }
        if (!grid.children.length) grid.append(el('p', '', '没有找到图片'));
    }
    query.oninput = render;
    render();
    return new Promise(resolve => dialog.addEventListener('close', () => {
        release();
        resolve(dialog.returnValue === 'ok' ? [...selected] : []);
    }, { once: true }));
}
