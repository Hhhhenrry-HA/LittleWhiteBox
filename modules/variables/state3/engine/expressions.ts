import type { Expression, Path, EvaluationContext, Json, Schema, Condition, ConditionValue, Comparison } from '../types.js';
import { functionRead } from '../definition/references.js';
import { fieldName } from '../definition/schema-fields.js';
import { assertJson, equal, getAt } from './data.js';
import { diagnostic, reject } from './diagnostics.js';
import { createFunctionRunner } from './functions.js';
import { readPath } from './bindings.js';

export async function evaluate(expression: Expression, context: EvaluationContext, expressionPath: Path = []): Promise<Json | undefined> {
    try {
        const value = await evaluateNode(expression, context, expressionPath);
        context.watch?.value(expressionPath, context.binding?.path, value, expression);
        if (context.evaluated && !context.evaluated.has(expression)) {context.evaluated.set(expression, { value });}
        return value;
    }
    catch (error) {
        const issue = diagnostic(error);
        issue.expressionPath ??= expressionPath;
        const cause = !issue.blame && context.trace ? context.trace.failure(issue) : {};
        reject(issue.code, { ...issue, ...cause });
    }
}

async function evaluateNode(expression: Expression, context: EvaluationContext, expressionPath: Path): Promise<Json | undefined> {
    context.signal?.throwIfAborted();
    if (Object.hasOwn(expression, 'literal')) {return structuredClone(expression.literal);}
    if (expression.during) {
        if (context.window?.id !== expression.during) {return false;}
        if (!expression.role) {return true;}
        const subject = expression.of === 'parent' ? context.binding?.parent : context.binding;
        return !!subject && equal(subject.path, context.window.roles.get(expression.role));
    }
    // A direct length operand observes structure on either snapshot.
    // Computed operands retain their own reads.
    const length = expression.op === 'length';
    const ref = length ? expression.args![0] : expression;
    const field = ref.get ?? ref.before;
    if (field) {
        const at = length ? [...expressionPath, 'args', '0'] : expressionPath;
        const path = await readPath(field, context, at, ref.before ? 'before' : 'current', length ? 'length' : undefined);
        const value = getAt(ref.before ? context.before : context.state, path);
        context.watch?.read(at, context.binding?.path, ref.before ? 'before' : 'get', path, value);
        if (length) {
            if (Array.isArray(value) || typeof value === 'string') {return value.length;}
            reject('expression-type', { operator: 'length', operand: 0, path, actual: value, expected: 'string-or-array',
                actualType: value === null ? 'null' : typeof value });
        }
        context.evaluated?.set(expression, { path, value });
        return value;
    }
    if (expression.param) {
        context.trace?.record({ path: expression.param, at: expressionPath, parameter: true });
        const value = getAt(context.params, expression.param);
        context.watch?.read(expressionPath, context.binding?.path, 'param', expression.param, value);
        return value;
    }
    if (expression.prepared) {
        if (context.prepared === undefined) {reject('prepared-missing', { path: expression.prepared });}
        const value = getAt(context.prepared, expression.prepared);
        context.watch?.read(expressionPath, context.binding?.path, 'prepared', expression.prepared, value);
        return value;
    }
    const args = expression.args || [];
    const child = (index: number) => evaluate(args[index], context, [...expressionPath, 'args', String(index)]);
    // Branches are lazy: inactive rules need not read absent optional state.
    if (expression.op === 'if') {
        const choice = await child(0) ? 1 : 2;
        context.watch?.branch(expressionPath, context.binding?.path, 0, choice === 1);
        context.trace?.branch(expression, args[choice]);
        return child(choice);
    }
    if (expression.op === 'and' || expression.op === 'or') {
        const stop = expression.op === 'or';
        for (let index = 0; index < args.length; index++) {
            const truth = Boolean(await child(index));
            context.watch?.branch(expressionPath, context.binding?.path, index, truth);
            if (truth === stop) {return stop;}
        }
        return !stop;
    }
    const values = [];
    for (let index = 0; index < args.length; index++) {values.push(await child(index));}
    if (expression.call) {
        const name = expression.call;
        assertJson(values);
        const runner = context.functions ?? createFunctionRunner();
        try {
            const reads: Path[] = [];
            for (const field of context.bundle.definition.functions[name].reads) {
                reads.push(await readPath(functionRead(field), context, expressionPath, 'function'));
            }
            return await runner.run({ id: name, source: context.bundle.functions[name], input: values, reads, state: context.state,
                beforeState: context.before, signal: context.signal });
        } finally { if (!context.functions) {runner.dispose();} }
    }
    const [a, b] = values;
    const operand = (value: unknown, index: number) => ({ operator: expression.op, operand: index,
        actualType: Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value,
        ...(value === undefined ? {} : { actual: typeof value === 'number' && !Number.isFinite(value) ? String(value) : value }) });
    const number = (value: unknown, index: number): number => {
        if (typeof value !== 'number' || !Number.isFinite(value)) {reject('expression-type', { ...operand(value, index), expected: 'finite-number' });}
        return value;
    };
    switch (expression.op) {
        case 'add': return values.reduce<number>((sum, value, index) => sum + number(value, index), 0);
        case 'subtract': return number(a, 0) - number(b, 1);
        case 'multiply': return values.reduce<number>((product, value, index) => product * number(value, index), 1);
        case 'divide': if (number(b, 1) === 0) {reject('division-zero', operand(b, 1));} return number(a, 0) / number(b, 1);
        case 'min': return Math.min(...values.map(number));
        case 'max': return Math.max(...values.map(number));
        case 'eq': return equal(a, b);
        case 'ne': return !equal(a, b);
        case 'lt': return number(a, 0) < number(b, 1);
        case 'lte': return number(a, 0) <= number(b, 1);
        case 'gt': return number(a, 0) > number(b, 1);
        case 'gte': return number(a, 0) >= number(b, 1);
        case 'not': return !a;
        case 'length': if (!Array.isArray(a) && typeof a !== 'string') {reject('expression-type', { ...operand(a, 0), expected: 'string-or-array' });} return a.length;
        case 'includes': if (!Array.isArray(a) && typeof a !== 'string') {reject('expression-type', { ...operand(a, 0), expected: 'string-or-array' });} return typeof a === 'string' ? a.includes(String(b)) : a.some(item => equal(item, b));
        default: reject('expression-operation', { operation: expression.op });
    }
}

