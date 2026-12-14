const tokens = new Intl.NumberFormat('zh-CN');
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 3 });
const percent = new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 1 });

function cacheLabel(usage, label, condensed = false) {
    if (usage?.cachedInputTokens === undefined) return condensed ? `${label}  —` : '';
    const format = condensed ? value => compact.format(value).replace('K', 'k') : tokens.format;
    const cached = format(usage.cachedInputTokens);
    const base = usage.reportedInputTokens ?? usage.inputTokens;
    const rate = base > 0 ? percent.format(usage.cachedInputTokens / base) : '—';
    if (condensed) return `${label}  ${cached} / ${format(base)}  ${rate}`;
    const partial = base !== usage.inputTokens ? ` / ${format(base)}` : '';
    return `${label} ${cached}${partial}（${rate}）`;
}

export function formatTurnUsage(usage) {
    if (!usage) return '';
    const input = `输入 ${tokens.format(usage.inputTokens)}`;
    const output = usage.outputTokens === undefined ? '' : `输出 ${tokens.format(usage.outputTokens)}`;
    return [input, cacheLabel(usage, '缓存命中'), output].filter(Boolean).join(' · ');
}

export function formatSessionUsage(usage) {
    return [cacheLabel(usage?.last, '上次命中', true), cacheLabel(usage?.total, '累计命中', true)].join('\n');
}
