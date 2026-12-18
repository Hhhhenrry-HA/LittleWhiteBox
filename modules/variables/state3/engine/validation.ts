import type { Binding, Scope, Compiled, Diagnostic, Path, EvaluationContext, Json, JsonObject } from '../types.js';
import type { ErrorObject } from 'ajv';
import { clone } from './data.js';
import { EvaluationReads, observeState, type StateRead } from './evaluation-reads.js';
import { InputDomains } from './input-domain.js';
import { contributors, responsibility } from './value-origins.js';
import { evaluate } from './expressions.js';
import { instances } from './bindings.js';
import { diagnostic, reject } from './diagnostics.js';
import { createFunctionRunner } from './functions.js';

export function assertOwnedRoots(state: Json, roots: string[]) {
    for (const root of Object.keys(state as JsonObject)) {
        if (!roots.includes(root)) {reject('unowned-root', { path: [root] });}
    }
}

export function schemaErrorPath(error: ErrorObject) {
    return [...error.instancePath.split('/').slice(1).map(part => part.replaceAll('~1', '/').replaceAll('~0', '~')),
        ...('missingProperty' in error.params ? [String(error.params.missingProperty)] : 'additionalProperty' in error.params ? [String(error.params.additionalProperty)] : [])];
}

interface ValidationFailure { issue: Diagnostic; reads: StateRead[] }

// Structural dependencies stay internal. The diagnostic contains only the values
// used to explain the failure, including the count instead of the entire list.
function diagnosticFields(reads: StateRead[], context: EvaluationContext) {
    const fields = new Map<string, { path: Path; before?: true; value?: Json }>();
    for (const read of reads) {
        if (read.aspect === 'exists') {continue;}
        const { path, value } = observeState(read.before ? context.before : context.state, read);
        const key = JSON.stringify([Boolean(read.before), path]);
        if (!fields.has(key)) {fields.set(key, { path, ...(read.before ? { before: true } : {}), value: clone(value) });}
    }
    return [...fields.values()];
}

export async function validateState(compiled: Compiled, context: EvaluationContext): Promise<Diagnostic[]> {
    return (await validationFailures(compiled, context)).map(failure => failure.issue);
}

/** Keep the original observations available until settlement decides who can repair a failure. */
export async function validationFailures(compiled: Compiled, context: EvaluationContext): Promise<ValidationFailure[]> {
    const functions = context.functions ?? createFunctionRunner();
    try {
        const failures = await checkState(compiled, { ...context, functions });
        for (const { issue, reads } of failures) {issue.fields = diagnosticFields(reads, context);}
        return failures;
    }
    finally { if (!context.functions) {functions.dispose();} }
}

async function checkState(compiled: Compiled, context: EvaluationContext): Promise<ValidationFailure[]> {
    context.signal?.throwIfAborted();
    const domains = new InputDomains();
    if (!compiled.validate(context.state)) {
        const errors = clone(compiled.validate.errors);
        const paths = (errors ?? []).map(schemaErrorPath);
        const issue: Diagnostic = { code: 'state-schema', errors };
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
        return [{ issue, reads: paths.map(path => ({ path })) }];
    }
    const errors: ValidationFailure[] = [];
    const bindings = new Map<Scope, Binding[]>();
    for (const scope of compiled.plan.scopes) {instances(context.state, scope, bindings);}
    for (const { item: constraint, scope, origin } of compiled.plan.constraints) {
        const members = instances(context.state, scope, bindings);
        if (!members.length) {context.watch?.empty(origin);}
        for (const binding of members) {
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
            const field = trace.reads.length === 1 ? trace.reads[0] : undefined;
            const direct = field && !field.before && !field.aspect && !field.opaque && !field.parameter
                ? context.origins?.read(field.path).input : undefined;
            if (issue) {
                if (!issue.blame && context.origins) {Object.assign(issue, responsibility(contributors(trace.value(constraint.test))));}
                Object.assign(issue, { rule: constraint.id, description: constraint.description, source: 'constraint', origin: issue.origin ?? origin,
                    ...(binding.path.length ? { target: binding.path, member: issue.member ?? binding.path } : {}) });
                errors.push({ issue, reads: trace.reads.filter(read => !read.parameter) });
            }
            if (!issue || issue.code === 'constraint') {domains.observe(constraint.test, direct, issue);}
        }
    }
    domains.resolve();
    return errors;
}
