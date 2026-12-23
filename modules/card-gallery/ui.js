import styles from './gallery.css?inline';
import { isGenerating } from '../../shared/common/sillytavern-generation-state.js';
import { assertRepair, binding, fileName, fingerprint, FORMATS, label, MISSING, references, same, stem, totalBytes, uniqueName } from './model.js';
import { active, addImage, assertTarget, bind, changed, checkBook, current, edit, exportBook, installBook, linkedBook, modify, store, target } from './service.js';
import { imageUrl } from './sprites.js';
import { download, unpack, writeZip } from './archive.js';
import { button, choose, chooseAction, choosePackage, compression, copy, el, form, galleryProgress, input, modal, options, row, sizeText } from './controls.js';
import { installWork, replacement } from './import-work.js';
import { pickSource } from './sources.js';
import { preview } from './preview.js';
import { reviewEdits, singleDraft } from './recovery.js';

const accept = Object.keys(FORMATS).join(',');
const localFiles = files => files.map(file => ({ name: file.name, read: () => file }));
const noticeMissing = '导入资源包';
const importLabel = '导入作品 / 资源包';
const confirmRemove = '使用这些图片的页面将无法显示它们。';
const linked = book => SillyTavern.getContext().characters.filter(card => binding(card)?.id === book.id);

