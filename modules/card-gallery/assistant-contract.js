import { CARD_IMAGE_MODES } from '../card-workspace/asset-image.js';

export const CARD_GALLERY = 'CardGallery';
export const GALLERY_SKILL = Object.freeze({
    id: 'builtin-card-gallery', title: '角色卡图库',
    summary: 'Manage a character’s independent image pack, including Chinese filenames, groups, references, replacements and ZIP export. Use existing workspace images or artwork from DrawImage.',
    path: 'modules/card-gallery/SKILL.md', tools: [CARD_GALLERY],
});
const source = {
    sourcePath: { type: 'string', description: 'Existing local/ image path.' },
    name: { type: 'string', description: 'Readable display name, without the format suffix. Defaults to the source filename on add.' },
    group: { type: 'string', description: 'Group to create or use. Empty string means ungrouped.' },
    key: { type: 'string', description: 'Exact reference from list. Optional on add; defaults to a unique name.' },
};
export const GALLERY_TOOL = { type: 'function', function: {
    name: CARD_GALLERY,
    description: [
        'Manage the current character’s separately distributed image pack. CardAssets embeds images inside a card.',
        'List first. Returns {ok,avatar,title,version,items:[{key,name,group,mime,width,height,size}]}; pass avatar back to target the same card.',
        'read returns {ok,images} as workspace image files; reference returns {ok,key,html,background,css,js}; check returns {ok,installed,ready,outdated,missing}.',
        'add and replace accept sourcePath or a batch in images. replace uses key and preserves references. rename preserves key unless newKey is supplied. move takes group. remove needs explicit user approval.',
        'Edits save immediately and return {ok,avatar,version,items} for affected images. New references are saved together on the card. export downloads a ZIP and returns {ok,name,size}.',
    ].join('\n'),
    parameters: { type: 'object', additionalProperties: false, required: ['action'], properties: {
        action: { type: 'string', enum: ['list', 'read', 'reference', 'check', 'add', 'replace', 'compress', 'rename', 'move', 'remove', 'export'] },
        avatar: { type: 'string', description: 'Card avatar returned by list. Required for edits and export.' },
        ...source,
        images: { type: 'array', minItems: 1, items: { type: 'object', additionalProperties: false, required: ['sourcePath'], properties: source } },
        newKey: { type: 'string', description: 'Changes references in the pack. Existing page code must be updated separately.' },
        mode: { type: 'string', enum: CARD_IMAGE_MODES, description: 'Default auto on add or replace. compress requests WebP.' },
        quality: { type: 'number', minimum: 0, maximum: 1 },
        maxEdge: { type: 'integer', minimum: 1, description: 'Maximum long edge in pixels. Defaults to original resolution.' },
    } },
} };
