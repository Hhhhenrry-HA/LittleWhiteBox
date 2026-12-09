import { event_types } from '../../../../../../script.js';
import { getContext } from '../../../../../extensions.js';
import { createModuleEvents } from '../../core/event-manager.js';
import { getChatIdentity } from './data/chat-identity.js';
import { hasStoredEmbeddings, forgetStoredEmbeddings } from './vector/runtime/embedding-receipts.js';

const MODULE_ID = 'storySummary:chat-deletion';
const DELETION_CHECK_FAILED = 'Could not verify deleted chat before clearing embedding receipts';

async function forgetDeletedChat(chatId, isGroup, onChatDeleted, cacheIds) {
    // Host 1.14/1.18 deletion events contain only a filename. The selected chat
    // may already have changed, and named deletion can target an inactive owner.
    const context = getContext();
    const targets = isGroup
        ? [{ identities: context.groups.map(group => getChatIdentity({ ...context, chatId, groupId: group.id })),
            body: { is_group: true } }]
        : context.characters.map((character, characterId) => ({
            identities: [getChatIdentity({ ...context, chatId, groupId: null, characterId })],
            body: { is_group: false, avatar_url: character.avatar },
        }));
    for (const target of targets) target.identities = target.identities.filter(id => cacheIds.has(id) || hasStoredEmbeddings(id));
    const missing = (await Promise.all(targets.filter(target => target.identities.length).map(async ({ identities, body }) => {
        // This read-only host endpoint distinguishes missing files (404) from
        // empty/corrupt existing files and server failures. Group chat files are
        // shared by filename; character chat files are scoped by avatar.
        const response = await fetch('/api/chats/export', {
            method: 'POST', headers: context.getRequestHeaders(),
            body: JSON.stringify({ ...body, file: `${chatId}.jsonl`, exportfilename: `${chatId}.jsonl`, format: 'jsonl' }),
        });
        await response.body?.cancel();
        if (response.status === 404) return identities;
        if (!response.ok) {
            throw new Error(`${DELETION_CHECK_FAILED}: HTTP ${response.status}`);
        }
        return [];
    }))).flat();
    if (missing.length === 1) {
        await onChatDeleted(missing[0]);
        forgetStoredEmbeddings(missing[0]);
    }
}

export function initChatDeletionLifecycle(onChatDeleted, getOwnerIds, onRename) {
    const deletionEvents = createModuleEvents(MODULE_ID);
    const deleted = async (chatId, isGroup) => forgetDeletedChat(chatId, isGroup, onChatDeleted, await getOwnerIds());
    const renamed = ({ avatarId, groupId, oldFileName, newFileName }) => {
        if (!oldFileName || !newFileName || (!avatarId && groupId == null)) return;
        const owner = filename => getChatIdentity({ groupId, characterId: 0, characters: [{ avatar: avatarId }],
            chatId: filename.replace(/\.jsonl$/, '') });
        return onRename(owner(oldFileName), owner(newFileName));
    };
    const register = () => {
        if (deletionEvents.count()) return;
        if (event_types.CHAT_RENAMED) deletionEvents.on(event_types.CHAT_RENAMED, renamed);
        deletionEvents.on(event_types.CHAT_DELETED, chatId => deleted(chatId, false));
        deletionEvents.on(event_types.GROUP_CHAT_DELETED, chatId => deleted(chatId, true));
        window.registerModuleCleanup?.(MODULE_ID, () => deletionEvents.cleanup());
    };

    // This page-lifetime bridge survives EventCenter.cleanupAll(), so a master
    // off/on restores deletion handling even while summary generation is off.
    document.addEventListener('xiaobaixEnabledChanged', event => {
        if (event.detail?.enabled) register();
    });
    if (window.isXiaobaixEnabled !== false) register();
}