export function openGallery(importing = false) {
    const existing = document.getElementById('lwb-gallery');
    if (existing) return existing.shadowRoot.querySelector('dialog');
    const host = el('div');
    host.id = 'lwb-gallery';
    const rgb = getComputedStyle(document.body).color.match(/\d+/g)?.map(Number);
    if (rgb?.length >= 3) host.style.colorScheme = rgb[0] * .3 + rgb[1] * .59 + rgb[2] * .11 > 140 ? 'dark' : 'light';
    const root = host.attachShadow({ mode: 'open' }), css = el('style', '', styles);
    root.append(css);
    document.body.append(host);
    const dialog = modal(root, '角色卡图库', 'app');
    const sidebar = el('aside'), main = el('main'), search = input('搜索作品'), entries = el('nav');
    const tools = el('div', 'tools'), groups = el('div', 'groups'), grid = el('div', 'grid'), status = el('output');
    const size = input('缩略图大小', '152'), query = input('搜索图片');
    size.type = 'range';
    size.min = '96';
    size.max = '250';
    size.oninput = () => grid.style.setProperty('--tile', size.value + 'px');
    const layout = el('div', 'layout'), selection = new Set();
    let records = [], books = [], owner, book, group = '', editing = false, busy = false, statusTimer, check, controller;
    const damaged = new Set();
    dialog.oncancel = event => { if (busy) event.preventDefault(); };
    const title = button('选择作品', () => sidebar.classList.toggle('show'), 'switch');
    const pickPackage = () => choosePackage(file => run(() => install(file)));
    const repair = () => choosePackage(file => run(() => install(file, true)));
    const header = dialog.firstElementChild;
    header.insertBefore(title, header.lastChild);
    header.insertBefore(button(importLabel, pickPackage), header.lastChild);
    sidebar.append(search, entries);
    main.append(tools, groups, grid);
    layout.append(sidebar, main);
    const stop = button('停止', () => controller.abort(), 'danger');
    const refresh = button('重新载入', () => run(async () => {
        await reload(book?.id);
        changed();
        message('已载入最新图库');
    }));
    refresh.hidden = true;
    stop.hidden = true;
    dialog.append(layout, row(status, refresh, stop));
    status.classList.add('grow');
    search.oninput = renderLibrary;
    query.oninput = renderGrid;
    dialog.addEventListener('close', () => {
        controller?.abort();
        clearTimeout(statusTimer);
        for (const child of root.querySelectorAll('dialog[open]')) child.close();
        host.remove();
    });
    function message(text, sticky = false) {
        clearTimeout(statusTimer);
        status.textContent = text;
        if (!sticky) statusTimer = setTimeout(() => { status.textContent = ''; }, 3800);
    }
    const progress = (...args) => message(galleryProgress(...args), true);
    function run(work) {
        if (busy || !dialog.open) return;
        busy = true;
        controller = new AbortController();
        refresh.hidden = true;
        stop.hidden = false;
        layout.inert = true;
        header.inert = true;
        Promise.resolve().then(work).catch(error => {
            const stopped = controller.signal.aborted;
            if (!stopped) console.warn('[CardGallery]', error);
            if (!dialog.open) return;
            refresh.hidden = false;
            message(stopped ? '已停止。重新载入可查看保存进度。' : error.message, true);
        }).finally(() => {
            busy = false;
            stop.hidden = true;
            layout.inert = false;
            header.inert = false;
        }).catch(error => console.error(error));
    }
    const action = (text, handler, cls) => button(text, () => run(handler), cls);
    function issues() {
        const byId = new Map();
        for (const entry of records) {
            if (!byId.has(entry.id)) byId.set(entry.id, []);
            byId.get(entry.id).push(entry);
        }
        return [...byId.values()].filter(rows => rows.length > 1 || rows[0].local.pending);
    }
    function review(rows) {
        return reviewEdits(root, rows, owner, run, async work => {
            const result = await work(progress, controller.signal);
            await reload(result?.id);
            message(result ? '已保存到「' + result.title + '」' : '已放弃这次修改');
        });
    }
    async function reload(id, reset = false) {
        damaged.clear();
        records = await store.list(undefined, controller.signal, { onDamaged(work, error) {
            damaged.add(work);
            console.warn('[CardGallery]', work, error);
        } });
        controller.signal.throwIfAborted();
        books = active(records);
        owner = current() && target();
        book = id ? books.find(entry => entry.id === id) : linkedBook(books, owner?.link);
        if (!owner && !book) book = books[0];
        editing = !!owner && (book ? book.id === owner.link?.id : !owner.link
            && !records.some(row => row.local.pending?.avatar === owner.avatar));
        check = await checkBook(book, book && !editing ? null : owner?.link, false, controller.signal);
        if (reset) {
            query.value = '';
            group = '';
            grid.scrollTop = 0;
        }
        selection.clear();
        if (!book?.groups.includes(group)) group = '';
        sidebar.classList.toggle('show', !owner && !book);
        renderLibrary();
        renderTools();
        renderGrid();
    }
    async function change(apply, config = {}) {
        if (!editing) throw new Error(MISSING);
        const saved = await edit(owner, book, apply, { progress, signal: controller.signal, ...config });
        await reload(saved.book.id);
        message('已保存到「' + saved.book.title + '」');
    }

    function renderLibrary() {
        entries.replaceChildren();
        const filter = search.value.toLowerCase();
        const cards = SillyTavern.getContext().characters;
        const activeId = owner?.link?.id;
        for (const id of damaged) {
            const name = cards.find(card => binding(card)?.id === id)?.name ?? id.slice(0, 8);
            entries.append(el('small', 'warn', '「' + name + '」图库清单损坏，请从备份恢复。'));
        }
        for (const rows of issues()) {
            entries.append(button('待处理 · ' + rows[0].title, () => review(rows), 'warn'));
        }
        if (owner) entries.append(el('small', '', '当前角色'), action(owner.name, () => reload(null, true), (!book || activeId === book.id) ? 'active' : ''));
        const rest = books.filter((entry, index) => entry.id !== activeId && books.findIndex(row => row.id === entry.id) === index
            && entry.title.toLowerCase().includes(filter));
        for (const [caption, matches] of [['已关联作品', true], ['其他资源包', false]]) {
            const rows = rest.filter(entry => !!linked(entry).length === matches);
            if (!rows.length) continue;
            entries.append(el('small', '', caption));
            for (const entry of rows) entries.append(action(entry.title + ' · ' + entry.items.length, () => reload(entry.id, true), book === entry ? 'active' : ''));
        }
        const select = action('切换角色卡', async () => {
            const picker = options(cards.map((card, index) => [String(index), card.name + ' · ' + card.avatar]));
            if (!await form(root, '切换酒馆中的角色', [['角色', picker]], '切换')) return;
            await SillyTavern.getContext().selectCharacterById(Number(picker.value));
            await reload(null, true);
        });
        entries.append(select);
        sidebar.querySelector('footer')?.remove();
        const footer = el('footer');
        footer.append(el('small', '', '图库共 ' + sizeText(books.reduce((n, entry) => n + totalBytes(entry.items), 0))),
            action('存储管理', manage));
        sidebar.append(footer);
    }
    async function manage() {
        const panel = modal(root, '存储管理', 'sheet');
        for (const entry of books) {
            const remove = button('卸载', () => {
                panel.close();
                run(async () => {
                    const names = linked(entry).map(card => card.name);
                    if (!await form(root, '卸载「' + entry.title + '」？', [], '卸载',
                        (names.length ? '关联角色：' + names.join('、') + '。' : '') + '同账号下使用此包的角色都会缺图。请先导出需要保留的图片。')) return;
                    await store.discard(entry, controller.signal);
                    changed();
                    await reload();
                    message('已卸载资源包');
                });
            }, 'danger');
            panel.append(row(el('span', 'grow', entry.title + ' · ' + sizeText(totalBytes(entry.items))), remove));
        }
        if (!books.length) panel.append(el('p', '', '暂无已安装的图片资源包'));
    }
    async function install(file, repairing = false) {
        message('正在检查资源包…', true);
        const incoming = await unpack(file, undefined, controller.signal, progress);
        const { book: next, images, character } = incoming;
        if (repairing) assertRepair(next, owner?.link);
        const old = linkedBook(await store.list(next.id, controller.signal), next);
        const unrelated = owner && owner.link?.id !== next.id;
        const summary = next.title + ' · v' + next.version + ' · ' + next.items.length + ' 张 · ' + sizeText(totalBytes(next.items));
        const replacing = replacement(old, next);
        const warning = replacing ? '。' + replacing.warning : '';
        if (character && !repairing) {
            const known = linked(next).length > 0;
            const choices = [
                ['create', '新建角色并安装图库', '保留已有角色，导入后打开新角色。'],
                ['images', '仅安装图库', '已导入角色卡？选择此项补图或更新图片。'],
            ];
            if (known) choices.reverse();
            const detail = known ? '已有角色关联此图库。' : '';
            const mode = await chooseAction(root, '导入「' + character.name + '」', detail + summary + warning, choices);
            if (!mode) return message('已取消');
            if (mode === 'create') {
                await installWork(old, incoming, { progress, signal: controller.signal, generating: isGenerating, creating() {
                    stop.hidden = true;
                    message('正在创建角色…', true);
                } });
                dialog.close();
                toastr.success('角色和图库已导入。');
                return;
            }
        } else if (replacing) {
            if (!await form(root, replacing.verb + '「' + old.title + '」？', [], replacing.verb, summary + warning)) return message('已取消');
        } else if (unrelated && !await form(root, '安装其他作品的资源包？', [], '安装',
            summary + '。当前角色不会被重新关联。')) return message('已取消');
        if (owner?.link?.id === next.id) {
            assertTarget(owner);
            if (!repairing) assertRepair(next, owner.link);
        }
        await installBook(old, next, images, progress, controller.signal);
        await reload(next.id, true);
        if (file === importing && editing && check.ready) {
            dialog.close();
            toastr.success('图片已补齐，可以继续游玩。');
            return;
        }
        message('已安装「' + next.title + '」' + (unrelated ? '，当前角色保持不变。' : ''));
    }
    async function attach() {
        const removed = owner.link?.keys?.filter(key => !book.items.some(item => item.key === key)) ?? [];
        const warning = removed.length ? '将移除以下引用，使用它们的页面会缺图：' + removed.join('、') : '';
        if (!await form(root, '关联到「' + owner.name + '」？', [], '关联', '将把「' + book.title + '」的图库引用写入角色卡。' + warning)) return;
        await bind(owner, book, controller.signal);
        await reload();
        message('已关联图库');
    }

    async function add(records, replace) {
        if (!records.length) return;
        const settings = compression(), name = input('图片名称', replace?.name || stem(records[0].name));
        const folder = input('不分组', group);
        const conflicts = options([['keep', '保留两张'], ['replace', '替换同名图片'], ['skip', '跳过']]);
        const fields = replace ? [] : [...(records.length === 1 ? [['名称', name]] : []), ['分组', folder], ['同组重名', conflicts]];
        if (!await form(root, replace ? '替换「' + replace.name + '」' : '添加 ' + records.length + ' 张图片',
            [...fields, ...settings.fields], replace ? '替换' : '添加', replace ? '已有引用保持不变。' : '')) return;
        const skipped = [];
        await change(async (draft, images) => {
            let n = 0, original = 0, savedBytes = 0;
            for (const record of records) {
                controller.signal.throwIfAborted();
                const groupName = folder.value ? label(folder.value) : '';
                const desired = records.length > 1 ? stem(record.name) : label(name.value);
                const match = title => draft.items.find(item => item.group.toLowerCase() === groupName.toLowerCase() && item.name.toLowerCase() === title.toLowerCase());
                const clash = match(desired);
                if (!replace && clash && conflicts.value === 'skip') { skipped.push(desired); continue; }
                const use = replace || (conflicts.value === 'replace' && clash);
                const blob = await record.read(controller.signal);
                const item = await addImage(draft, images, { name: use ? desired : uniqueName(desired, match), group: groupName, replace: use?.key },
                    blob, settings.value());
                original += blob.size;
                savedBytes += item.size;
                progress(++n, records.length, { original, savedBytes });
            }
        });
        if (skipped.length) message('已跳过 ' + skipped.length + ' 张同名图片');
    }
    function receive(files) {
        if (files.length === 1 && /\.zip$/i.test(files[0].name)) run(() => install(files[0]));
        else if (!editing) message('请选择当前角色，再添加图片。');
        else if (files.some(file => !Object.hasOwn(FORMATS, file.type) && !/\.(png|jpe?g|gif|webp)$/i.test(file.name))) {
            message('请选择 PNG、JPEG、WebP、GIF 图片，或单个 ZIP 资源包。');
        } else run(() => add(localFiles(files)));
    }
    const capture = event => { event.preventDefault(); event.stopPropagation(); };
    dialog.ondragover = dialog.ondragenter = dialog.ondragleave = capture;
    dialog.ondrop = event => { capture(event); receive([...event.dataTransfer.files]); };
    dialog.onpaste = event => {
        if (event.clipboardData.files.length) {
            capture(event);
            receive([...event.clipboardData.files]);
        }
    };
    async function batch(items, operation) {
        const fields = [], args = {}, first = items[0];
        const folder = input('不分组', group || first.group), name = input('名称', first.name), key = input('引用名', first.key);
        const settings = compression(true);
        const labels = { remove: '删除', compress: '压缩', move: '移动', rename: '重命名' };
        if (operation === 'move') fields.push(['目标分组', folder]);
        if (operation === 'rename') fields.push(['名称', name], ['引用名', key]);
        if (operation === 'compress') fields.push(...settings.fields);
        const detail = operation === 'remove' ? confirmRemove + '\n' + items.map(item => item.name).join('、')
            : operation === 'rename' ? '只改名称会保留现有引用。修改引用名后，需要同步修改前端代码。'
                : operation === 'compress' ? '压缩后将替换图库中的静态图片。动图保持原样。' : '';
        if (!await form(root, labels[operation] + ' ' + items.length + ' 张图片', fields, '确认' + labels[operation], detail)) return;
        if (operation === 'rename') Object.assign(args, { name: name.value, newKey: key.value });
        if (operation === 'move') args.group = folder.value;
        if (operation === 'compress') Object.assign(args, settings.value());
        await change(async (draft, images) => {
            for (const [i, item] of items.entries()) {
                controller.signal.throwIfAborted();
                await modify(draft, images, item.key, operation, args, controller.signal);
                progress(i + 1, items.length);
            }
        });
    }
    async function downloads(items) {
        if (items.length === 1) {
            const item = items[0];
            download(new Blob([await store.read(book, item, controller.signal)], { type: item.mime }), fileName(item));
        } else {
            const zip = await writeZip(items, item => store.read(book, item, controller.signal), progress, controller.signal);
            download(zip, '选中的图片.zip');
        }
        message('已生成下载文件');
    }
    async function createGroup() {
        const field = input('例如：角色立绘');
        if (!await form(root, '新建分组', [['分组名称', field]], '创建')) return;
        const value = label(field.value);
        await change(draft => { if (!draft.groups.includes(value)) draft.groups.push(value); });
        group = value;
        renderTools();
        renderGrid();
    }
    function more() {
        const panel = modal(root, '图库操作', 'sheet');
        function entry(text, work) {
            panel.append(button(text, () => { panel.close(); run(work); }));
        }
        if (editing) {
            entry('从画图记录添加', async () => add(await pickSource(root, true)));
            entry('从助手工作区添加', async () => add(await pickSource(root, false)));
            entry('新建分组', createGroup);
            if (book && !same(owner.link.keys, book.items.map(item => item.key))) entry('同步角色卡引用', attach);
            if (book) entry('复制为独立图库', async () => {
                if (await form(root, '为当前角色复制一份图库？', [], '复制并关联', '其他角色仍使用原图库。')) {
                    await change(() => {}, { fork: true });
                }
            });
        }
        if (book) {
            entry('复制给 AI', async () => {
                const sample = book.items[0] && references(book.items[0].key);
                await copy(['角色卡图库（分组 · 引用名）', ...book.items.map(item => (item.group || '未分组') + ' · ' + item.key),
                    sample?.html, sample?.background, sample?.js].filter(Boolean).join('\n'));
                message('已复制图片目录和用法');
            });
            entry('检查图片', async () => {
                check = await checkBook(book, editing ? owner.link : null, true, controller.signal, progress);
                renderTools();
                renderGrid();
                message(check.ready ? '图片齐全' : '请检查缺图和资源包版本');
            });
        }
    }

    async function publish() {
        const format = editing ? await chooseAction(root, '导出「' + owner.name + '」', '', [
            ['charx', '完整作品 · CharX', '保存当前角色卡，连同头像和全部图库图片一起导出。'],
            ['zip', '仅图片资源包 · ZIP', '包含全部图库图片。首次发布时请另外分享角色卡。'],
        ]) : 'zip';
        if (!format) return;
        const result = await exportBook(book, progress, controller.signal, editing ? owner : undefined, format);
        await reload(book.id);
        message(format === 'charx' ? '已生成「' + result.name + '」。玩家直接拖进酒馆或用角色导入按钮打开即可。' : '资源包已生成，请连同角色卡一起分享。');
    }
    function renderTools() {
        tools.replaceChildren();
        groups.replaceChildren();
        for (const rows of issues()) {
            if (rows[0].id !== (book?.id ?? owner?.link?.id)
                && (book || !rows.some(row => row.local.pending?.avatar && row.local.pending.avatar === owner?.avatar))) continue;
            const conflict = !singleDraft(rows);
            const label = conflict ? '有多份修改' : '有未完成的保存';
            tools.append(row(el('span', 'warn grow', '「' + rows[0].title + '」' + label), button(conflict ? '查看差异' : '继续处理', () => review(rows))));
        }
        title.textContent = (editing || !book ? owner?.name : book.title) || '选择作品';
        if (selection.size) {
            const items = book.items.filter(item => selection.has(item));
            const bar = row(el('strong', 'grow', '已选 ' + selection.size + ' 张'), action('下载', () => downloads(items)));
            if (editing) bar.append(action('移动', () => batch(items, 'move')), action('压缩', () => batch(items, 'compress')),
                action('删除', () => batch(items, 'remove'), 'danger'));
            bar.append(button('取消', () => { selection.clear(); renderTools(); renderGrid(); }));
            tools.append(bar);
        } else {
            const info = el('div', 'grow');
            info.append(el('strong', '', (editing || !book ? owner?.name : book.title) || '选择作品'));
            if (book) {
                const release = !book.local.published ? '尚未发布' : 'v' + book.version + (book.local.published === fingerprint(book) ? '' : ' · 有修改');
                info.append(el('small', '', book.items.length + ' 张 · ' + sizeText(totalBytes(book.items)) + ' · ' + release));
            }
            const bar = row(info);
            if (editing) bar.append(button('＋ 添加图片', () => choose(accept, true, receive), 'primary'));
            else if (book && owner && !owner.link) bar.append(action('关联当前角色', attach));
            if (book) bar.append(action(editing ? '导出' : '导出资源包', publish));
            if (editing || book) bar.append(button('更多', more));
            tools.append(bar);
        }
        if (!check.ready) {
            if (!book && damaged.has(owner?.link?.id)) tools.append(el('p', 'warn', '当前图库清单损坏，请从备份恢复。'));
            else {
                const reason = !check.installed ? MISSING : [check.outdated ? '请更新资源包' : '', check.missing.length ? '缺少：' + check.missing.join('、') : ''].filter(Boolean).join(' · ');
                tools.append(row(el('span', 'warn grow', reason), button(noticeMissing, book && !editing ? pickPackage : repair)));
            }
        }
        if (book) {
            const tabs = el('div', 'tabs');
            for (const folder of ['', ...book.groups]) tabs.append(button(folder || '全部', () => {
                group = folder;
                grid.scrollTop = 0;
                renderTools();
                renderGrid();
            }, group === folder ? 'active' : ''));
            if (editing) tabs.append(action('＋ 分组', createGroup));
            groups.append(tabs, query, size);
        }
    }

    function renderGrid() {
        const scroll = grid.scrollTop;
        grid.replaceChildren();
        const filter = query.value.toLowerCase();
        const items = (book?.items ?? []).filter(item => (!group || item.group === group)
            && (item.name + ' ' + item.key).toLowerCase().includes(filter));
        if (!items.length) {
            const empty = el('div', 'empty');
            empty.append(el('strong', '', !owner && !book ? '选择角色或导入资源包' : filter ? '找不到匹配的图片' : '这里还没有图片'));
            if (editing && !filter) empty.append(el('span', '', '拖入或粘贴图片'), button('选择图片', () => choose(accept, true, receive), 'primary'));
            if (!book) empty.append(owner?.link ? button(noticeMissing, repair) : button(importLabel, pickPackage));
            grid.append(empty);
        }
        for (const [index, item] of items.entries()) {
            const tile = el('div', 'tile'), img = el('img');
            img.alt = item.name;
            img.loading = 'lazy';
            img.decoding = 'async';
            const missing = check.missing.includes(item.key);
            if (!missing) img.src = imageUrl(book, item);
            const toggle = () => {
                if (selection.has(item)) selection.delete(item); else selection.add(item);
                tile.classList.toggle('active', selection.has(item));
                tick.setAttribute('aria-pressed', String(selection.has(item)));
                renderTools();
            };
            const show = () => preview(root, book, items, index, editing, (entry, operation) => {
                if (operation === 'replace') choose(accept, false, files => run(() => add(localFiles(files), entry)));
                else if (operation === 'download') run(() => downloads([entry]));
                else run(() => batch([entry], operation));
            });
            let timer, held = false;
            const view = button('', () => {
                if (held) { held = false; return; }
                if (selection.size) toggle(); else show();
            }, 'view');
            view.oncontextmenu = event => { event.preventDefault(); if (!held) show(); };
            view.onpointerdown = event => {
                held = false;
                if (event.pointerType === 'touch') timer = setTimeout(() => { held = true; toggle(); }, 550);
            };
            view.onpointerup = view.onpointercancel = view.onpointermove = () => clearTimeout(timer);
            const tick = button('✓', toggle, 'tick');
            tick.setAttribute('aria-label', '选择 ' + item.name);
            tick.setAttribute('aria-pressed', String(selection.has(item)));
            tile.classList.toggle('active', selection.has(item));
            view.append(img, el('span', missing ? 'warn' : '', (missing ? '缺失 · ' : '') + fileName(item)));
            tile.append(view, tick);
            grid.append(tile);
        }
        grid.scrollTop = scroll;
    }
    run(async () => { await reload(null, true); if (importing) await install(importing, true); });
    return dialog;
}