const inverse: Record<Comparison, Comparison> = { eq: 'ne', ne: 'eq', lt: 'gte', lte: 'gt', gt: 'lte', gte: 'lt' };

/** Called only after requires failed. Preserve lazy branches and explain the required truth value. */
export function explainCondition(expression: Expression, context: EvaluationContext & { evaluated: NonNullable<EvaluationContext['evaluated']> }, parameters: Schema, expected = true): Condition {
    const args = expression.args || [];
    if (expression.op === 'not') {return explainCondition(args[0], context, parameters, !expected);}
    if (expression.op === 'if') {return explainCondition(args[context.evaluated.get(args[0])?.value ? 1 : 2], context, parameters, expected);}
    if (expression.op === 'and' || expression.op === 'or') {
        const findOne = (expression.op === 'and') === expected;
        const conditions: Condition[] = [];
        for (const item of args) {
            if (Boolean(context.evaluated.get(item)?.value) === expected) {continue;}
            const condition = explainCondition(item, context, parameters, expected);
            if (findOne) {return condition;}
            conditions.push(condition);
        }
        return { kind: 'any', conditions };
    }
    function operand(item: Expression): ConditionValue {
        const value = context.evaluated.get(item)?.value;
        const ref = item.get ?? item.before;
        const path = ref ? context.evaluated.get(item)?.path : item.param;
        if (!path) {return { kind: 'value', value };}
        const name = fieldName(item.param ? parameters : context.bundle.definition.schema, path);
        const depth = ref ? path.length - (Array.isArray(ref) ? ref.length : ref.path.length) : 0;
        const label = depth && name !== path.join(' → ') ? [...path.slice(0, depth), name].join(' → ') : name;
        return { kind: item.param ? 'parameter' : 'field', path: [...path], name: label, ...(item.before ? { before: true } : {}), value };
    }
    if (expression.op && Object.hasOwn(inverse, expression.op)) {
        const operator = expression.op as Comparison;
        return { kind: 'comparison', operator: expected ? operator : inverse[operator], left: operand(args[0]), right: operand(args[1]) };
    }
    if (expression.call) {return { kind: 'function', id: expression.call, description: context.bundle.definition.functions[expression.call].description, expected };}
    return { kind: 'value', operand: operand(expression), expected };
}
