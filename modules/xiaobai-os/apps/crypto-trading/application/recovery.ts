import { amount, max, units } from '../../../domains/crypto-trading/money.js';
import { applyFunding, atRisk, available, liquidationPrice, project, settleFunding } from '../../../domains/crypto-trading/ledger.js';
import type { Event, Position, TradingData, Symbol } from '../../../domains/crypto-trading/types.js';
import { publicGet } from '../market/binance.js';

type Funding = { fundingTime: number; fundingRate: string; markPrice: string };
export type RecoveryHistory = { start: number; funding: Funding[]; minutes: unknown[][]; missing?: boolean };
export type RiskMark = { price: string; at: number; next: number; bid?: string; ask?: string };
const minute = 60_000, hour = 60 * minute;
const fundingPeriod = (at: number) => Math.floor(at / 1000);

export async function loadRecoveryHistory(data: TradingData, symbol: Symbol, until: number, signal?: AbortSignal,
    expectedFunding = 0, nextFunding = 0): Promise<RecoveryHistory> {
    const initial = project(data);
    expectedFunding ||= initial.checks[symbol]?.nextFunding ?? 0;
    const start = Math.max(initial.positions[symbol]?.openedAt ?? until, initial.checks[symbol]?.at ?? 0);
    const funding: Funding[] = [];
    const minutes: unknown[][] = [];
    if (!initial.positions[symbol] || (until - start < 2000 && !(expectedFunding > start && expectedFunding <= until))) { return { start, funding, minutes }; }
    let cursor = start;
    do {
        const page = await publicGet('futures', 'fundingRate', { symbol, startTime: String(cursor), endTime: String(until), limit: '1000' }, signal);
        if (!Array.isArray(page)) { throw new Error('trade_recovery'); }
        funding.push(...page);
        if (page.length < 1000) { break; }
        cursor = Number(page.at(-1).fundingTime) + 1;
    } while (cursor < until);
    const published = new Set(funding.map(f => fundingPeriod(Number(f.fundingTime))));
    const requireFunding = (at: number) => {
        if (at > start && at <= until && !published.has(fundingPeriod(at))) { throw new Error('trade_funding_pending'); }
    };
    requireFunding(expectedFunding);
    // Check every crossed slot, not just the endpoints. A recently shortened
    // schedule does not retroactively create extra charges in older periods.
    if (nextFunding > until && until - start >= hour && nextFunding > expectedFunding) {
        const info = await publicGet('futures', 'fundingInfo', {}, signal) as { symbol: string; fundingIntervalHours: number; updateTime?: number }[];
        if (!Array.isArray(info)) { throw new Error('trade_protocol'); }
        // Binance lists interval adjustments here; unlisted symbols use eight hours.
        const adjusted = info.find(row => row.symbol === symbol);
        const interval = adjusted?.fundingIntervalHours ?? 8;
        if (!Number.isSafeInteger(interval) || interval <= 0) { throw new Error('trade_protocol'); }
        const since = Math.max(start, adjusted?.updateTime ?? start);
        for (let at = nextFunding - interval * hour; at >= since && at > start; at -= interval * hour) { requireFunding(at); }
        // The eight-hour UTC funding boundaries are shared by the standard
        // and shorter schedules of these perpetuals. Historical rates between
        // known boundaries are always taken from the actual published rows.
        for (let at = Math.floor((since - 1) / (8 * hour)) * 8 * hour; at > start; at -= 8 * hour) { requireFunding(at); }
    }
    let missing = false;
    cursor = Math.ceil(start / minute) * minute;
    while (cursor + minute <= until) {
        const page = await publicGet('futures', 'markPriceKlines', { symbol, interval: '1m', startTime: String(cursor), endTime: String(until), limit: '1500' }, signal);
        if (!Array.isArray(page)) { throw new Error('trade_protocol'); }
        const from = cursor;
        for (const row of page) {
            const at = Number(row[0]);
            if (at < cursor) { continue; }
            if (at > until) { break; }
            if (at !== cursor) { missing = true; }
            if (Number(row[6]) < until) { minutes.push(row); }
            cursor = at + minute;
        }
        if (cursor <= from) { missing = true; break; }
    }
    return { start, funding, minutes, missing };
}

export function markLiquidation(symbol: Symbol, position: Position, mark: RiskMark): Extract<Event, { kind: 'liquidate' }> | undefined {
    if (!atRisk(position, amount(mark.price))) { return; }
    const execution = position.side === 'buy' ? mark.bid : mark.ask;
    return { kind: 'liquidate', symbol, id: `risk:${symbol}:${mark.at}`, at: mark.at, price: execution ?? mark.price, offline: execution === undefined };
}

