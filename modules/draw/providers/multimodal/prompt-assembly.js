// Natural-language requests keep author text intact, including punctuation and weights.
const paragraphs = parts => parts.filter(value => typeof value === 'string' && value.trim()).join('\n\n');

export function assembleNaturalCharacters({ chars = [], resolvedForms = [] }) {
    return chars.map((character, index) => {
        const fixed = resolvedForms[index];
        return {
            name: fixed?.name || character.name,
            ...(fixed?.libraryCharacterId ? { libraryCharacterId: fixed.libraryCharacterId } : {}),
            ...(character.form ? { baseName: character.name, form: character.form } : {}),
            prompt: paragraphs([
                fixed ? fixed.type : character.type,
                fixed ? fixed.danbooruTag : character.danbooru,
                fixed ? fixed.appearance : character.appear,
                character.costume, character.action, character.interact,
            ]),
        };
    });
}

function referenceInstructions(portraits, count, guide) {
    if (!portraits.length) return '';
    return paragraphs([
        count === 1 ? 'Image 1 is the user-supplied input for the requested edit or reference.' : '',
        count > 1 ? `Images 1–${count} are user-supplied inputs for the requested edit or reference.` : '',
        portraits.map(({ name }, index) => `Image ${count + index + 1}: character reference for ${name}.`).join('\n'),
        guide,
    ]);
}

export function assembleNaturalPrompt(task, recipe = {}, portraits = []) {
    const characterPrompts = task.characterPrompts ?? assembleNaturalCharacters(task);
    const count = (task.referenceImages ?? recipe.referenceImages ?? []).length;
    return {
        positive: paragraphs([recipe.positivePrefix, task.scene,
            ...characterPrompts.map(character => paragraphs([character.name, character.prompt])),
            referenceInstructions(portraits, count, recipe.characterReferenceGuide)]),
        negative: '',
        characterPrompts,
    };
}
