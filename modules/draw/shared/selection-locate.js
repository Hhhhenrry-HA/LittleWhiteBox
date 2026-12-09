import { collectFilterRuleRanges, normalizeMessageSceneSourceText } from './scene-source.js';
import { createDrawImageSlotRegex } from './image-marker-syntax.js';

export const MIN_SELECTION_LENGTH = 2;
export const SELECTION_CONTEXT_CHARS = 80;

const NAMED_HTML_ENTITIES = Object.freeze({
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: '\'',
    nbsp: ' ',
    mdash: '—',
    ndash: '–',
    hellip: '…',
    lsquo: '‘',
    rsquo: '’',
    ldquo: '“',
    rdquo: '”',
    middot: '·',
    times: '×',
    copy: '©',
});

const BLOCK_CLOSING_TAGS = new Set([
    'p', 'div', 'li', 'blockquote',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'section', 'article', 'pre', 'tr', 'dd', 'dt',
]);
const PARAGRAPH_TAGS = new Set(['p', 'li', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'dd', 'dt']);

function decodeHtmlEntityAt(source, startIndex) {
    if (source[startIndex] !== '&') return null;
    const semi = source.indexOf(';', startIndex + 1);
    if (semi < 0 || semi - startIndex > 12) return null;
    const body = source.slice(startIndex + 1, semi);
    if (!body) return null;

    if (body[0] === '#') {
        const isHex = body[1] === 'x' || body[1] === 'X';
        const rawCode = isHex ? body.slice(2) : body.slice(1);
        if (!rawCode || (isHex ? !/^[0-9a-fA-F]+$/.test(rawCode) : !/^[0-9]+$/.test(rawCode))) {
            return null;
        }
        const codePoint = Number.parseInt(rawCode, isHex ? 16 : 10);
        if (!Number.isFinite(codePoint) || codePoint <= 0 || codePoint > 0x10FFFF) return null;
        try {
            return { ch: String.fromCodePoint(codePoint), end: semi + 1 };
        } catch {
            return null;
        }
    }

    const key = body.toLowerCase();
    if (!Object.hasOwn(NAMED_HTML_ENTITIES, key)) return null;
    return { ch: NAMED_HTML_ENTITIES[key], end: semi + 1 };
}