// For a past fee, exclude money that became available afterwards. The largest
// suffix gain also excludes withdrawn-and-redeposited funds. Scan the journal
// once; funding instants are visited in chronological order.
function fundingProjection(data: TradingData, first: number) {
    let previous = 0n;
    const changes: { at: number; delta: bigint; excluded: bigint }[] = [];
    const state = project(data, (event, current) => {
        if (event.kind === 'check') { return; }
        const free = available(current).futures;
        if (event.at >= first && free !== previous) { changes.push({ at: event.at, delta: free - previous, excluded: 0n }); }
        previous = free;
    });
    changes.sort((a, b) => a.at - b.at);
    let suffix = 0n, peak = 0n, index = 0;
    for (let i = changes.length - 1; i >= 0; i--) {
        suffix += changes[i].delta; peak = max(peak, suffix); changes[i].excluded = peak;
    }
    return { state, excluded(at: number) {
        while (index < changes.length && changes[index].at < at) { index++; }
        return changes[index]?.excluded ?? 0n;
    } };
}

export function applyRecoveryHistory(data: TradingData, symbol: Symbol, target: RiskMark,
    history: RecoveryHistory, observed: readonly RiskMark[] = [], gap = false): Event[] {
    const until = target.at;
    const { funding, minutes } = history, events: Event[] = [];
    const funds = funding.length ? fundingProjection(data, history.start) : undefined;
    const state = funds?.state ?? project(data), position = state.positions[symbol];
    if (!position || (state.checks[symbol]?.at ?? 0) >= until) { return events; }
    const start = Math.max(history.start, state.checks[symbol]?.at ?? 0, position.openedAt);
    let checked = start;
    const candidates = [...funding.map(f => ({ at: Number(f.fundingTime), funding: f, candle: null as unknown[] | null, mark: null as RiskMark | null })),
        ...minutes.filter(row => Number(row[6]) < until).map(c => ({ at: Number(c[6]), funding: null, candle: c, mark: null as RiskMark | null })),
        ...observed.filter(m => m.at < until).map(m => ({ at: m.at, funding: null, candle: null, mark: m })),
        { at: until, funding: null, candle: null, mark: target }].sort((a, b) => a.at - b.at);
    for (const item of candidates) {
        if (item.at <= start) { continue; }
        let liquidation: Extract<Event, { kind: 'liquidate' }> | undefined;
        if (item.funding) {
            const f = item.funding;
            const id = `funding:${symbol}:${fundingPeriod(item.at)}`, price = units(f.markPrice).toString();
            if (!state.ids.has(id)) {
                const event = settleFunding(state, { kind: 'funding', symbol, id, at: item.at,
                    rate: units(f.fundingRate).toString(), price }, funds!.excluded(item.at));
                applyFunding(state, event); state.ids.add(id); events.push(event);
            }
            liquidation = markLiquidation(symbol, position, { at: item.at, price, next: 0 });
            checked = item.at;
        } else if (item.mark !== null) {
            liquidation = markLiquidation(symbol, position, item.mark);
        } else if (item.candle) {
            const c = item.candle, from = Number(c[0]);
            if (from < checked || from < position.openedAt) { continue; }
            const extreme = units(String(c[position.side === 'buy' ? 3 : 2]));
            if (atRisk(position, extreme)) {
                const opening = units(String(c[1]));
                const reference = atRisk(position, opening) ? opening : liquidationPrice(position);
                liquidation = { kind: 'liquidate', symbol, id: `offline-risk:${symbol}:${from}`, at: item.at, price: reference.toString(), offline: true };
            }
            checked = item.at;
        }
        if (liquidation) { events.push(liquidation); break; }
    }
    events.push({ kind: 'check', symbol, id: `check:${symbol}:${until}`, at: until, price: target.price, nextFunding: target.next, ...(gap ? { gap } : {}) });
    return events;
}

export async function recoveryEvents(data: TradingData, symbol: Symbol, until: number, currentMark: string, signal?: AbortSignal, expectedFunding = 0): Promise<Event[]> {
    const history = await loadRecoveryHistory(data, symbol, until, signal, expectedFunding);
    if (history.missing) { throw new Error('trade_history_missing'); }
    return applyRecoveryHistory(data, symbol, { at: until, price: currentMark, next: 0 }, history);
}
