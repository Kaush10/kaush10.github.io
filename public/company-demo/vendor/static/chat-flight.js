const KEEP_MS = 60000, MAX_ROWS = 1600, WATCH_MS = 1500, MOVED_PX = 2, GAP_MS = 80, SEND_AFTER_MS = 1500;
const hash = text => { let h = 5381; for (let i = 0; i < text.length; i++)
    h = ((h * 33) ^ text.charCodeAt(i)) >>> 0; return h.toString(36).slice(-5); };
export const rowKey = node => { const id = String(node.dataset?.id || node.className || ''); return `${id.split(':')[0].replace(/[^\w-]/g, '').slice(0, 12)}.${hash(id)}`; };
const keys = new WeakMap(), keyOf = node => { let key = keys.get(node); if (!key) {
    key = rowKey(node);
    keys.set(node, key);
} return key; };
const word = text => String(text || '').split(/[?#]/)[0].split('/').pop().replace(/[^\w.-]/g, '').slice(0, 24);
const device = () => { const ua = globalThis.navigator?.userAgent || ''; return `${/iPhone/.test(ua) ? 'iphone' : /iPad/.test(ua) ? 'ipad' : /Mac/.test(ua) ? 'mac' : 'other'}-${globalThis.innerWidth}x${globalThis.innerHeight}`.slice(0, 24); };
const post = body => fetch('/api/probe/flight', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-KaushOS': '1' }, body: JSON.stringify(body), credentials: 'same-origin', keepalive: true }).catch(() => { });
import { visibleChatRows } from './chat-render.js';
export function chatFlight(log, { chat, deliver = post, clock = () => globalThis.performance.now(), frame = fn => globalThis.requestAnimationFrame(fn), viewport = globalThis.visualViewport } = {}) {
    let rows = [], until = 0, running = false, touching = false, last = new Map(), lastTop = null, lastAt = 0, timer = 0, gone = false;
    const note = (...entry) => {
        const t = Math.round(clock());
        rows.push([t, ...entry]);
        if (rows.length > MAX_ROWS * 1.25 || rows[0][0] < t - KEEP_MS * 1.25)
            rows = rows.filter(row => row[0] >= t - KEEP_MS).slice(-MAX_ROWS);
    };
    const visible = () => {
        const out = visibleChatRows(log).map(({ node, rect }) => [node, rect]);
        for (const node of log.querySelector(':scope > [data-id="work:live"] > .k-turn-live')?.children || [])
            if (node.tagName !== 'OL')
                out.push([node, node.getBoundingClientRect()]);
        return out;
    };
    const tick = now => {
        if (gone || now >= until || globalThis.document?.hidden) {
            running = false;
            last = new Map();
            lastTop = null;
            lastAt = 0;
            return;
        }
        if (lastAt && now - lastAt > GAP_MS)
            note('gap', Math.round(now - lastAt), globalThis.document?.hasFocus?.() ? 1 : 0, globalThis.document?.getAnimations?.().length ?? 0);
        lastAt = now;
        const top = log.scrollTop, scrolled = lastTop == null ? 0 : top - lastTop, seen = new Map();
        if (Math.abs(scrolled) > MOVED_PX)
            note('scroll', Math.round(scrolled), touching ? 1 : 0);
        lastTop = top;
        for (const [node, rect] of visible()) {
            const key = keyOf(node), was = last.get(key);
            seen.set(key, { top: rect.top, height: rect.height });
            if (!was)
                continue;
            const moved = rect.top - was.top + scrolled, grew = rect.height - was.height;
            const anim = node.getAnimations?.()[0];
            if (!touching && (Math.abs(moved) > MOVED_PX || Math.abs(grew) > MOVED_PX))
                note('move', key, Math.round(moved), Math.round(grew), anim ? anim.id || 'css' : '');
        }
        last = seen;
        frame(tick);
    };
    const wake = () => { until = clock() + WATCH_MS; if (!running && !gone) {
        running = true;
        frame(tick);
    } };
    const heard = changes => {
        let rowsIn = 0, rowsOut = 0, inner = 0;
        for (const change of changes) {
            if (change.target === log) {
                rowsIn += change.addedNodes.length;
                rowsOut += change.removedNodes.length;
            }
            else if (!change.target.closest?.('[data-worked-clock]'))
                inner += 1;
        }
        if (!rowsIn && !rowsOut && !inner)
            return;
        note('draw', rowsIn, rowsOut, inner);
        wake();
    };
    const watcher = globalThis.MutationObserver ? new MutationObserver(heard) : null;
    watcher?.observe(log, { childList: true, subtree: true });
    let longFrames = null;
    try {
        longFrames = new PerformanceObserver(list => {
            for (const entry of list.getEntries()) {
                const blame = [...(entry.scripts || [])].sort((a, b) => b.duration - a.duration)[0];
                note('slow', Math.round(entry.duration), Math.round(entry.renderStart ? entry.startTime + entry.duration - entry.renderStart : 0), Math.round(blame?.duration || 0), word(blame?.sourceURL));
                if (blame?.duration >= 40)
                    note('blame', Math.round(blame.forcedStyleAndLayoutDuration || 0), blame.sourceCharPosition ?? -1, word(blame.sourceFunctionName), word(blame.invoker || blame.invokerType));
            }
        });
        longFrames.observe({ type: 'long-animation-frame', buffered: false });
    }
    catch {
        longFrames = null;
    }
    const press = () => { touching = true; note('touch', 1); wake(); }, lift = () => { touching = false; note('touch', 0); wake(); };
    const fit = () => { note('keyboard', Math.round(viewport.height), Math.round(viewport.offsetTop)); wake(); };
    const focus = event => { if (event.target?.closest?.('textarea, input')) {
        note('focus', event.type === 'focusin' ? 1 : 0);
        wake();
    } };
    log.addEventListener('pointerdown', press, { passive: true });
    log.addEventListener('scroll', wake, { passive: true });
    globalThis.addEventListener?.('pointerup', lift, { passive: true });
    globalThis.addEventListener?.('pointercancel', lift, { passive: true });
    viewport?.addEventListener('resize', fit);
    globalThis.document?.addEventListener('focusin', focus);
    globalThis.document?.addEventListener('focusout', focus);
    return {
        before() {
            if (gone || running)
                return wake();
            last = new Map(visible().map(([node, rect]) => [keyOf(node), { top: rect.top, height: rect.height }]));
            lastTop = log.scrollTop;
            wake();
        },
        sent() {
            note('sent');
            clearTimeout(timer);
            timer = setTimeout(() => { if (rows.length)
                deliver({ chat, at: Date.now(), clock: Math.round(clock()), device: device(), rows: rows.slice(-MAX_ROWS) }); }, SEND_AFTER_MS);
        },
        off() {
            gone = true;
            watcher?.disconnect();
            longFrames?.disconnect();
            log.removeEventListener('pointerdown', press);
            log.removeEventListener('scroll', wake);
            globalThis.removeEventListener?.('pointerup', lift);
            globalThis.removeEventListener?.('pointercancel', lift);
            viewport?.removeEventListener('resize', fit);
            globalThis.document?.removeEventListener('focusin', focus);
            globalThis.document?.removeEventListener('focusout', focus);
        },
    };
}
