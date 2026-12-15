import test from 'node:test';
import assert from 'node:assert/strict';
import { compileDefinition } from '../definition/compile.js';
import { settle } from '../engine/settle.js';
import { accepted, fixture } from './fixture.js';
import type { Action, Bundle, Definition, Expression, Json, JsonObject, Rule, Trigger } from '../types.js';

const get = (...path: string[]) => ({ get: path });
const lit = (literal: Json) => ({ literal });
const op = (op: string, ...args: Expression[]) => ({ op, args });
const rule = (id: string, value: Expression, path = [id], kind: Rule['kind'] = 'derive'): Rule => ({ id, path, value, kind, description: id });
const action = (id: string, properties: JsonObject, effects: Action['effects']): Action => ({ id, title: id, description: id,
    parameters: { type: 'object', properties, required: Object.keys(properties) }, conversions: [], requires: lit(true), effects });
const trigger = (id: string, when: Expression, field: string, value: Expression = lit(true)): Trigger =>
    ({ id, timing: 'action', description: id, when, effects: [{ path: [field], value }] });
function card(initial: JsonObject, spec: Partial<Definition>): Bundle {
    return { definition: { format: 1, name: 'invariants', initial, schema: {}, views: {}, updates: ['after'], functions: {},
        actions: [], rules: [], constraints: [], access: [], ...spec }, functions: {} };
}

// Compare every observable settlement boundary, including transient values that disappear at action exit.
async function compare(bundle: Bundle, inputs: JsonObject[], expected: JsonObject | string) {
    const c = compileDefinition(bundle);
    async function run(full: boolean) {
        const points: unknown[] = [];
        const r = await settle(c, bundle.definition.initial, inputs, { full, observe(point, state, sources) {
            points.push(structuredClone({ point, state, sources }));
        } });
        return { points, r };
    }
    const reference = await run(true);
    if (typeof expected === 'string') {assert.equal(reference.r.diagnostics[0]?.code, expected);}
    else {assert.deepEqual(accepted(reference.r).state, expected);}
    assert.deepEqual(await run(false), reference);
    return reference.r;
}

test('V02: only the active seed appends, even when a correction reads length through another field', async () => {
    for (const length of lengths) {
        for (const indirect of [false, true]) {
            const build = (seed: Expression) => card({ team: {} }, {
                actions: [action('join', { entry: { type: 'object' } }, [{ create: { in: 'members', key: lit('A') }, value: { param: ['entry'] } }])],
                scopes: { members: { each: ['team'], use: {
                    init: [{ path: ['a', '1'], value: seed }], rules: [
                        rule('last', get('a', '1')),
                        rule('limit', op('min', get('a', '1'), indirect ? get('n') : length), ['a', '1'], 'correct'),
                        ...(indirect ? [rule('n', length)] : []),
                    ],
                } } },
            });
            const join = (a: number[]) => [{ action: 'join', params: { entry: { a } } }];
            const expected = { team: { A: { a: [4, 2], last: 2, ...(indirect ? { n: 2 } : {}) } } };
            const result = accepted(await compare(build(lit(9)), join([4]), expected));
            assert.deepEqual(result.provenance.filter(change => change.path.at(-1) === '1').map(change => change.source.kind), ['init', 'correct']);
            const cyclic = build(indirect ? get('n') : length);
            await compare(cyclic, join([4, 9]), expected);
            await compare(cyclic, join([4]), 'dependency-cycle');
            await compare(build(lit(9)), join([]), 'array-index');
        }
    }
});

const lengths = [get('a', 'length'), op('length', get('a'))];
test('V01/V02/V04: a length observer waits only for structural writers, preserving the original correction input', async () => {
    for (const length of lengths) {
        const rules = [rule('write', lit(1), ['a', '0']), rule('n', length),
            rule('x', op('min', get('x'), op('if', get('n'), lit(100), lit(20))), ['x'], 'correct')];
        for (const a of rules) {
            for (const b of rules.filter(r => r !== a)) {
                const order = [a, b, ...rules.filter(r => r !== a && r !== b)];
                const initial = { a: [], x: 80, n: 0 };
                const result = accepted(await compare(card(initial, { rules: order }), [], { a: [1], x: Math.min(80, 100), n: 1 }));
                assert.deepEqual(accepted(await settle(compileDefinition(card(initial, { rules: order })), result.state, [])).changes, []);
            }
        }
        const overwrite = [rule('write', length, ['a', '0'])];
        await compare(card({ a: [0] }, { rules: overwrite }), [], { a: [1] });
        await compare(card({ a: [] }, { rules: overwrite }), [], 'dependency-cycle');
        await compare(card({ a: [] }, { rules: [rule('first', lit(1), ['a', '0']), rule('gap', lit(2), ['a', '1'])] }), [], 'array-index');
    }
    await compare(card({ a: { length: 2 }, s: 'text' }, { rules: [rule('n', get('a', 'length')), rule('count', op('length', get('s'))),
        rule('write', lit(7), ['a', 'length'])] }), [], { a: { length: 7 }, n: 7, s: 'text', count: 4 });
});

test('V04/V13: when a correction changes its own branch the next action follows the stable branch', async () => {
    const cap = rule('x', op('if', op('gt', get('x'), lit(50)), lit(20), op('min', get('x'), get('limit'))), ['x'], 'correct');
    const lower = action('lower', {}, [{ path: ['limit'], value: lit(10) }]);
    const b = card({ x: 80, limit: 100 }, { actions: [lower], rules: [cap] });
    await compare(b, [{ action: 'lower', params: {} }], { x: 10, limit: 10 });
    b.definition.rules.push(rule('limit', get('x')));
    const cycle = await compare(b, [], 'dependency-cycle');
    assert.deepEqual(cycle.diagnostics[0].paths, [['x'], ['limit']]);
});

