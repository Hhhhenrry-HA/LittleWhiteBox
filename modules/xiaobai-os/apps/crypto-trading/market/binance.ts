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
export interface Chart { market: Market; symbol: Symbol; interval: string; candles: Candle[] }
export interface MarketCallbacks {
    book(book: Book): void; trade(trade: Trade): void; mark(symbol: Symbol, price: string, at: number, next: number): void;
    changed(): void; disconnected(market: Market): void; error(error: unknown): void;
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
    const lastMessages = new Map<WebSocket, number>();
    let active = false, generation = 0, abort = new AbortController(), watchdog: ReturnType<typeof setInterval> | null = null;
    let chart: Chart | null = null, chartGeneration = 0;
    function disconnect(market: Market, key: SocketKey, ws: WebSocket) {
        if (sockets[key] !== ws) { return; }
        delete sockets[key]; lastMessages.delete(ws); ws.close();
        if (key === 'futures') { for (const symbol of SYMBOLS) { quotes.futures[symbol].markAt = 0; } }
        if (key !== 'chart') { books[market] = {}; callbacks.disconnected(market); }
        if (active) { reconnects[key] = setTimeout(() => {
            if (key === 'chart') { if (chart) { void history(chart.market, chart.symbol, chart.interval).catch(callbacks.error); } }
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
        ws.onopen = () => { if (sockets[key] === ws) { lastMessages.set(ws, Date.now()); } };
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
                    quote.price = money(d.p); quote.at = time(d.T);
                    callbacks.trade({ symbol, market, at: time(d.T), id: String(d.a), price: money(d.p), quantity: money(d.q), seller: d.m === true });
                } else if (d.e === '24hrTicker') {
                    Object.assign(quote, { price: money(d.c), change: String(d.P), volume: money(d.q), at: time(d.E) });
                } else if (d.e === 'markPriceUpdate') {
                    Object.assign(quote, { mark: money(d.p), markAt: time(d.E), funding: money(d.r), fundingAt: time(d.T) });
                    callbacks.mark(symbol, quote.mark, quote.markAt, quote.fundingAt);
                }
                lastMessages.set(ws, Date.now()); callbacks.changed();
            } catch (error) { callbacks.error(error); disconnect(market, key, ws); }
        };
        ws.onclose = () => disconnect(market, key, ws);
        ws.onerror = () => { callbacks.error(new Error('trade_network')); disconnect(market, key, ws); };
    }
    function stopChart() {
        chartGeneration++; clearTimeout(reconnects.chart);
        const ws = sockets.chart; delete sockets.chart; ws?.close(); chart = null;
    }
    async function history(market: Market, symbol: Symbol, interval: string): Promise<void> {
        stopChart();
        const g = chartGeneration, current = generation;
        const next: Chart = { market, symbol, interval, candles: [] }; chart = next;
        const ws = new WebSocket(WS[market] + symbol.toLowerCase() + '@kline_' + interval); sockets.chart = ws;
        ws.onmessage = message => {
            if (sockets.chart !== ws) { return; }
            try {
                const k = JSON.parse(String(message.data)).data.k;
                const item: Candle = { time: time(k.t), open: Number(k.o), high: Number(k.h), low: Number(k.l), close: Number(k.c), volume: Number(k.v) };
                if (next.candles.at(-1)?.time === item.time) { next.candles[next.candles.length - 1] = item; }
                else if (!next.candles.length || item.time > next.candles.at(-1)!.time) { next.candles.push(item); }
                if (next.candles.length > 240) { next.candles.shift(); }
                callbacks.changed();
            } catch (error) { callbacks.error(error); disconnect(market, 'chart', ws); }
        };
        ws.onclose = () => disconnect(market, 'chart', ws);
        ws.onerror = () => { callbacks.error(new Error('trade_network')); disconnect(market, 'chart', ws); };
        callbacks.changed();
        const rows = decodeCandles(await publicGet(market, 'klines', { symbol, interval, limit: '120' }, abort.signal));
        if (current !== generation || g !== chartGeneration) { return; }
        // Live candles win over the REST snapshot if a tick arrived during its request.
        const merged = new Map(rows.map(c => [c.time, c]));
        for (const candle of next.candles) { merged.set(candle.time, candle); }
        next.candles = [...merged.values()].sort((a, b) => a.time - b.time).slice(-240);
        callbacks.changed();
    }
    function stop() {
        active = false; generation++; abort.abort(); stopChart();
        if (watchdog) { clearInterval(watchdog); watchdog = null; }
        for (const key of ['spot', 'futures', 'futuresDepth'] as const) {
            clearTimeout(reconnects[key]); const ws = sockets[key]; delete sockets[key]; ws?.close();
        }
        lastMessages.clear(); books.spot = {}; books.futures = {};
        for (const symbol of SYMBOLS) { quotes.futures[symbol].markAt = 0; }
    }
    function start() {
        if (active) { return; } active = true; generation++; abort = new AbortController();
        for (const market of ['spot', 'futures'] as const) {
            metadataRetry[market] = { loading: false, at: 0 };
            connect(market); void metadata(market).catch(callbacks.error);
        }
        connect('futures', true);
        watchdog = setInterval(() => {
            for (const key of ['spot', 'futures', 'futuresDepth'] as const) {
                const ws = sockets[key];
                const last = ws && lastMessages.get(ws);
                if (ws && last !== undefined && Date.now() - last > RULES.quoteLifetime) { disconnect(key === 'spot' ? 'spot' : 'futures', key, ws); }
            }
            for (const market of ['spot', 'futures'] as const) {
                if (SYMBOLS.some(symbol => !specifications[market][symbol])) { void metadata(market).catch(callbacks.error); }
            }
        }, 1000);
    }
    return { quotes, books, specifications, get chart() { return chart; }, start, stop, stopChart, isActive: () => active,
        retry() { stop(); callbacks.disconnected('spot'); callbacks.disconnected('futures'); start(); }, history };
}
export type TradingMarket = ReturnType<typeof createMarket>;
