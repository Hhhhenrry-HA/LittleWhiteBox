import { button, copy, el, modal, row, sizeText } from './controls.js';
import { fileName, references } from './model.js';
import { imageUrl } from './sprites.js';

export function preview(root, book, items, index, editing, perform) {
    const dialog = modal(root, '', 'preview');
    const stage = el('div', 'stage'), image = el('img'), strip = el('div', 'strip'), details = el('aside');
    const zoom = button('放大', () => {
        zoom.textContent = stage.classList.toggle('zoom') ? '适应窗口' : '放大';
    });
    stage.append(image);
    const prev = button('‹', () => display(index - 1), 'arrow');
    const next = button('›', () => display(index + 1), 'arrow');
    prev.setAttribute('aria-label', '上一张');
    next.setAttribute('aria-label', '下一张');
    const canvas = el('section');
    canvas.append(stage, prev, next, zoom);
    dialog.append(canvas, details, strip);
    const thumbs = items.map((item, i) => {
        const thumb = button('', () => display(i));
        const img = el('img');
        img.alt = item.name;
        img.loading = 'lazy';
        img.src = imageUrl(book, item);
        thumb.append(img);
        strip.append(thumb);
        return thumb;
    });
    function display(i) {
        index = (i + items.length) % items.length;
        const item = items[index];
        dialog.querySelector('strong').textContent = fileName(item) + ' · ' + (index + 1) + ' / ' + items.length;
        image.alt = item.name;
        image.src = imageUrl(book, item);
        zoom.textContent = '放大';
        stage.classList.remove('zoom');
        for (const thumb of thumbs) thumb.classList.toggle('active', thumb === thumbs[index]);
        thumbs[index].scrollIntoView({ block: 'nearest', inline: 'nearest' });
        details.replaceChildren(el('strong', '', item.name), el('small', '', (item.group || '未分组') + ' · ' + item.width + ' × ' + item.height + ' · ' + sizeText(item.size)));
        const refs = references(item.key);
        details.append(el('span', 'key', '引用名：' + item.key));
        const copyButtons = row();
        for (const [key, name] of [['key', '复制引用名'], ['html', 'HTML'], ['background', '背景图'], ['css', 'CSS'], ['js', 'JS']]) {
            const btn = button(name, () => {
                copy(refs[key]).then(() => { btn.textContent = '已复制'; }).catch(error => { btn.textContent = error.message; });
            });
            copyButtons.append(btn);
        }
        details.append(copyButtons);
        const actions = row();
        for (const [id, text] of [['replace', '替换图片'], ['rename', '重命名'], ['move', '移动'], ['compress', '压缩'], ['download', '下载'], ['remove', '删除']]) {
            if (editing || id === 'download') actions.append(button(text, () => {
                dialog.close();
                perform(item, id);
            }, id === 'remove' ? 'danger' : ''));
        }
        details.append(actions);
    }
    dialog.onkeydown = event => {
        if (event.key === 'ArrowLeft') display(index - 1);
        if (event.key === 'ArrowRight') display(index + 1);
    };
    let start;
    stage.ontouchstart = event => { start = event.touches[0].clientX; };
    stage.ontouchend = event => {
        const delta = event.changedTouches[0].clientX - start;
        if (Math.abs(delta) > 55 && !stage.classList.contains('zoom')) display(index + (delta > 0 ? -1 : 1));
    };
    display(index);
}
