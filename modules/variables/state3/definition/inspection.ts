import type { Diagnostic, Expression, Field, Path, Pattern, Schema } from '../types.js';
import { matches } from './creation-payloads.js';
import { compileDefinition } from './compile.js';
import { fieldEvidence } from './schema-fields.js';
import { functionRead, intersects, patterns, type Environment } from './references.js';
import { activeScript } from '../extensions/definition.js';
import { contains } from '../engine/data.js';

interface Use { expression: Expression; environments: Environment[]; at: Path }
interface Supply { path: Pattern; value?: Expression; parameters?: Schema }

// A parent replacement can only provide a descendant present in its payload.
// Dynamic payloads stay possible unless a checked parameter explicitly excludes it.
function supplies(source: Supply, path: Pattern) {
    if (source.path.length > path.length || !intersects(source.path, path)) {return false;}
    const suffix = path.slice(source.path.length);
    const value = source.value;
    if (!suffix.length || !value) {return true;}
    if (Object.hasOwn(value, 'literal')) {return !matches(value.literal, suffix).next().done;}
    if (value.param && source.parameters) {
        return fieldEvidence(source.parameters, [...value.param, ...suffix]).kind !== 'excluded';
    }
    return true;
}

/** Collect at compile time; diagnose only after all possible writers and targets are available. */
export function inspectDefinition(bundle: unknown, declare?: (expr: Expression, at: Path) => void) {
    const uses = new Map<string, Use>();
    const sources: Supply[] = [];
    const compiled = compileDefinition(bundle, {
        expression(expression, env, at) {
            const key = JSON.stringify(at);
            const existing = uses.get(key);
            if (existing) {existing.environments.push(env); return;}
            if (at.at(-2) !== 'of') {declare?.(expression, at);}
            uses.set(key, { expression, environments: [env], at });
        },
        effect(effect, paths, env) {
            if ('remove' in effect) {return;}
            const key = 'create' in effect ? effect.create.key?.literal : undefined;
            for (const path of paths) {
                sources.push({ path: typeof key === 'string' ? [...path.slice(0, -1), key] : path,
                    value: effect.value, parameters: env.parameters });
            }
        },
    });
    const { definition, plan } = compiled;
    const starts = [definition.initial, ...definition.openings ?? []];
    for (const c of plan.computations) {sources.push({ path: c.path, value: c.item.value });}
    for (const entry of plan.access) {if (entry.direct) {sources.push({ path: entry.path });}}
    // calculate runs after all actions and their triggers. A rule that can run
    // again after calculate can still see a temporary field supplied by it.
    const script = activeScript(compiled.bundle, 'calculate');
    const early = [...compiled.actions.values(), ...plan.triggers.filter(({ item }) => item.timing === 'action')];
    const warnings: Diagnostic[] = [];
    const reads = new Map<string, { at: Path; fields: Pattern[]; excluded: boolean; candidates: Set<string>; from: string }>();
    const emitted = new Set<string>();
    function warn(code: string, at: Path, details: Record<string, unknown>) {
        const key = JSON.stringify([code, at]);
        if (emitted.has(key)) {return;}
        emitted.add(key);
        let node: unknown = definition;
        let rule: string | undefined;
        for (const part of at) {
            if (!node || typeof node !== 'object') {break;}
            if ('id' in node && typeof node.id === 'string') {rule = node.id;}
            node = (node as Record<string, unknown>)[part];
        }
        warnings.push({ code, origin: at, ...(rule ? { rule } : {}), ...details });
    }

    function reference(at: Path, from: string, schema: Schema, fields: Pattern[], canReadScript = false) {
        const key = JSON.stringify([at, from]);
        const entry = reads.get(key) ?? { at, from, fields: [] as Pattern[], excluded: true, candidates: new Set<string>() };
        reads.set(key, entry);
        for (const path of fields) {
            entry.fields.push(path);
            const evidence = fieldEvidence(schema, path);
            const maySupply = from !== 'param' && (starts.some(start => !matches(start, path).next().done) ||
                from !== 'before' && (canReadScript || sources.some(source => supplies(source, path))));
            if (evidence.kind !== 'excluded' || maySupply) {entry.excluded = false;}
            else {for (const name of evidence.candidates) {entry.candidates.add(name);}}
        }
    }
    function fieldRead(field: Field, env: Environment, at: Path, from: string, canReadScript: boolean) {
        if (!Array.isArray(field) && typeof field.of === 'object') {
            inspectReads(field.of.key, env, [...at, 'of', 'key'], canReadScript);
        }
        reference(at, from, definition.schema, patterns(env, field), canReadScript);
    }
    function operandType(expr: Expression, env: Environment, canReadScript: boolean) {
        if (Object.hasOwn(expr, 'literal')) {
            return expr.literal === null ? 'null' : Array.isArray(expr.literal) ? 'array' : typeof expr.literal;
        }
        const paths = expr.param && env.parameters ? [expr.param] :
            expr.get && !canReadScript ? patterns(env, expr.get) : [];
        const types = paths.map(path => {
            if (expr.get && sources.some(source => intersects(source.path, path))) {return;}
            const info = fieldEvidence(expr.param ? env.parameters! : definition.schema, path);
            if (info.kind === 'allowed') {return info.type === 'integer' ? 'number' : info.type;}
        });
        if (types.every(type => type === types[0])) {return types[0];}
    }
    function inspectReads(expr: Expression, env: Environment, at: Path, canReadScript: boolean) {
        if (expr.get) {fieldRead(expr.get, env, [...at, 'get'], 'get', canReadScript);}
        if (expr.before) {fieldRead(expr.before, env, [...at, 'before'], 'before', canReadScript);}
        if (expr.param && env.parameters) {reference([...at, 'param'], 'param', env.parameters, [expr.param]);}
        if (expr.call) {
            definition.functions[expr.call].reads.forEach((field, i) =>
                fieldRead(functionRead(field), env, ['functions', expr.call!, 'reads', String(i)], 'function', canReadScript));
        }
    }
    for (const { expression: expr, environments, at } of uses.values()) {
        const canReadScript = script && !early.some(({ origin }) => contains(origin, at));
        for (const env of environments) {inspectReads(expr, env, at, canReadScript);}
        if (!expr.op || !expr.args) {continue;}
        const noParams = environments.every(env => ['triggers', 'constraints'].includes(at[env.scope.origin.length]));
        if (noParams && expr.args.some(item => item.param) && ['eq', 'ne', 'lt', 'gt', 'gte', 'lte'].includes(expr.op)) {
            warn('parameter-context', at, { operator: expr.op });
        }
        const types = expr.args.map(item => {
            const choices = environments.map(env => operandType(item, env, canReadScript));
            return choices.every(type => type === choices[0]) ? choices[0] : undefined;
        });
        const numeric = ['add', 'subtract', 'multiply', 'divide', 'min', 'max', 'lt', 'lte', 'gt', 'gte'].includes(expr.op);
        if (numeric && types.some(type => type && type !== 'number') ||
            ['eq', 'ne'].includes(expr.op) && types.every(Boolean) && types[0] !== types[1] && !types.includes('null') ||
            ['length', 'includes'].includes(expr.op) && types[0] && !['string', 'array'].includes(types[0])) {
            warn('operand-types', at, { operator: expr.op, types });
        }
    }
    for (const [id, view] of Object.entries(definition.views)) {
        view.paths.forEach((path, i) => reference(['views', id, 'paths', String(i)], 'view', definition.schema, [path], script));
    }
    for (const entry of reads.values()) {
        if (entry.excluded && entry.fields.length) {
            warn('unresolved-field', entry.at, { from: entry.from, path: entry.fields[0], candidates: [...entry.candidates].slice(0, 8) });
        }
    }
    return { compiled, warnings };
}
