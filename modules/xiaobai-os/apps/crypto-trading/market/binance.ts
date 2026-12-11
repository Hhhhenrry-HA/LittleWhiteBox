import { units, max, min } from '../../../domains/crypto-trading/money.js';
import { isSymbol, SYMBOLS, symbolMap } from '../../../domains/crypto-trading/instruments.js';
import { RULES } from '../../../domains/crypto-trading/rules.js';
import type { Book, Candle, Market, Specification, Symbol, Trade } from '../../../domains/crypto-trading/types.js';

// Public browser endpoints; no account credentials.
const REST = { spot: 'https://data-api.binance.vision/api/v3', futures: 'https://www.binance.com/fapi/v1' };
const WS = { spot: 'wss://data-stream.binance.vision/stream?streams=', futures: 'wss://fstream.binance.com/market/stream?streams=' };
export interface Quote {
    price: string; change: string; volume: string; at: number; mark: string; markAt: number; funding: string; fundingAt: number;
}
export interface Chart { market: Market; symbol: Symbol; interval: string; candles: Candle[]; revision: number; historyDelayed: boolean }
export interface MarketCallbacks {
    book(book: Book): void; trade(trade: Trade): void; mark(symbol: Symbol, price: string, at: number, next: number): void;
    changed(): void; disconnected(market: Market, depthLost: boolean): void; error(error: unknown): void;
}
const initialQuote = (): Quote => ({ price: '0', change: '0', volume: '0', at: 0, mark: '0', markAt: 0, funding: '0', fundingAt: 0 });
const integer = (value: unknown) => {
    const n = Number(value); if (!Number.isSafeInteger(n) || n < 0) { throw new Error('trade_protocol'); } return n;
};
const time = (value: unknown) => { const n = integer(value); return n > 100_000_000_000_000 ? Math.floor(n / 1000) : n; };
const money = (value: unknown) => units(String(value)).toString();
export function decodeLevels(value: unknown): [string, string][] {
    if (!Array.isArray(value)) { throw new Error('trade_protocol'); }
    return value.map(level => {
        if (!Array.isArray(level) || level.length < 2) { throw new Error('trade_protocol'); }
        const p = money(level[0]), q = money(level[1]);
        if (BigInt(p) <= 0n || BigInt(q) < 0n) { throw new Error('trade_protocol'); }
        return [p, q];
    });
}
export async function publicGet(market: Market, endpoint: string, params: Record<string, string> = {}, signal?: AbortSignal): Promise<unknown> {
    const query = new URLSearchParams(params);
    const response = await fetch(`${REST[market]}/${endpoint}?${query}`, { credentials: 'omit', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000) });
    if (!response.ok) { throw new Error('trade_network'); }
    return response.json();
}
export function decodeSpecification(raw: unknown, symbol: Symbol): Specification {
    const info = raw as { symbols: { symbol: string; filters: { filterType: string; tickSize?: string; minPrice?: string; maxPrice?: string; stepSize?: string; minQty?: string; maxQty?: string; minNotional?: string; notional?: string }[] }[] };
    const filters = info.symbols?.find(s => s.symbol === symbol)?.filters;
    const price = filters?.find(f => f.filterType === 'PRICE_FILTER');
    const lot = filters?.find(f => f.filterType === 'LOT_SIZE');
    const market = filters?.find(f => f.filterType === 'MARKET_LOT_SIZE');
    const notional = filters?.find(f => f.filterType === 'NOTIONAL' || f.filterType === 'MIN_NOTIONAL');
    if (!price?.tickSize || !price.minPrice || !price.maxPrice || !lot?.stepSize || !lot.minQty || !lot.maxQty || !(notional?.minNotional ?? notional?.notional)) { throw new Error('trade_protocol'); }
    const step = units(lot.stepSize), extra = units(market?.stepSize ?? '0');
    const gcd = (a: bigint, b: bigint): bigint => b ? gcd(b, a % b) : a;
    if (step <= 0n) { throw new Error('trade_protocol'); }
    return { tick: money(price.tickSize), step: step.toString(), marketStep: (extra > 0n ? step / gcd(step, extra) * extra : step).toString(),
        minPrice: money(price.minPrice), maxPrice: money(price.maxPrice), maxQty: money(lot.maxQty),
        marketMaxQty: min(units(lot.maxQty), units(market?.maxQty ?? lot.maxQty)).toString(),
        minQty: money(lot.minQty), marketMinQty: max(units(lot.minQty), units(market?.minQty ?? '0')).toString(),
        minNotional: money(notional?.minNotional ?? notional?.notional) };
}
export function decodeCandles(raw: unknown): Candle[] {
    if (!Array.isArray(raw)) { throw new Error('trade_protocol'); }
    return raw.map(row => ({ time: time(row[0]), open: Number(row[1]), high: Number(row[2]), low: Number(row[3]), close: Number(row[4]), volume: Number(row[5]) }));
}
export function createMarket(callbacks: MarketCallbacks) {
    const quotes = { spot: symbolMap(initialQuote), futures: symbolMap(initialQuote) };
    const books: Record<Market, Partial<Record<Symbol, Book>>> = { spot: {}, futures: {} };
    const specifications: Record<Market, Partial<Record<Symbol, Specification>>> = { spot: {}, futures: {} };
    const metadataRetry: Record<Market, { loading: boolean; at: number }> = { spot: { loading: false, at: 0 }, futures: { loading: false, at: 0 } };
    type SocketKey = Market | 'futuresDepth' | 'chart';
    const sockets: Partial<Record<SocketKey, WebSocket>> = {}, reconnects: Partial<Record<SocketKey, ReturnType<typeof setTimeout>>> = {};
    const deadlines = new Map<WebSocket, number>();
    let active = false, generation = 0, abort = new AbortController(), watchdog: ReturnType<typeof setInterval> | null = null;
    let chart: Chart | null = null, reconnectChart: (() => void) | undefined, stopSnapshot: (() => void) | undefined;
    let chartRevision = 0;
    let tickerRetries = symbolMap(() => 0);
    // Display quotes only. A REST snapshot must never drive fills or risk settlement.
    async function readFuturesTicker(symbol: Symbol) {
        const retries = tickerRetries, now = Date.now(), quote = quotes.futures[symbol];
        if (now < retries[symbol] || (quote.at && now - quote.at < RULES.quoteLifetime)) { return; }
        retries[symbol] = Infinity;
        try {
            const row = await publicGet('futures', 'ticker/24hr', { symbol }, abort.signal) as Record<string, unknown>;
            if (retries !== tickerRetries) { return; }
            if (row.symbol !== symbol) { throw new Error('trade_protocol'); }
            const at = time(row.closeTime);
            if (at > quote.at) {
                Object.assign(quote, { price: money(row.lastPrice), change: String(row.priceChangePercent), volume: money(row.quoteVolume), at });
                callbacks.changed();
            }
        } catch (error) { if (retries === tickerRetries) { callbacks.error(error); } }
        finally { retries[symbol] = Date.now() + RULES.quoteLifetime; }
    }
    function disconnect(market: Market, key: SocketKey, ws: WebSocket) {
        if (sockets[key] !== ws) { return; }
        delete sockets[key]; deadlines.delete(ws); ws.close();
        if (key === 'futures') { for (const symbol of SYMBOLS) { quotes.futures[symbol].markAt = 0; } }
        if (key !== 'chart') {
            if (key !== 'futures') { books[market] = {}; }
            callbacks.disconnected(market, key !== 'futures');
        }
        if (active) { reconnects[key] = setTimeout(() => {
            if (key === 'chart') { reconnectChart?.(); }
            else { connect(market, key === 'futuresDepth'); }
        }, 3500); }
    }
    async function metadata(market: Market) {
        const retry = metadataRetry[market];
        if (retry.loading || retry.at > Date.now()) { return; }
        retry.loading = true;
        const current = generation;
        try {
            const info = await publicGet(market, 'exchangeInfo', market === 'spot' ? { symbols: JSON.stringify(SYMBOLS) } : {}, abort.signal);
            if (current !== generation) { return; }
            specifications[market] = symbolMap(symbol => decodeSpecification(info, symbol));
            callbacks.changed();
        } catch (error) {
            if (current === generation) { retry.at = Date.now() + RULES.quoteLifetime; callbacks.error(error); }
        } finally { retry.loading = false; }
    }
    function connect(market: Market, depthOnly = false) {
        if (!active) { return; }
        const key: SocketKey = depthOnly ? 'futuresDepth' : market;
        const streams = SYMBOLS.flatMap(symbol => {
            const prefix = symbol.toLowerCase();
            return depthOnly ? [prefix + '@depth20@100ms'] : [prefix + '@aggTrade', prefix + '@ticker',
                prefix + (market === 'futures' ? '@markPrice@1s' : '@depth20@100ms')];
        });
        const endpoint = depthOnly ? 'wss://fstream.binance.com/public/stream?streams=' : WS[market];
        const ws = new WebSocket(endpoint + streams.join('/')); sockets[key] = ws;
        deadlines.set(ws, Date.now() + 12000);
        ws.onopen = () => { if (sockets[key] === ws) { deadlines.set(ws, Date.now() + RULES.quoteLifetime); } };
        ws.onmessage = message => {
            if (sockets[key] !== ws) { return; }
            try {
                const envelope = JSON.parse(String(message.data));
                const d = envelope.data, stream = String(envelope.stream ?? '');
                const symbol = stream.split('@')[0].toUpperCase();
                if (!d || !isSymbol(symbol)) { throw new Error('trade_protocol'); }
                const quote = quotes[market][symbol];
                if (stream.includes('@depth')) {
                    const book: Book = { symbol, market, bids: decodeLevels(d.bids ?? d.b), asks: decodeLevels(d.asks ?? d.a),
                        at: Date.now(), eventAt: d.T === undefined ? undefined : time(d.T), sequence: String(d.lastUpdateId ?? d.u) };
                    if (books[market][symbol] && BigInt(book.sequence) < BigInt(books[market][symbol]!.sequence)) { return; }
                    books[market][symbol] = book; callbacks.book(book);
                } else if (d.e === 'aggTrade') {
                    if (time(d.T) >= quote.at) { quote.price = money(d.p); quote.at = time(d.T); }
                    callbacks.trade({ symbol, market, at: time(d.T), id: String(d.a), price: money(d.p), quantity: money(d.q), seller: d.m === true });
                } else if (d.e === '24hrTicker') {
                    Object.assign(quote, { change: String(d.P), volume: money(d.q) });
                    if (time(d.E) >= quote.at) { quote.price = money(d.c); quote.at = time(d.E); }
                } else if (d.e === 'markPriceUpdate') {
                    Object.assign(quote, { mark: money(d.p), markAt: time(d.E), funding: money(d.r), fundingAt: time(d.T) });
                    callbacks.mark(symbol, quote.mark, quote.markAt, quote.fundingAt);
                }
                deadlines.set(ws, Date.now() + RULES.quoteLifetime); callbacks.changed();
            } catch (error) { callbacks.error(error); disconnect(market, key, ws); }
        };
        ws.onclose = () => disconnect(market, key, ws);
        ws.onerror = () => { callbacks.error(new Error('trade_network')); disconnect(market, key, ws); };
    }
    function stopChart() {
        reconnectChart = undefined; stopSnapshot?.(); stopSnapshot = undefined; clearTimeout(reconnects.chart);
        const ws = sockets.chart; delete sockets.chart; if (ws) { deadlines.delete(ws); ws.close(); } chart = null;
    }
    async function history(market: Market, symbol: Symbol, interval: string): Promise<void> {
        const previous = chart?.market === market && chart.symbol === symbol && chart.interval === interval ? chart.candles : [];
        stopChart();
        const next: Chart = { market, symbol, interval, candles: previous.slice(), revision: ++chartRevision, historyDelayed: false }; chart = next;
        const controller = new AbortController();
        let loading: Promise<void> | undefined, retry: ReturnType<typeof setTimeout> | undefined;
        let liveDuringSnapshot: Map<number, Candle> | undefined;
        stopSnapshot = () => { clearTimeout(retry); controller.abort(); };
        function snapshot(): Promise<void> {
            if (loading) { return loading; }
            clearTimeout(retry);
            const live = new Map<number, Candle>(); liveDuringSnapshot = live;
            loading = publicGet(market, 'klines', { symbol, interval, limit: '120' }, controller.signal).then(raw => {
                if (chart !== next) { return; }
                const merged = new Map(next.candles.map(c => [c.time, c]));
                for (const candle of decodeCandles(raw)) { merged.set(candle.time, candle); }
                for (const candle of live.values()) { merged.set(candle.time, candle); }
                next.candles = [...merged.values()].sort((a, b) => a.time - b.time).slice(-240);
                next.historyDelayed = false; next.revision = ++chartRevision; callbacks.changed();
            }).catch(error => {
                if (chart !== next) { return; }
                next.historyDelayed = true; callbacks.error(error); callbacks.changed();
                retry = setTimeout(() => { void snapshot().catch(callbacks.error); }, 5000);
            }).finally(() => { loading = undefined; liveDuringSnapshot = undefined; });
            return loading;
        }
        function connectChart() {
            const ws = new WebSocket(WS[market] + symbol.toLowerCase() + '@kline_' + interval); sockets.chart = ws;
            deadlines.set(ws, Date.now() + 15000);
            ws.onmessage = message => {
                if (sockets.chart !== ws) { return; }
                try {
                    const k = JSON.parse(String(message.data)).data.k;
                    const item: Candle = { time: time(k.t), open: Number(k.o), high: Number(k.h), low: Number(k.l), close: Number(k.c), volume: Number(k.v) };
                    liveDuringSnapshot?.set(item.time, item); deadlines.set(ws, Date.now() + 15000);
                    if (next.candles.at(-1)?.time === item.time) { next.candles[next.candles.length - 1] = item; }
                    else if (!next.candles.length || item.time > next.candles.at(-1)!.time) { next.candles.push(item); }
                    if (next.candles.length > 240) { next.candles.shift(); }
                    next.revision = ++chartRevision; callbacks.changed();
                } catch (error) { callbacks.error(error); disconnect(market, 'chart', ws); }
            };
            ws.onclose = () => disconnect(market, 'chart', ws);
            ws.onerror = () => { callbacks.error(new Error('trade_network')); disconnect(market, 'chart', ws); };
        }
        reconnectChart = () => { connectChart(); void snapshot().catch(callbacks.error); };
        connectChart(); callbacks.changed(); await snapshot();
    }
    function stop() {
        active = false; generation++; tickerRetries = symbolMap(() => 0); abort.abort(); stopChart();
        if (watchdog) { clearInterval(watchdog); watchdog = null; }
        for (const key of ['spot', 'futures', 'futuresDepth'] as const) {
            clearTimeout(reconnects[key]); const ws = sockets[key]; delete sockets[key]; ws?.close();
        }
        deadlines.clear(); books.spot = {}; books.futures = {};
        for (const symbol of SYMBOLS) { quotes.futures[symbol].markAt = 0; }
    }
    function start() {
        if (active) { return; } active = true; generation++; abort = new AbortController();
        for (const market of ['spot', 'futures'] as const) {
            metadataRetry[market] = { loading: false, at: 0 };
            connect(market); void metadata(market).catch(callbacks.error);
        }
        connect('futures', true);
        for (const symbol of SYMBOLS) { void readFuturesTicker(symbol).catch(callbacks.error); }
        watchdog = setInterval(() => {
            for (const key of ['spot', 'futures', 'futuresDepth'] as const) {
                const ws = sockets[key];
                const deadline = ws && deadlines.get(ws);
                if (ws && deadline !== undefined && Date.now() > deadline) { disconnect(key === 'spot' ? 'spot' : 'futures', key, ws); }
            }
            for (const market of ['spot', 'futures'] as const) {
                if (SYMBOLS.some(symbol => !specifications[market][symbol])) { void metadata(market).catch(callbacks.error); }
            }
            for (const symbol of SYMBOLS) { void readFuturesTicker(symbol).catch(callbacks.error); }
            const ws = sockets.chart;
            if (chart && ws && Date.now() > (deadlines.get(ws) ?? Infinity)) { disconnect(chart.market, 'chart', ws); }
        }, 1000);
    }
    return { quotes, books, specifications, get chart() { return chart; }, start, stop, stopChart, isActive: () => active,
        retry() { stop(); callbacks.disconnected('spot', true); callbacks.disconnected('futures', true); start(); }, history };
}
export type TradingMarket = ReturnType<typeof createMarket>;
