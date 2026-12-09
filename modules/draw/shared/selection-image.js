// 选段生图：在 AI 消息里选中一段文字，浮出按钮，把该段交给场景规划器扩写后定点出图。
// 本文件只负责捕获选区与展示状态；生图链路完全复用各 provider 的聊天槽位管线。

import { observeAsyncCallback } from '../../../shared/common/async-errors.js';
import { SCENE_SELECTION_COPY } from './scene-selection.js';
import { DRAW_RUN_SUBMISSION_COPY } from './draw-capsule-copy.js';
import { DRAW_LAYERS } from './draw-visuals.js';
import { MIN_SELECTION_LENGTH, SELECTION_CONTEXT_CHARS } from './selection-locate.js';

const BUTTON_ID = 'xb-selection-image-btn';

let initialized = false;
// 按钮点击时浏览器会先清空文字选区，触发目标必须在选区阶段缓存
let pendingTarget = null;
let selectionTimer = 0;

function ensureStyle() {
    if (document.getElementById(`${BUTTON_ID}-style`)) return;
    const style = document.createElement('style');
    style.id = `${BUTTON_ID}-style`;
    style.textContent = `
#${BUTTON_ID} {
    position: absolute; z-index: ${DRAW_LAYERS.floating}; display: none;
    align-items: center; gap: 6px;
    min-height: 32px; padding: 5px 10px; border: 1px solid var(--SmartThemeBorderColor, #444);
    border-radius: 8px; cursor: pointer; font-size: 12px; white-space: nowrap;
    background: var(--SmartThemeBlurTintColor, #2a2a2a);
    color: var(--SmartThemeBodyColor, #ddd);
    box-shadow: 0 2px 10px rgba(0,0,0,.35);
}
#${BUTTON_ID}:hover { filter: brightness(1.2); }
#${BUTTON_ID}:disabled { cursor: wait; opacity: .75; }
@media (pointer: coarse) { #${BUTTON_ID} { min-height: 44px; } }
`;
    document.head.appendChild(style);
}

function getButton() {
    return document.getElementById(BUTTON_ID);
}

function isEditableTarget(node) {
    return !!(node instanceof Element && node.closest('textarea, input, [contenteditable="true"]'));
}

// 只在 AI 消息正文里响应；编辑器、输入框、用户楼层一律忽略
function resolveSelectionTarget(selection) {
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
    const range = selection.getRangeAt(0);
    const host = range.commonAncestorContainer instanceof Element
        ? range.commonAncestorContainer
        : range.commonAncestorContainer?.parentElement;
    const mesText = host?.closest?.('.mes_text');
    const mes = mesText?.closest?.('.mes');
    if (!mesText || !mes || isEditableTarget(host)) return null;
    const text = String(selection.toString() || '').trim();
    if (text.length < MIN_SELECTION_LENGTH) return null;
    const mesid = Number(mes.getAttribute('mesid'));
    if (!Number.isFinite(mesid) || mesid < 0) return null;
    const context = window.SillyTavern?.getContext?.();
    const message = context?.chat?.[mesid];
    if (!message || message.is_user || message.is_system) return null;
    const before = document.createRange();
    before.selectNodeContents(mesText);
    before.setEnd(range.startContainer, range.startOffset);
    const after = document.createRange();
    after.selectNodeContents(mesText);
    after.setStart(range.endContainer, range.endOffset);
    return { mesid, text, range, chat: context.chat, chatId: context.chatId, message, sourceText: message.mes,
        swipeIndex: message.swipe_id ?? 0, contextBefore: before.toString().slice(-SELECTION_CONTEXT_CHARS),
        contextAfter: after.toString().slice(0, SELECTION_CONTEXT_CHARS) };
}

function placeButton(target) {
    const button = getButton();
    if (!button) return;
    const rect = target.range.getBoundingClientRect();
    button.style.display = 'flex';
    const viewport = window.visualViewport;
    const minX = (viewport?.offsetLeft ?? 0) + 8;
    const maxX = minX + (viewport?.width ?? document.documentElement.clientWidth) - button.offsetWidth - 16;
    const minY = (viewport?.offsetTop ?? 0) + 8;
    const maxY = minY + (viewport?.height ?? document.documentElement.clientHeight) - button.offsetHeight - 16;
    let top;
    if (window.matchMedia('(pointer: coarse)').matches) {
        const composer = document.getElementById('send_form')?.getBoundingClientRect();
        const chatBottom = composer?.height > 0 ? Math.min(maxY, composer.top - button.offsetHeight - 8) : maxY;
        // Leave room below the selection for the native drag handle.
        top = Math.min(rect.bottom + 32, chatBottom);
    } else {
        const above = rect.top - button.offsetHeight - 8;
        top = above >= minY ? above : rect.bottom + 8;
    }
    button.style.left = `${window.scrollX + Math.max(minX, Math.min(rect.left, maxX))}px`;
    button.style.top = `${window.scrollY + Math.max(minY, Math.min(top, maxY))}px`;
}

