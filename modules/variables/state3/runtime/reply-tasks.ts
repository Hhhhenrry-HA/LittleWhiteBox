import type { ChatMessage, Context } from './host.js';
import type { Diagnostic, Failure, Result, Success, UpdateStage } from '../types.js';
import type { RetryProgress } from '../model/retry.js';
import { captureReplyVersion } from '../../shared/reply-version.js';
import { diagnostic } from '../engine/diagnostics.js';

export interface Step { phase: string; at: number; progress?: RetryProgress; reason?: string; status?: number }
export interface Timeline {
    steps: Step[];
    stage: UpdateStage;
    finished: boolean;
    failure?: Failure;
    unsaved?: Success;
    revision?: number;
}
interface Task extends Timeline {
    message: ChatMessage;
    current: () => boolean;
    controller: AbortController;
}
interface Generation {
    chat: ChatMessage[]; chatId: string; length: number; type: string; tail?: ChatMessage; text?: string; swipe?: number; versions: number;
    finishedAt?: ChatMessage['gen_finished'];
}
interface Owner {
    context(): Context;
    enabled(): boolean;
    busy(): boolean;
    idle(signal: AbortSignal): Promise<boolean>;
    run(index: number, signal: AbortSignal): Promise<Result>;
    refresh(): void;
    observe(promise: Promise<void>): void;
}

function record(task: Timeline, phase: string, progress?: RetryProgress, issue?: Diagnostic) {
    const cause = issue?.code === 'model-request' ? issue.cause as Diagnostic : issue;
    task.steps.push({ phase, at: Date.now(), progress, reason: cause?.code, status: typeof cause?.status === 'number' ? cause.status : undefined });
}

