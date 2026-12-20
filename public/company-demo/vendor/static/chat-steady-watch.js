const WATCH_MS = 1200, MOVED_PX = 24, LOST_MS = 80;
export function steadyWatch(log, { report = (metric, value) => globalThis.kaushosSpeed?.event(metric, 'none', value), pinned = () => true, frame = globalThis.requestAnimationFrame } = {}) {
    let until = 0, running = false, touching = false, top = null, at = 0, moved = 0, lost = 0;
    const press = () => { touching = true; }, lift = () => { touching = false; };
    log.addEventListener('pointerdown', press, { passive: true });
    globalThis.addEventListener?.('pointerup', lift, { passive: true });
    globalThis.addEventListener?.('pointercancel', lift, { passive: true });
    const pill = () => log.querySelector('.k-turn-live .k-agent-now');
    const settle = () => { if (moved >= MOVED_PX)
        report('chat_jump', Math.round(moved)); if (lost >= LOST_MS)
        report('chat_gap', Math.round(lost)); moved = 0; lost = 0; top = null; running = false; };
    const tick = now => {
        const node = pill();
        if (!node || !log.isConnected || now >= until)
            return settle();
        const y = node.getBoundingClientRect().top;
        if (top != null && !touching && pinned()) {
            moved = Math.max(moved, Math.abs(y - top));
            if (at && now - at > lost)
                lost = now - at;
        }
        top = y;
        at = now;
        frame(tick);
    };
    return {
        drawn(now = globalThis.performance?.now() ?? 0) {
            until = now + WATCH_MS;
            if (!running && pill()) {
                running = true;
                at = 0;
                frame(tick);
            }
        },
        off() {
            until = 0;
            log.removeEventListener('pointerdown', press);
            globalThis.removeEventListener?.('pointerup', lift);
            globalThis.removeEventListener?.('pointercancel', lift);
        },
    };
}
