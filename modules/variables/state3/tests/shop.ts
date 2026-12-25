import type { Action, Bundle, Expression, Json } from '../types.js';

const object = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
export const literal = (literal: Json): Expression => ({ literal });
export const field = (key: string) => ({ get: [key] });
const action = (id: string, key: string, value: Expression, requires = literal(true)): Action => ({
    id, title: id, description: id, parameters: object({}), conversions: [], requires, effects: [{ path: [key], value }],
});
export function shop(): Bundle {
    const integer = { type: 'integer' };
    const filter = action('filter', 'minimum', { param: ['age'] });
    filter.parameters = object({ age: { ...integer, maximum: 60 } });
    filter.conversions = [{ path: ['age'], value: { op: 'multiply', args: [{ param: ['age'] }, literal(10)] } }];
    return { functions: {}, definition: {
        format: 1, name: 'shop', updates: ['after'], access: [], views: {}, functions: {}, rules: [], constraints: [],
        initial: { open: true, editing: false, minimum: 20, pending: 1, day: 0 },
        schema: object({ open: { type: 'boolean' }, editing: { type: 'boolean' }, minimum: integer, pending: integer, day: integer }),
        actions: [filter, action('receive', 'pending', literal(2), field('open')), action('close', 'open', literal(false)),
            action('reply', 'pending', literal(0)), action('advance', 'day', literal(1))],
    } };
}