test('V02/V13: inactive edges are harmless, selecting a real cycle rejects the responsible input', async () => {
    const rules = [rule('x', op('if', get('active'), get('y'), lit(2))), rule('y', get('x'))];
    const b = card({ active: false }, { rules, access: [{ path: ['active'], direct: true, description: 'select' }],
        actions: [action('activate', {}, [{ path: ['active'], value: lit(true) }])] });
    await compare(b, [], { active: false, x: 2, y: 2 });
    const r = await compare(b, [{ action: 'activate', params: {} }], 'dependency-cycle');
    assert.equal(r.diagnostics[0].operation, 0);
});

test('V03/V07: a trigger keeps its action but has no direct parameters, the next action sees no transient output', async () => {
    const active = op('if', { param: ['p'] }, lit(true), lit(false));
    const first = action('first', { p: { type: 'boolean' } }, [{ path: ['direct'], value: active }]);
    const next = action('next', {}, [{ path: ['later'], value: get('flag') }]);
    const observe = trigger('observe', op('and', { during: 'first' }, get('flag'), op('not', { param: ['p'] }), get('allowed')), 'seen');
    const other = trigger('mark', { during: 'first' }, 'other');
    const disable = trigger('disable', { during: 'first' }, 'allowed', lit(false));
    for (const order of [[observe], [other, observe], [observe, other], [disable, observe], [observe, disable]]) {
        const initial = { flag: false, allowed: true, seen: false, other: false };
        const b = card(initial, { actions: [first, next], rules: [rule('flag', active)], triggers: [...order,
            { ...trigger('batch', lit(true), 'end', get('flag')), timing: 'batch' }] });
        await compare(b, [{ action: 'first', params: { p: true } }, { action: 'next', params: {} }],
            { flag: false, direct: true, later: false, end: false, seen: order[0] !== disable, other: order.includes(other), allowed: !order.includes(disable) });
    }
});

test('V05/V07/V10/V13: roles distinguish equal objects, aliases and parents, and expire even on no-op writes', async () => {
    const recipient = { during: 'give', role: 'to' };
    const member = () => ({ got: false, sent: false, child: { owner: false } });
    const b = card({ team: { A: member(), B: member(), C: member() }, tick: 0 }, {
        scopes: { alias: { each: ['team'] }, team: { each: ['team'], use: {
            triggers: [trigger('receive', recipient, 'got'), trigger('send', { during: 'give', role: 'from' }, 'sent')],
            scopes: { children: { at: ['child'], use: { triggers: [trigger('owner', { ...recipient, of: 'parent' }, 'owner')] } } },
        } } }, actions: [action('give', { from: { target: ['team'] }, to: { target: ['alias'] } }, [{ path: ['tick'], value: lit(0) }])] });
    for (const from of ['A', 'B']) {
        for (const to of ['A', 'B']) {
            const input = [{ action: 'give', params: { from, to } }];
            const team = Object.fromEntries(['A', 'B', 'C'].map(k => [k, { got: k === to, sent: k === from, child: { owner: k === to } }]));
            const r = accepted(await compare(b, input, { tick: 0, team }));
            const host = fixture(); accepted(await host.service.enable(b));
            const before = host.saved();
            const preview = accepted(await host.service.preview(input, { stage: 'after' }));
            assert.deepEqual(host.saved(), before);
            const result = accepted(await host.service.apply(input, { stage: 'after' }));
            assert.deepEqual([preview.state, result.state], [r.state, r.state]);
            const reload = fixture(); reload.load(JSON.parse(JSON.stringify(host.saved())));
            assert.deepEqual(accepted(await reload.service.undo()).state, before.state);
        }
    }
    for (const invalid of [{ during: 'missing' }, { during: 'give', role: 'missing' }, { ...recipient, of: 'parent' as const }]) {
        assert.throws(() => compileDefinition({ ...b, definition: { ...b.definition, rules: [rule('bad', invalid)] } }),
            { code: invalid.during === 'missing' ? 'action-missing' : 'scope-target' });
    }
    b.definition.actions[0].conversions = [{ path: ['flag'], value: recipient }];
    assert.throws(() => compileDefinition(b), { code: 'scope-target' });
});

test('V06: a removed participant exits and a survivor moves, before still reads the old address', async () => {
    const target = { target: ['rows'] };
    const remove = action('cut', { gone: target, chosen: target }, [{ remove: { of: 'gone' } }]);
    for (const chosen of [0, 1, 2]) {
        const rows = [10, 20, 30].map(tag => ({ tag, chosen: false, previous: 0 }));
        const b = card({ rows }, { actions: [remove], scopes: { rows: { items: ['rows'], use: { triggers: [
            trigger('record', { during: 'cut', role: 'chosen' }, 'chosen'),
            trigger('old', { during: 'cut' }, 'previous', { before: ['tag'] }),
        ] } } } });
        await compare(b, [{ action: 'cut', params: { gone: 0, chosen } }], { rows: [
            { tag: 20, chosen: chosen === 1, previous: 10 }, { tag: 30, chosen: chosen === 2, previous: 20 },
        ] });
    }
});
