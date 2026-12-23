import { binding, fingerprint, linkFor, same } from './model.js';
import { request } from './sprites.js';
import { current, installBook } from './service.js';

export function replacement(previous, book) {
    if (!previous || fingerprint(previous) === fingerprint(book)) return;
    const verb = previous.version > book.version ? '回退' : '更新';
    const warning = '将' + verb + '已安装的 v' + previous.version + ' 图库，覆盖本地修改，影响所有共用角色。';
    return { verb, warning };
}

// A lost response can mean that the character already exists. Never offer
// "retry import" for a result that needs checking or just a gallery repair.
export class CheckCharacterError extends Error {}

async function createCharacter(file) {
    const form = new FormData();
    form.set('avatar', file, 'card.charx');
    form.set('file_type', 'charx');
    form.set('user_name', SillyTavern.getContext().name1);
    let result;
    try {
        result = await (await request('/api/characters/import', form)).json();
    } catch (cause) {
        throw new CheckCharacterError('请先刷新酒馆查看角色列表。若角色已创建，只需在图库中继续安装图片，请勿重复导入。', { cause });
    }
    if (!result?.file_name || result.error) throw new Error('酒馆未能创建角色，原图库保持不变。');
    return result.file_name + '.png';
}

export async function installWork(previous, { book, images, character }, { progress, signal, generating, creating, importTags }) {
    const checkIdle = () => {
        signal.throwIfAborted();
        if (generating()) throw new Error('请等酒馆回复结束后再导入作品。');
    };
    checkIdle();
    const file = await character.upload();
    let avatar;
    try {
        await installBook(previous, book, images, progress, signal, async () => {
            checkIdle();
            creating();
            avatar = await createCharacter(file);
            const saved = await (await request('/api/characters/get', { avatar_url: avatar }, signal)).json();
            if (saved.avatar !== avatar || !same(binding(saved), linkFor(book))) {
                throw new CheckCharacterError('角色已创建，但图库关联不符。请刷新后检查角色卡，原图库保持不变。');
            }
        });
    } catch (cause) {
        if (!avatar || cause instanceof CheckCharacterError) throw cause;
        throw new CheckCharacterError('角色已创建。请刷新后打开「' + character.name + '」，在角色卡图库的「待处理」中继续安装图片，无需重新导入角色。', { cause });
    }
    const ctx = SillyTavern.getContext();
    const openManually = '角色和图库已导入。请刷新酒馆，从角色列表打开「' + character.name + '」。';
    try {
        await ctx.getCharacters();
        const find = () => SillyTavern.getContext().characters.findIndex(card => card.avatar === avatar);
        const index = find();
        if (index !== -1 && importTags) await importTags(SillyTavern.getContext().characters[index]);
        const target = find();
        if (target !== -1 && !generating() && !signal.aborted) await ctx.selectCharacterById(target);
        if (current()?.avatar === avatar && same(binding(current()), linkFor(book))) return;
    } catch (cause) {
        throw new CheckCharacterError(openManually, { cause });
    }
    throw new CheckCharacterError(openManually);
}
