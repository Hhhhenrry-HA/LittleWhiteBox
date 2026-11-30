// SillyTavern 1.14/1.18 assigns message.index AFTER removing hidden floors,
// BEFORE dropping a swipe target or handing the array to extension interceptors.
// Capture that coordinate system before awaiting recall (which can change hides).
export function captureMemoryPlacement(context, promptChat, type, maximumDepth) {
    const floors = [];
    const tools = context.isToolCallingSupported();
    for (const [floor, message] of context.chat.entries()) {
        if (!message.is_system || (tools && Array.isArray(message.extra?.tool_invocations))) floors.push(floor);
    }
    const prefill = type === 'continue' && context.mainApi === 'openai' && context.chatCompletionSettings.continue_prefill;
    return boundary => {
        const next = floors.findIndex(floor => floor > boundary);
        return depthReader(promptChat, next < 0 ? floors.length : next, prefill, maximumDepth);
    };
}

function depthReader(promptChat, firstAfter, prefill, maximumDepth) {
    // The published prompt outlives the request (e.g. token previews). Keep the
    // last depth, not the chat. Native Vector Storage may shorten this array even
    // after another extension has already inspected our prompt.
    const live = new WeakRef(promptChat);
    let length = -1;
    let depth;
    function read() {
        const chat = live.deref();
        if (chat && chat.length !== length) {
            length = chat.length;
            // Text completion reverses the same array and splices in depth
            // prompts without a native index; neither changes our floor count.
            const suffix = chat.reduce((n, message) => n + Number(message.index >= firstAfter), 0);
            depth = Math.min(maximumDepth, Math.max(2, suffix - Number(!!prefill)));
        }
        return depth;
    }
    read();
    return read;
}

export function createMemoryInjection(prepared, position, placement) {
    const read = placement(prepared.boundary);
    return {
        value: prepared.text,
        position,
        role: prepared.role,
        get depth() { return read(); },
    };
}
