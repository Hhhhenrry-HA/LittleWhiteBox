import type { ErrorObject } from 'ajv';
import type { ParameterIssue, Path, Pattern, Schema } from '../types.js';

export const pointerPath = (pointer: string): Path => pointer.split('/').slice(1).map(key => key.replaceAll('~1', '/').replaceAll('~0', '~'));
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

function resolve(schema: Schema, value: unknown): Record<string, unknown> | undefined {
    if (!object(value)) {return;}
    const seen = new Set<string>();
    let result = value;
    while (typeof result.$ref === 'string' && result.$ref.startsWith('#/')) {
        if (seen.has(result.$ref)) {return result;}
        seen.add(result.$ref);
        let target: unknown = schema;
        for (const key of pointerPath(result.$ref.slice(1))) {target = object(target) ? target[key] : undefined;}
        if (!object(target)) {return result;}
        const { $ref: _reference, ...siblings } = result;
        result = { ...target, ...siblings };
    }
    return result;
}

/** Resolve field metadata, not validation: ambiguous schemas keep their literal path label. */
export function schemaField(schema: Schema, path: Path): Record<string, unknown> | undefined {
    let current = resolve(schema, schema);
    for (const key of path) {
        if (!current) {return;}
        const child = object(current.properties) && Object.hasOwn(current.properties, key) ? current.properties[key]
            : current.type === 'array' ? (Array.isArray(current.items) ? current.items[Number(key)] : current.items)
                : current.additionalProperties;
        current = resolve(schema, child);
    }
    return current;
}

export function fieldName(schema: Schema, path: Path): string {
    const title = schemaField(schema, path)?.title;
    return typeof title === 'string' && title ? title : path.join(' → ');
}

export function parameterIssues(schema: Schema, errors: ErrorObject[]): ParameterIssue[] {
    return errors.map(error => {
        const path = pointerPath(error.instancePath);
        if (error.keyword === 'required') {path.push(String(error.params.missingProperty));}
        if (error.keyword === 'additionalProperties') {path.push(String(error.params.additionalProperty));}
        return { keyword: error.keyword, path, name: fieldName(schema, path), params: structuredClone(error.params) };
    });
}

type FieldEvidence = { kind: 'unknown' } | { kind: 'allowed'; type?: string } | { kind: 'excluded'; candidates: string[] };
const unknown: FieldEvidence = { kind: 'unknown' };

/** Only a closed, understood shape can exclude a reference. Never invent a sample dictionary key. */
export function fieldEvidence(schema: Schema, path: Pattern): FieldEvidence {
    const seen = new Map<unknown, Map<number, FieldEvidence>>();
    function visit(value: unknown, depth: number): FieldEvidence {
        const cached = seen.get(value)?.get(depth);
        if (cached) {return cached;}
        const result = inspect(value, depth);
        if (!seen.has(value)) {seen.set(value, new Map());}
        seen.get(value)!.set(depth, result);
        return result;
    }
    function inspect(value: unknown, depth: number): FieldEvidence {
        const node = resolve(schema, value);
        if (!node || ['$ref', 'anyOf', 'oneOf', 'allOf', 'if', 'not'].some(key => Object.hasOwn(node, key))) {return unknown;}
        if (depth === path.length) {
            return { kind: 'allowed', type: typeof node.type === 'string' ? node.type : undefined };
        }
        const part = path[depth];
        if (node.type === 'array') {
            if (part === 'length' && depth === path.length - 1) {return { kind: 'allowed', type: 'integer' };}
            if (typeof part === 'string' && !/^(0|[1-9]\d*)$/.test(part)) {return unknown;}
            return Array.isArray(node.items) ? unknown : visit(node.items, depth + 1);
        }
        if (node.type !== 'object') {return unknown;}
        const fields = object(node.properties) ? node.properties : {};
        if (typeof part === 'string') {
            if (Object.hasOwn(fields, part)) {return visit(fields[part], depth + 1);}
            if (node.patternProperties) {return unknown;}
            return node.additionalProperties === false ? { kind: 'excluded', candidates: Object.keys(fields) }
                : visit(node.additionalProperties, depth + 1);
        }
        if (node.patternProperties) {return unknown;}
        const choices = Object.values(fields);
        if (node.additionalProperties !== false) {choices.push(node.additionalProperties);}
        if (!choices.length) {return unknown;}
        const options = choices.map(choice => visit(choice, depth + 1));
        if (options.every(option => option.kind === 'excluded')) {
            return { kind: 'excluded', candidates: [...new Set(options.flatMap(option => option.candidates))] };
        }
        return options.every(option => option.kind === 'allowed' && options[0].kind === 'allowed' && option.type === options[0].type)
            ? options[0] : unknown;
    }
    return visit(schema, 0);
}