/** The running update owns its request. Only the next reply needs a waiting slot. */
export function createReplyTasks(owner: Owner) {
    const tasks = new Map<ChatMessage, Task>();
    let generation: Generation | undefined, active: Task | undefined, next: Task | undefined;
    let checking: AbortController | undefined;
    const waiting = new Set<() => void>();
    function start(message: ChatMessage, stage: UpdateStage) {
        const task: Task = { message, stage, current: captureReplyVersion(message), controller: new AbortController(), steps: [], finished: false };
        tasks.set(message, task);
        return task;
    }
    function finish(task: Task, result: Result) {
        if (task.finished) {return;}
        task.finished = true;
        if (result.ok) {
            task.revision = result.receipt?.revision;
            if (result.saved === false) {task.unsaved = result;}
            const failed = result.receipt?.beforeUpdate;
            if (failed?.outcome === 'failed') {record(task, 'failed', undefined, failed.diagnostics[0]);}
            else {record(task, result.saved === false ? 'unsaved' : 'success', undefined, result.persistence);}
        } else {
            task.failure = result;
            record(task, result.diagnostics[0]?.code === 'cancelled' ? 'cancelled' : 'failed', undefined, result.diagnostics[0]);
        }
    }
    function stop(task: Task, code: string) {
        task.controller.abort();
        finish(task, { ok: false, diagnostics: [{ code }] });
    }
    function prune() {
        const chat = new Set(owner.context().chat);
        for (const [message, task] of tasks) {
            if (chat.has(message) && task.current()) {continue;}
            if (!task.finished) {stop(task, 'stale-target');}
            tasks.delete(message);
        }
    }
    function wake() {
        if (active) {return;}
        if (next?.finished) {next = undefined;}
        if (!next) {
            for (const resolve of waiting) {resolve();}
            waiting.clear(); return;
        }
        if (owner.busy()) {return;}
        active = next; next = undefined;
        owner.observe(execute(active));
    }
    async function execute(task: Task) {
        const signal = task.controller.signal;
        try {
            while (!task.finished) {
                record(task, 'waiting'); owner.refresh();
                if (!await owner.idle(signal) || signal.aborted) {stop(task, 'cancelled'); break;}
                const index = owner.context().chat.indexOf(task.message);
                if (index < 0 || !task.current()) {stop(task, 'stale-target'); break;}
                if (!owner.enabled()) {stop(task, 'cancelled'); break;}
                const result = await owner.run(index, signal);
                if (!result.ok && result.diagnostics[0]?.code === 'context-busy' && !signal.aborted) {
                    record(task, 'interrupted');
                    continue;
                }
                finish(task, result);
            }
        } catch (error) {
            finish(task, { ok: false, diagnostics: [diagnostic(error)] });
        } finally {
            if (active === task) {
                active = undefined;
                try {owner.refresh();} finally {wake();}
            }
        }
    }
    function probe(source?: string) {
        const turn = generation;
        if (!turn || turn.chat !== owner.context().chat || turn.chatId !== owner.context().chatId) {return;}
        if (source === 'command' || source === 'first_message') {return;}
        const { chat, type, tail, length } = turn;
        const from = type === 'normal' ? length : Math.max(0, length - 1);
        for (let i = from; i < chat.length; i++) {
            const message = chat[i];
            const text = message.mes?.trim();
            // ST inserts a streaming placeholder before the first token and
            // emits normal message events for manual /sendas and stream errors.
            if (message.is_user || message.is_system || message.extra?.api === 'manual' || !text || text === '...') {continue;}
            if (message.swipes && message.swipe_id === message.swipes.length) {continue;}
            if (type === 'continue') {
                if (message !== tail || message.gen_finished === turn.finishedAt) {continue;}
                // A stream can refresh its timestamp without appending prose.
                // An image edit later must not reuse that empty completion.
                turn.finishedAt = message.gen_finished;
            }
            if (message === tail) {
                // Aborting an overswipe restores an existing branch, not a new reply.
                if (type === 'swipe') {
                    if ((message.swipe_id ?? 0) < turn.versions) {continue;}
                } else if (message.mes === turn.text || message.swipe_id !== turn.swipe) {continue;}
            }
            generation = undefined;
            checking?.abort(); checking = undefined;
            if (!owner.enabled()) {return;}
            const existing = tasks.get(message);
            if (existing && existing.current() && !existing.finished) {return;}
            const task = start(message, 'after');
            record(task, 'received');
            if (active || owner.busy()) {record(task, 'queued');}
            if (next && !next.finished) {stop(next, 'stale-target');}
            next = task;
            wake();
            if (task !== active) {owner.refresh();}
            return;
        }
    }
    function checkIdle() {
        if (!generation || checking) {return;}
        const own = checking = new AbortController();
        owner.observe((async () => {
            // An idle notification can precede the actual reply. Only a valid
            // reply consumes the turn; the next generation replaces it.
            try {if (await owner.idle(own.signal) && !own.signal.aborted) {probe();}}
            finally {if (checking === own) {checking = undefined;}}
        })());
    }
    function cancel(index?: number) {
        if (index === undefined) {generation = undefined; checking?.abort(); checking = undefined;}
        const chat = owner.context().chat;
        if (active && (index === undefined || active.message === chat[index])) {
            // Once published, only the actual save result can close this timeline.
            active.controller.abort();
        }
        if (next && (index === undefined || next.message === chat[index])) {stop(next, 'cancelled');}
        wake();
    }
    return {
        begin(type: string) {
            probe();
            checking?.abort(); checking = undefined;
            const { chat, chatId } = owner.context(), tail = chat.at(-1);
            generation = { chat, chatId, type: type || 'normal', length: chat.length, tail, text: tail?.mes, swipe: tail?.swipe_id,
                finishedAt: tail?.gen_finished, versions: tail?.swipes?.length ?? 0 };
        },
        probe, checkIdle, prune, wake, cancel,
        get running() {return Boolean(active || next);},
        get executing() {return Boolean(active);},
        async drain() {
            probe();
            if (active || next) {await new Promise<void>(resolve => waiting.add(resolve));}
        },
        track(index: number, stage: UpdateStage, phase: string, progress?: RetryProgress, issue?: Diagnostic) {
            const message = owner.context().chat[index];
            if (!message) {return;}
            let task = tasks.get(message);
            if (phase === 'preparing' && (!task || task.finished)) {task = start(message, stage);}
            if (task && !task.finished && !['success', 'failed', 'cancelled', 'unsaved'].includes(phase)) {record(task, phase, progress, issue);}
        },
        complete(index: number, result: Result) {
            const task = tasks.get(owner.context().chat[index]);
            if (task && task !== active && task !== next) {finish(task, result);}
        },
        confirmed() {
            for (const task of tasks.values()) {
                if (!task.unsaved) {continue;}
                delete task.unsaved;
                record(task, 'success');
            }
        },
        views() {
            const chat = owner.context().chat, views = new Map<number, Timeline>();
            chat.forEach((message, index) => {
                const task = tasks.get(message);
                if (task?.current()) {views.set(index, task);}
            });
            return views;
        },
        clear() {
            cancel();
            active = next = undefined; tasks.clear();
            wake();
        },
    };
}