function tagAt(source, index) {
    const regex = /<\s*(\/?)([a-zA-Z][\w:-]*)(?=[\s/>])(?:[^'">]|"[^"]*"|'[^']*')*>/y;
    regex.lastIndex = index;
    const match = regex.exec(source);
    return match && { end: regex.lastIndex, closing: Boolean(match[1]), name: match[2].toLowerCase() };
}

function skipRawElement(source, tag) {
    const regex = tag.name === 'style' ? /<\/style\s*>/gi : /<\/script\s*>/gi;
    regex.lastIndex = tag.end;
    return regex.test(source) ? regex.lastIndex : source.length;
}

// Single-pass visible text projection:
// Strips comments, <style>/<script>, image slot markers, HTML tags, and simple
// markdown wrappers while recording the exact [start, end) source span for each
// projected character. Whitespace runs collapse to a single space.
export function scanVisibleProjection(sourceText) {
    const source = String(sourceText ?? '');
    const slot = createDrawImageSlotRegex('iy');
    const visChars = [];
    const srcMap = [];
    const openParagraphs = [];
    const paragraphs = [];
    let index = 0;
    let lastWasSpace = false;

    const pushChar = (ch, start, end) => {
        if (/\s/.test(ch)) {
            if (!lastWasSpace && visChars.length > 0) {
                visChars.push(' ');
                srcMap.push([start, end]);
                lastWasSpace = true;
            }
            return;
        }
        for (let unit = 0; unit < ch.length; unit++) {
            visChars.push(ch[unit]);
            srcMap.push([start, end]);
        }
        lastWasSpace = false;
    };

    while (index < source.length) {
        const ch = source[index];

        // HTML comments: <!-- ... -->
        if (ch === '<' && source.startsWith('<!--', index)) {
            const commentEnd = source.indexOf('-->', index + 4);
            index = commentEnd < 0 ? source.length : commentEnd + 3;
            continue;
        }

        // HTML tags (including <style>/<script> blocks)
        if (ch === '<') {
            const tag = tagAt(source, index);
            if (tag) {
                const raw = !tag.closing && (tag.name === 'style' || tag.name === 'script');
                if (PARAGRAPH_TAGS.has(tag.name)) {
                    if (!tag.closing) openParagraphs.push({ name: tag.name, start: tag.end });
                    else {
                        const open = openParagraphs.findLastIndex(({ name }) => name === tag.name);
                        if (open !== -1) {
                            paragraphs.push({ start: openParagraphs[open].start, end: tag.end });
                            openParagraphs.length = open;
                        }
                    }
                }
                index = raw ? skipRawElement(source, tag) : tag.end;
                if (raw || tag.name === 'br' || tag.name === 'hr' || BLOCK_CLOSING_TAGS.has(tag.name)) {
                    pushChar(' ', index, index);
                }
                continue;
            }
        }

        // Image slot placeholders: [image:slot-...]
        if (ch === '[') {
            slot.lastIndex = index;
            if (slot.test(source)) {
                index = slot.lastIndex;
                pushChar(' ', index, index);
                continue;
            }
        }

        // Line-leading markdown blockquote / heading prefixes
        if (index === 0 || source[index - 1] === '\n') {
            const prefixMatch = /^ {0,3}(?:(?:>[ \t]?)+|#{1,6}[ \t]+)/.exec(source.slice(index));
            if (prefixMatch) {
                index += prefixMatch[0].length;
                continue;
            }
        }

        // Simple inline markdown delimiters (**, __, ~~, *, _, `)
        if (ch === '*' || ch === '_' || ch === '~' || ch === '`') {
            const next = source[index + 1];
            if ((ch === '*' && next === '*') || (ch === '_' && next === '_') || (ch === '~' && next === '~')) {
                index += 2;
                continue;
            }
            if (ch === '*' || ch === '`'
                || (ch === '_' && (!/[\p{L}\p{N}]/u.test(source[index - 1] ?? '') || !/[\p{L}\p{N}]/u.test(next ?? '')))) {
                index += 1;
                continue;
            }
        }

        // HTML entities
        if (ch === '&') {
            const decoded = decodeHtmlEntityAt(source, index);
            if (decoded) {
                pushChar(decoded.ch, index, decoded.end);
                index = decoded.end;
                continue;
            }
        }

        pushChar(ch, index, index + 1);
        index += 1;
    }

    while (visChars.length > 0 && visChars[visChars.length - 1] === ' ') {
        visChars.pop();
        srcMap.pop();
    }

    return { vis: visChars.join(''), srcMap, paragraphs };
}

const SEARCH_SPACE = /[\s\u200B\uFEFF]/g;

function buildCompactTextWithIndex(text) {
    const chars = [];
    const indexMap = [];
    for (let i = 0; i < text.length; i += 1) {
        const ch = text[i];
        if (/[\s\u200B\uFEFF]/.test(ch)) continue;
        chars.push(ch);
        indexMap.push(i);
    }
    return { compact: chars.join(''), indexMap };
}

function scoreContextMatch(vis, matchStart, matchEnd, ctxBefore, ctxAfter) {
    let score = 0;
    const before = ctxBefore.replace(SEARCH_SPACE, '');
    if (before) {
        const windowBefore = vis.slice(Math.max(0, matchStart - before.length), matchStart);
        let matched = 0;
        const maxLen = Math.min(before.length, windowBefore.length);
        while (matched < maxLen && before[before.length - 1 - matched] === windowBefore[windowBefore.length - 1 - matched]) {
            matched += 1;
        }
        score += matched * 2;
    }

    const after = ctxAfter.replace(SEARCH_SPACE, '');
    if (after) {
        const windowAfter = vis.slice(matchEnd, matchEnd + after.length);
        let matched = 0;
        const maxLen = Math.min(after.length, windowAfter.length);
        while (matched < maxLen && after[matched] === windowAfter[matched]) {
            matched += 1;
        }
        score += matched * 2;
    }

    return score;
}

function findBestVisibleMatch(vis, needle, contextBefore, contextAfter) {
    // Range.toString() and the raw projection differ at paragraph breaks.
    // Use the same compact coordinates for the match and its two anchors.
    const { compact, indexMap } = buildCompactTextWithIndex(vis);
    const candidates = [];
    let from = 0;
    while (from <= compact.length - needle.length) {
        const pos = compact.indexOf(needle, from);
        if (pos < 0) break;
        candidates.push({ start: pos, end: pos + needle.length });
        from = pos + 1;
    }
    let best = null;
    let bestScore = -1;
    for (const candidate of candidates) {
        const score = scoreContextMatch(compact, candidate.start, candidate.end, contextBefore, contextAfter);
        if (score > bestScore) {
            best = candidate;
            bestScore = score;
        } else if (score === bestScore) best = null;
    }
    return best && { start: indexMap[best.start], end: indexMap[best.end - 1] + 1 };
}

// Advance from selection end to the end of the enclosing paragraph/line in cleanSource.
// Stops at '\n', <br>, <hr>, or a closing block tag (such as </p>), never crossing into
// a following sibling block on the same line (e.g. `</p><p>`).
function advanceToParagraphEnd(cleanSource, startOffset, excluded) {
    let cursor = Math.min(Math.max(0, startOffset), cleanSource.length);

    while (cursor < cleanSource.length) {
        const range = excluded.find(([start, end]) => start <= cursor && cursor < end);
        if (range) {
            cursor = range[1];
            continue;
        }
        const ch = cleanSource[cursor];
        if (ch === '\n') {
            return cursor;
        }
        if (ch === '\r') {
            return cursor;
        }
        if (ch === '<') {
            if (cleanSource.startsWith('<!--', cursor)) {
                const commentEnd = cleanSource.indexOf('-->', cursor + 4);
                cursor = commentEnd < 0 ? cleanSource.length : commentEnd + 3;
                continue;
            }
            const tag = tagAt(cleanSource, cursor);
            if (tag) {
                if (tag.name === 'br' || tag.name === 'hr') return tag.end;
                if (BLOCK_CLOSING_TAGS.has(tag.name)) {
                    return tag.closing ? tag.end : cursor;
                }
                cursor = !tag.closing && (tag.name === 'style' || tag.name === 'script')
                    ? skipRawElement(cleanSource, tag) : tag.end;
                continue;
            }
        }
        cursor += 1;
    }

    return cleanSource.length;
}

// When the paragraph already has one or more [image:...] slots appended below it,
// advance cleanOffset to the last trailing slot's clean boundary so
// insertScenePlacementsPreservingSlots appends the new slot chronologically after them.
function advancePastTrailingParagraphSlots(rawSource, cleanOffset) {
    const rawSlots = [];
    const regex = createDrawImageSlotRegex();
    let match;
    let removed = 0;
    while ((match = regex.exec(rawSource)) !== null) {
        rawSlots.push({
            rawStart: match.index,
            rawEnd: match.index + match[0].length,
            cleanStart: match.index - removed,
        });
        removed += match[0].length;
    }
    if (rawSlots.length === 0) return cleanOffset;

    // Find raw position matching cleanOffset (before any slot at cleanOffset).
    let rawPos = cleanOffset;
    let slotIdx = 0;
    while (slotIdx < rawSlots.length && rawSlots[slotIdx].cleanStart < cleanOffset) {
        rawPos += rawSlots[slotIdx].rawEnd - rawSlots[slotIdx].rawStart;
        slotIdx += 1;
    }

    let nextCleanOffset = cleanOffset;
    while (slotIdx < rawSlots.length) {
        const gap = rawSource.slice(rawPos, rawSlots[slotIdx].rawStart);
        // Only consume a single line-break gap separating the paragraph/previous slot from the next trailing slot.
        if (!/^[ \t]*(?:\r?\n[ \t]*)?$/.test(gap)) break;
        nextCleanOffset = rawSlots[slotIdx].cleanStart;
        rawPos = rawSlots[slotIdx].rawEnd;
        slotIdx += 1;
    }

    return nextCleanOffset;
}

export function locateSelectionInSource(sourceText, { selectionText, contextBefore = '', contextAfter = '' }, filterRules) {
    const needle = String(selectionText ?? '').replace(SEARCH_SPACE, '');
    if (needle.length < MIN_SELECTION_LENGTH) return null;

    const rawSource = String(sourceText ?? '');
    const cleanSource = normalizeMessageSceneSourceText(rawSource);
    if (!cleanSource.trim()) return null;

    const excluded = collectFilterRuleRanges(cleanSource, filterRules);
    const { vis, srcMap, paragraphs } = scanVisibleProjection(cleanSource);
    if (!vis) return null;

    const match = findBestVisibleMatch(vis, needle, contextBefore, contextAfter);
    if (!match || match.start < 0 || match.end <= match.start || match.end > srcMap.length) {
        return null;
    }

    const selectionStart = srcMap[match.start][0];
    const selectionEnd = srcMap[match.end - 1][1];
    if (excluded.some(([start, end]) => start < selectionEnd && end > selectionStart)) return null;
    const paragraphEnd = paragraphs.find(({ start, end }) => start <= selectionEnd && selectionEnd < end)?.end
        ?? advanceToParagraphEnd(cleanSource, selectionEnd, excluded);
    if (excluded.some(([start, end]) => start < paragraphEnd && paragraphEnd < end)) return null;
    const insertOffset = advancePastTrailingParagraphSlots(rawSource, paragraphEnd);

    return { cleanSource, insertOffset };
}
