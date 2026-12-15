import type { CompiledAction, Json, Path, Pattern, Plan } from '../types.js';
import { getAt } from '../engine/data.js';
import { reject } from '../engine/diagnostics.js';
import { covers } from './references.js';
import { findScope } from './scopes.js';

export const managedMembers = (plan: Plan) => plan.scopes.filter(scope => scope.body && (scope.kind === 'each' || scope.kind === 'items'));

/**
 * Enumerate a pattern only within the affected subtree.
 *
 * @yields The relative address of each member.
 */
export function* matches(value: Json | undefined, pattern: Pattern, path: Path = []): Generator<Path> {
    if (value === undefined) {return;}
    if (pattern.length === path.length) {yield path; return;}
    const segment = pattern[path.length];
    if (typeof segment === 'string') {
        yield* matches(getAt(value, [segment]), pattern, [...path, segment]);
    } else if (value !== null && typeof value === 'object' && Array.isArray(value) === Boolean(segment.index)) {
        for (const key of Object.keys(value)) {
            yield* matches(getAt(value, [key]), pattern, [...path, key]);
        }
    }
}

function creationPayloadIssue(plan: Plan, member: Pattern, value: Json) {
    for (const scope of managedMembers(plan)) {
        if (scope.pattern.length <= member.length || !covers(scope.pattern.slice(0, member.length), member)) {continue;}
        const relative = matches(value, scope.pattern.slice(member.length)).next().value;
        if (relative) {
            const path = [...member, ...relative];
            return { path, collection: path.slice(0, -1), creation: member, scope: scope.name };
        }
    }
}

export function checkCreationPayloads(plan: Plan, action: CompiledAction): void {
    for (const [index, effect] of action.effects.entries()) {
        if (!('create' in effect) || !Object.hasOwn(effect.value, 'literal')) {continue;}
        const value = effect.value.literal!;
        const { create } = effect;
        const parents = create.under ? action.targets.find(target => target.name === create.under)!.choices : [plan.root];
        for (const parent of parents) {
            const member = [...findScope(plan, create.in, parent).pattern];
            if (typeof create.key?.literal === 'string') {member[member.length - 1] = create.key.literal;}
            const issue = creationPayloadIssue(plan, member, value);
            if (issue) {reject('scope-structure', { ...issue, rule: action.id, origin: [...action.origin, 'effects', String(index), 'value'], blame: 'definition' });}
        }
    }
}