function hideButton() {
    pendingTarget = null;
    const button = getButton();
    if (button) button.style.display = 'none';
}

function setBusy(button, busy) {
    if (!button) return;
    button.disabled = busy;
    const icon = document.createElement('i');
    icon.className = busy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-image';
    icon.setAttribute('aria-hidden', 'true');
    button.replaceChildren(icon, busy ? '补图中…' : '画此处');
}

async function triggerGeneration(target) {
    const facade = window.xiaobaixDraw;
    if (!facade?.getStatus?.().ready) {
        window.toastr?.warning('请先开启小白X画图模块并选择画图后端');
        return;
    }
    if (typeof facade.generateSelectionImage !== 'function') {
        window.toastr?.warning('当前画图后端暂不支持选段生图');
        return;
    }
    const button = getButton();
    setBusy(button, true);
    try {
        const result = await facade.generateSelectionImage({
            messageId: target.mesid, selectionText: target.text, expectedSourceText: target.sourceText,
            contextBefore: target.contextBefore, contextAfter: target.contextAfter,
        });
        if (result?.status === 'accepted' || result?.status === 'uncertain') {
            window.toastr?.info(DRAW_RUN_SUBMISSION_COPY[result.status]);
        } else if (result?.aborted) return;
        else if (Number(result?.success) > 0) window.toastr?.success(`选段配图完成（${result.success}/${result.total}）`);
        else window.toastr?.error('选段配图未生成任何图片');
    } catch (error) {
        if (!error?.drawTaskReported && error?.name !== 'AbortError' && error?.name !== 'StoppingException') {
            console.error('[SelectionImage] 选段生图失败:', error);
            window.toastr?.error(error?.message || '选段生图失败');
        }
    } finally {
        if (getButton() === button) {
            setBusy(button, false);
            hideButton();
        }
    }
}

function syncSelectedPassage() {
    const button = getButton();
    if (!button || button.disabled) return;
    const target = resolveSelectionTarget(window.getSelection());
    if (!target) { hideButton(); return; }
    pendingTarget = target;
    placeButton(target);
}

function handleMouseUp(event) {
    if (event.target instanceof Element && event.target.closest(`#${BUTTON_ID}`)) return;
    syncSelectedPassage();
}

// iOS/iPadOS 触屏选词只触发 selectionchange/touchend，不会触发 mouseup，需在此兜底
function handleSelectionChange() {
    clearTimeout(selectionTimer);
    selectionTimer = window.setTimeout(syncSelectedPassage, 200);
}

function ensureButton() {
    if (getButton()) return;
    ensureStyle();
    const button = document.createElement('button');
    button.id = BUTTON_ID;
    button.type = 'button';
    setBusy(button, false);
    // mousedown 阻止默认，避免浏览器点击时清空文字选区
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', observeAsyncCallback(async (event) => {
        event.stopPropagation();
        const target = pendingTarget;
        pendingTarget = null;
        if (!target || button.disabled) { hideButton(); return; }
        const context = window.SillyTavern?.getContext?.();
        if (!context || context.chat !== target.chat || context.chatId !== target.chatId || context.chat?.[target.mesid] !== target.message
            || (target.message.swipe_id ?? 0) !== target.swipeIndex) {
            hideButton();
            return;
        }
        if (target.message.mes !== target.sourceText) {
            window.toastr?.warning(SCENE_SELECTION_COPY.sourceChanged);
            hideButton();
            return;
        }
        await triggerGeneration(target);
    }, { source: import.meta.url, operation: 'generateSelectionImage' }));
    document.body.appendChild(button);
    document.addEventListener('scroll', hideButton, true);
    window.addEventListener('resize', hideButton);
}

export function initSelectionImage() {
    if (initialized) return;
    initialized = true;
    ensureStyle();
    ensureButton();
    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('selectionchange', handleSelectionChange);
    document.addEventListener('touchend', handleSelectionChange);
}

export function cleanupSelectionImage() {
    if (!initialized) return;
    initialized = false;
    pendingTarget = null;
    clearTimeout(selectionTimer);
    document.removeEventListener('mouseup', handleMouseUp);
    document.removeEventListener('selectionchange', handleSelectionChange);
    document.removeEventListener('touchend', handleSelectionChange);
    document.removeEventListener('scroll', hideButton, true);
    window.removeEventListener('resize', hideButton);
    getButton()?.remove();
    document.getElementById(`${BUTTON_ID}-style`)?.remove();
}
