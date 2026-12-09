import { resolveFloorImageJobTarget } from './floor-image-job.js';
import { generateAndParseScenePlan } from './scene-planner.js';
import { assertSceneSourceUnchanged } from './scene-placement.js';
import { anchorSceneSelection, createSceneSource, normalizeMessageSceneSourceText, resolveSceneSelection } from './scene-source.js';

export const SCENE_SELECTION_COPY = {
    sourceChanged: '正文已改变，请重新选中要配图的文字',
    notFound: '请重新选中正文后再生成配图',
    empty: '所选段落内容为空',
};

export function prepareChatSceneSelection(sourceText, { selectionText, expectedSourceText }, filterRules) {
    if (expectedSourceText !== undefined && sourceText !== expectedSourceText) {
        throw new Error(SCENE_SELECTION_COPY.sourceChanged);
    }
    const { source: fullSource, placement } = resolveSceneSelection(
        normalizeMessageSceneSourceText(sourceText), selectionText, { filterRules },
    );
    if (!placement) throw new Error(SCENE_SELECTION_COPY.notFound);
    const { content } = createSceneSource(String(selectionText ?? '').trim(), { filterRules });
    if (!content) throw new Error(SCENE_SELECTION_COPY.empty);
    const selectionSource = anchorSceneSelection(fullSource, content, placement.offset);
    return { sourceText, fullSource, selectionSource };
}

export function selectionPlannerOptions(selection, plannerOptions) {
    return { ...plannerOptions, sceneSource: selection.selectionSource, maxImages: 1, maxPlanImages: 1, easterEgg: false };
}

export async function planChatSceneSelection(selection, plannerOptions, job, getContext) {
    const checkTarget = () => {
        job.controller.signal.throwIfAborted();
        const target = resolveFloorImageJobTarget(job, getContext());
        assertSceneSourceUnchanged(normalizeMessageSceneSourceText(target.message.mes), selection.fullSource.sourceHash);
        return target;
    };
    checkTarget();
    const tasks = await generateAndParseScenePlan(selectionPlannerOptions(selection, plannerOptions));
    return { ...checkTarget(), sourceText: selection.sourceText, swipeIndex: job.swipeIndex,
        tasks };
}
