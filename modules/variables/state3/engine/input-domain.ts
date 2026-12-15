import type { Comparison, Diagnostic, Expression, Json, Path, Schema } from '../types.js';
import { schemaField } from '../definition/schema-fields.js';
import { rawField } from '../definition/action-input.js';
import type { InputRef } from './value-origins.js';

const reverse: Record<Comparison, Comparison> = { eq: 'eq', ne: 'ne', gt: 'lt', gte: 'lte', lt: 'gt', lte: 'gte' };
interface Limit { op: Comparison; value: Json; failure?: Diagnostic }

/** Direct scalar comparisons only. Never evaluate an alternative submission. */
function empty(ref: InputRef, limits: Limit[]) {
    const schema = ref.action && rawField(ref.action, ref.path);
    let candidates: unknown[] | undefined = Array.isArray(schema?.enum) ? schema.enum : undefined;
    let low = -Infinity, high = Infinity, openLow = false, openHigh = false;
    const excluded = new Set<unknown>();
    const lower = (n: number, open: boolean) => {
        if (n > low || n === low && open) {low = n; openLow = open;}
    };
    const upper = (n: number, open: boolean) => {
        if (n < high || n === high && open) {high = n; openHigh = open;}
    };
    for (const { op, value } of limits) {
        if (op === 'eq') {candidates = candidates ? candidates.filter(v => v === value) : [value];}
        if (op === 'ne') {excluded.add(value);}
        if (typeof value !== 'number') {continue;}
        if (op === 'gt' || op === 'gte') {lower(value, op === 'gt');}
        if (op === 'lt' || op === 'lte') {upper(value, op === 'lt');}
    }
    const numeric = low !== -Infinity || high !== Infinity || schema?.type === 'number' || schema?.type === 'integer';
    if (numeric) {
        if (typeof schema?.minimum === 'number') {lower(schema.minimum, false);}
        if (typeof schema?.exclusiveMinimum === 'number') {lower(schema.exclusiveMinimum, true);}
        if (typeof schema?.maximum === 'number') {upper(schema.maximum, false);}
        if (typeof schema?.exclusiveMaximum === 'number') {upper(schema.exclusiveMaximum, true);}
    }
    if (candidates) {
        return !candidates.some(v => !excluded.has(v) && (schema?.type !== 'integer' || Number.isInteger(v)) &&
            (!numeric || typeof v === 'number' &&
            (openLow ? v > low : v >= low) && (openHigh ? v < high : v <= high)));
    }
    if (schema?.type === 'integer') {
        low = openLow ? Math.floor(low) + 1 : Math.ceil(low);
        high = openHigh ? Math.ceil(high) - 1 : Math.floor(high);
        openLow = openHigh = false;
    }
    return low > high || low === high && (openLow || openHigh || excluded.has(low));
}

export class InputDomains {
    private groups = new Map<string, { ref: InputRef; limits: Limit[] }>();

    observe(test: Expression, ref?: InputRef, failure?: Diagnostic) {
        if (!ref || !test.op || !Object.hasOwn(reverse, test.op) || test.args?.length !== 2) {return;}
        const [first, second] = test.args;
        const value = first.get ? second.literal : second.get ? first.literal : undefined;
        if (value === undefined || typeof value === 'object' && value !== null) {return;}
        const op = test.op as Comparison;
        this.add(ref, { op: first.get ? op : reverse[op], value, failure });
    }

    // Only a direct field constraint is unconditional. Do not treat failures
    // inside alternative schemas as simultaneous requirements.
    observeField(schema: Schema, path: Path, ref: InputRef, failure: Diagnostic) {
        const field = schemaField(schema, path);
        if (!field) {return;}
        const bounds = { minimum: 'gte', maximum: 'lte', exclusiveMinimum: 'gt', exclusiveMaximum: 'lt' } as const;
        if (field.type === 'number' || field.type === 'integer') {
            for (const [keyword, op] of Object.entries(bounds)) {
                const value = field[keyword];
                if (typeof value === 'number') {this.add(ref, { op, value, failure });}
            }
        }
        const value = field.const;
        if (value === null || ['number', 'string', 'boolean'].includes(typeof value)) {
            this.add(ref, { op: 'eq', value: value as Json, failure });
        }
    }

    private add(ref: InputRef, limit: Limit) {
        const key = JSON.stringify([ref.operation, ref.path]);
        const group = this.groups.get(key) ?? { ref, limits: [] };
        group.limits.push(limit);
        this.groups.set(key, group);
    }

    resolve() {
        for (const { ref, limits } of this.groups.values()) {
            if (!limits.some(limit => limit.failure) || !empty(ref, limits)) {continue;}
            for (const { failure } of limits) {
                if (!failure) {continue;}
                failure.blame = 'definition';
                delete failure.inputs;
                delete failure.parameterInputs;
            }
        }
    }
}
