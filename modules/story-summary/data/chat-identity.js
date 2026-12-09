export function getChatIdentity(context) {
    const filename = context?.hostChatId ?? context?.chatId;
    if (!filename) return null;
    return JSON.stringify(context.groupId != null
        ? ['group', context.groupId, filename]
        : ['character', context.characters?.[context.characterId]?.avatar ?? context.characterId, filename]);
}
