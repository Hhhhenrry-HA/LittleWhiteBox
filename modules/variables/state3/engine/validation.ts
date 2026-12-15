import type { Binding, Scope, Compiled, Diagnostic, Path, EvaluationContext } from '../types.js';
import type { ErrorObject } from 'ajv';
import { clone, getAt } from './data.js';
import { EvaluationReads } from './evaluation-reads.js';
import { InputDomains } from './input-domain.js';
import { contributors, responsibility } from './value-origins.js';
import { evaluate } from './expressions.js';
import { instances } from './bindings.js';
import { diagnostic } from './diagnostics.js';
import { createFunctionRunner } from './functions.js';

export function schemaErrorPath(error: ErrorObject) {
    return [...error.instancePath.split('/').slice(1).map(part => part.replaceAll('~1', '/').replaceAll('~0', '~')),
        ...('missingProperty' in error.params ? [String(error.params.missingProperty)] : 'additionalProperty' in error.params ? [String(error.params.additionalProperty)] : [])];
}

/** Read-only final-state checks shared by settlement and historical selection warnings. */
export async function validateState(compiled: Compiled, context: EvaluationContext): Promise<Diagnostic[]> {
    const functions = context.functions ?? createFunctionRunner();
    try { return await checkState(compiled, { ...context, functions }); }
    finally { if (!context.functions) {functions.dispose();} }
}

async function checkState(compiled: Compiled, context: EvaluationContext): Promise<Diagnostic[]> {
    context.signal?.throwIfAborted();
    const domains = new InputDomains();
    if (!compiled.validate(context.state)) {
        const errors = clone(compiled.validate.errors);
        const paths = (errors ?? []).map(schemaErrorPath);
        const fields = [...new Map(paths.map(path => [JSON.stringify(path), path])).values()]
            .map(path => ({ path, value: clone(getAt(context.state, path)) }));
        const issue: Diagnostic = { code: 'state-schema', errors, fields };
        if (context.origins) {
            const causes = paths.map((path, i) => {
                const owner = context.origins!.read(path);
                if (owner.input) {domains.observeField(compiled.definition.schema, path, owner.input, issue);}
                const inputs = errors![i].keyword === 'additionalProperties' && owner.key ? owner.key : contributors(owner);
                return { owner, inputs };
            });
            const fixed = causes.find(cause => !cause.inputs.length);
            const owner = (fixed ?? causes[0])?.owner;
            Object.assign(issue, responsibility(fixed ? [] : causes.flatMap(cause => cause.inputs)));
            if (owner?.source) {issue.source = owner.source;}
            if (owner?.origin) {issue.origin = owner.origin;}
        }
        domains.resolve();
        return [issue];
    }
    const errors: Diagnostic[] = [];
    const bindings = new Map<Scope, Binding[]>();
    for (const scope of compiled.plan.scopes) {instances(context.state, scope, bindings);}
    for (const { item: constraint, scope, origin } of compiled.plan.constraints) {
        for (const binding of instances(context.state, scope, bindings)) {
            // Explain the evaluated branch without resolving references it never reached.
            const trace = new EvaluationReads(context);
            const local: EvaluationContext = { ...context, binding, plan: compiled.plan, trace };
            let issue: Diagnostic | undefined;
            try {
                if (await evaluate(constraint.test, local, [...origin, 'test']) !== true) {issue = { code: 'constraint' };}
            } catch (error) { issue = { blame: 'definition', ...diagnostic(error) }; }
            context.signal?.throwIfAborted();
            // Restoration has no batch-start state. Leave transition checks to a real
            // settlement, including before() reads inside authored functions.
            if (context.before === undefined && issue && ['before-unavailable', 'function_before_unavailable'].includes(issue.code)) {continue;}
            const reads = new Map<string, { path: Path; before?: true }>();
            for (const { path, before, parameter } of trace.reads) {
                if (!parameter) {reads.set(JSON.stringify([Boolean(before), path]), { path, ...(before ? { before: true } : {}) });}
            }
            const field = trace.reads.length === 1 ? trace.reads[0] : undefined;
            const direct = field && !field.before && !field.aspect && !field.opaque && !field.parameter
                ? context.origins?.read(field.path).input : undefined;
            if (issue) {
                if (!issue.blame && context.origins) {Object.assign(issue, responsibility(contributors(trace.value(constraint.test))));}
                Object.assign(issue, { rule: constraint.id, description: constraint.description, source: 'constraint', origin: issue.origin ?? origin,
                    ...(binding.path.length ? { target: binding.path, member: issue.member ?? binding.path } : {}),
                    fields: [...reads.values()].map(read => ({ ...read, value: clone(getAt(read.before ? context.before : context.state, read.path)) })) });
                errors.push(issue);
            }
            if (!issue || issue.code === 'constraint') {domains.observe(constraint.test, direct, issue);}
        }
    }
    domains.resolve();
    return errors;
}
