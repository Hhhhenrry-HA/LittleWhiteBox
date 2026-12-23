// The drawing provider hands off IDs only. The gallery owns its UI, the
// choice of character and the lifetime of this registration.
let open;

export function registerDrawingTarget(handler) {
    open = handler;
    return () => { if (open === handler) open = undefined; };
}

export function addDrawings(ids) {
    if (!open) throw new Error('请先启用小白X的角色卡图库。');
    return open(ids);
}
