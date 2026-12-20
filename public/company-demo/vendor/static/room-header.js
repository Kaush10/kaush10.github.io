let current = null;
const listeners = new Set();
const changed = () => { for (const listener of [...listeners])
    listener(); };
export const roomHeader = path => current && (current.path === path || current.scope && path.startsWith(current.scope)) ? current : null;
export const onRoomHeader = listener => { listeners.add(listener); return () => listeners.delete(listener); };
export function claimRoomHeader(path, { scope } = {}) {
    const owner = Symbol('room header');
    let released = false;
    return {
        update(value) {
            if (released)
                return;
            const before = current;
            current = { ...value, path, scope, owner };
            if (before?.owner !== owner || before.title !== value.title || before.titleIconHtml !== value.titleIconHtml || before.subtitleHtml !== value.subtitleHtml || before.actionsHtml !== value.actionsHtml || before.actionsElement !== value.actionsElement || before.layout !== value.layout)
                changed();
        },
        release() { released = true; if (current?.owner === owner) {
            current = null;
            changed();
        } },
    };
}
