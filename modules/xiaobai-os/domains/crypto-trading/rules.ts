import { units } from './money.js';
import type { Symbol } from './types.js';

// Frozen settlement policy. Public Binance brackets and exchangeInfo checked 2026-12-11.
// https://www.binance.com/bapi/futures/v1/friendly/future/common/brackets
// https://www.binance.com/fapi/v1/exchangeInfo
const tiers = (rows: readonly (readonly [string, string, string])[]) => Object.freeze(rows.map(([cap, rate, deduction]) =>
    Object.freeze({ cap: units(cap), rate: units(rate), deduction: units(deduction) })));
export const CONTRACTS = Object.freeze({
    BTCUSDT: { maxLeverage: 150, liquidationFee: units('0.0125'), tiers: tiers([
        ['300000', '0.004', '0'],
        ['800000', '0.005', '300'],
        ['3000000', '0.0065', '1500'],
        ['12000000', '0.01', '12000'],
        ['70000000', '0.02', '132000'],
        ['100000000', '0.025', '482000'],
        ['230000000', '0.05', '2982000'],
        ['480000000', '0.1', '14482000'],
        ['600000000', '0.125', '26482000'],
        ['800000000', '0.15', '41482000'],
        ['1200000000', '0.25', '121482000'],
        ['1800000000', '0.5', '421482000'],
    ]) },
    ETHUSDT: { maxLeverage: 150, liquidationFee: units('0.0125'), tiers: tiers([
        ['300000', '0.004', '0'],
        ['800000', '0.005', '300'],
        ['3000000', '0.0065', '1500'],
        ['12000000', '0.01', '12000'],
        ['50000000', '0.02', '132000'],
        ['65000000', '0.025', '382000'],
        ['150000000', '0.05', '2007000'],
        ['320000000', '0.1', '9507000'],
        ['400000000', '0.125', '17507000'],
        ['530000000', '0.15', '27507000'],
        ['800000000', '0.25', '80507000'],
        ['1200000000', '0.5', '280507000'],
    ]) },
    SOLUSDT: { maxLeverage: 100, liquidationFee: units('0.015'), tiers: tiers([
        ['50000', '0.005', '0'],
        ['400000', '0.0065', '75'],
        ['1000000', '0.01', '1475'],
        ['4000000', '0.02', '11475'],
        ['8000000', '0.025', '31475'],
        ['40000000', '0.05', '231475'],
        ['80000000', '0.1', '2231475'],
        ['100000000', '0.125', '4231475'],
        ['200000000', '0.25', '16731475'],
        ['400000000', '0.5', '66731475'],
    ]) },
    LTCUSDT: { maxLeverage: 75, liquidationFee: units('0.0125'), tiers: tiers([
        ['10000', '0.005', '0'],
        ['50000', '0.01', '50'],
        ['160000', '0.015', '300'],
        ['800000', '0.02', '1100'],
        ['1600000', '0.025', '5100'],
        ['8000000', '0.05', '45100'],
        ['16000000', '0.1', '445100'],
        ['20000000', '0.125', '845100'],
        ['40000000', '0.25', '3345100'],
        ['80000000', '0.5', '13345100'],
    ]) },
});
export const RULES = Object.freeze({
    spotFee: 100_000n, makerFee: 20_000n, takerFee: 50_000n, quoteLifetime: 5000,
});
export const contractLimit = (symbol: Symbol) => CONTRACTS[symbol].tiers[0].cap;
export const leverages = (symbol: Symbol) => [1, 2, 3, 5, 10, 20, 50, 75, 100, 150].filter(value => value <= CONTRACTS[symbol].maxLeverage);
