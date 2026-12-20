import { mountSystemHeader } from './system-header.js';
import { onRoute } from './router.js';
import { appFor } from './app-catalog.js';
import { enterRoom } from './motion.js';
import { markPaneFrame, syncFrameMarks } from './frame-marks.js';
export function mountDesktopShell(root, { mountHeader = mountSystemHeader } = {}) {
    root.innerHTML = `<div class="desk-frame${appFor(globalThis.companyDemoLocation.pathname).id === 'company' ? ' desk-company' : ''}"><header class="os-header"></header><div class="desk-outlet"></div></div>`;
    const frame = root.firstElementChild;
    const header = frame.firstElementChild, outlet = frame.querySelector('.desk-outlet'), positions = new Map();
    const positionKey = `kaushos.scroll.${document.documentElement?.dataset?.app || 'kaushos'}.desktop`;
    try {
        for (const [path, top] of JSON.parse(globalThis.sessionStorage?.getItem(positionKey) || '[]'))
            positions.set(path, top);
    }
    catch { }
    const savePosition = () => {
        positions.set(route, frame.classList.contains('desk-pane-frame') ? 0 : frame.scrollTop);
        try {
            globalThis.sessionStorage?.setItem(positionKey, JSON.stringify([...positions].slice(-50)));
        }
        catch { }
    };
    const layout = () => {
        frame.classList.toggle('desk-company', appFor(globalThis.companyDemoLocation.pathname).id === 'company');
        const child = outlet.firstElementChild;
        frame.classList.toggle('desk-settings', !!child?.matches('.k-settings-viewport'));
        outlet.classList.toggle('desk-contained', !!child?.matches('.shell, .ml, .pc-room'));
        const internal = !!child?.matches('.ca-app, .inbox.desk, .mail-room, .k-settings-viewport');
        outlet.classList.toggle('desk-internal', internal);
        const paneFrame = !!child?.matches('.mail-room');
        frame.classList.toggle('desk-pane-frame', paneFrame);
        markPaneFrame(paneFrame);
        syncFrameMarks();
        if (paneFrame)
            frame.scrollTop = 0;
        queueDock();
    };
    const layoutObserver = new MutationObserver(layout);
    layoutObserver.observe(outlet, { childList: true });
    let sides = [], dockQueued = 0;
    const undock = () => {
        for (const side of sides) {
            side.removeAttribute('data-desk-lift');
            for (const prop of ['--desk-lift', '--desk-back-room'])
                side.style.removeProperty(prop);
        }
        sides = [];
        if (frame.classList.contains('desk-side'))
            frame.classList.remove('desk-side');
        frame.style.removeProperty('--desk-side-w');
    };
    const dock = () => {
        dockQueued = 0;
        if (!document.body?.classList)
            return;
        if (document.body.classList.contains('ph') || frame.classList.contains('desk-company') && !frame.classList.contains('desk-settings') || !header.offsetHeight) {
            undock();
            return;
        }
        const box = frame.getBoundingClientRect();
        const first = [...outlet.querySelectorAll('.k-side, .k-settings-sections')].find(el => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.width < box.width / 2 && Math.abs(r.left - box.left) < 1;
        }) || null;
        const next = first ? [first] : [];
        let edge = first?.getBoundingClientRect().right;
        for (let sibling = first?.nextElementSibling; sibling?.matches('.k-side'); sibling = sibling.nextElementSibling) {
            const r = sibling.getBoundingClientRect();
            if (!r.width || Math.abs(r.left - edge) >= 1)
                break;
            next.push(sibling);
            edge = r.right;
        }
        if (next.length !== sides.length || next.some((el, i) => el !== sides[i]))
            undock();
        if (!next.length)
            return;
        sides = next;
        const moving = new Set();
        for (const side of sides)
            for (let e = side; e && e !== frame; e = e.parentElement)
                for (const a of e.getAnimations?.() || [])
                    if (a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming?.().endTime))
                        moving.add(a.finished);
        if (moving.size) {
            Promise.allSettled(moving).then(queueDock);
            return;
        }
        for (const [index, side] of sides.entries())
            if (frame.scrollTop === 0 || !side.hasAttribute('data-desk-lift')) {
                const top = box.top + (parseFloat(getComputedStyle(frame).paddingTop) || 0);
                const lift = Math.max(0, Math.round(side.getBoundingClientRect().top - top + (parseFloat(side.style.getPropertyValue('--desk-lift')) || 0)));
                const back = index === 0 && !side.closest('.mail-room') ? header.querySelector('[data-os-back]:not([hidden]), [data-app-back]:not([hidden]), .app-identity:not([hidden])') : null, rect = side.getBoundingClientRect();
                const room = back ? Math.max(0, Math.round(back.getBoundingClientRect().right + 8 - rect.left - (parseFloat(getComputedStyle(side).paddingLeft) || 0))) : 0;
                if (side.style.getPropertyValue('--desk-lift') !== `${lift}px`)
                    side.style.setProperty('--desk-lift', `${lift}px`);
                if (side.style.getPropertyValue('--desk-back-room') !== `${room}px`)
                    side.style.setProperty('--desk-back-room', `${room}px`);
                if (!side.hasAttribute('data-desk-lift'))
                    side.setAttribute('data-desk-lift', '');
            }
        const width = `${Math.round(sides.at(-1).getBoundingClientRect().right - box.left)}px`;
        if (frame.style.getPropertyValue('--desk-side-w') !== width)
            frame.style.setProperty('--desk-side-w', width);
        if (!frame.classList.contains('desk-side'))
            frame.classList.add('desk-side');
    };
    const queueDock = () => { if (!dockQueued)
        dockQueued = requestAnimationFrame(dock); };
    const dockObserver = new MutationObserver(() => { if (!frame.classList.contains('desk-company') || frame.classList.contains('desk-settings'))
        queueDock(); });
    dockObserver.observe(outlet, { childList: true, subtree: true });
    globalThis.addEventListener?.('resize', queueDock);
    let route = globalThis.companyDemoLocation.pathname, restoring = false, observer = null, timer = null;
    const stopRestore = () => { restoring = false; observer?.disconnect(); observer = null; clearTimeout(timer); };
    const offBefore = onRoute(() => { savePosition(); stopRestore(); }, { before: true });
    globalThis.addEventListener?.('pagehide', savePosition);
    frame.addEventListener('scroll', () => { if (!restoring)
        positions.set(route, frame.scrollTop); }, { passive: true });
    for (const event of ['wheel', 'touchstart', 'keydown'])
        frame.addEventListener(event, stopRestore, { passive: true });
    const offScroll = onRoute(path => {
        const priorTop = positions.get(route) || 0;
        stopRestore();
        route = path;
        layout();
        const top = frame.classList.contains('desk-pane-frame') ? 0 : positions.get(path) || 0;
        if (!top) {
            if (priorTop)
                frame.scrollTop = 0;
            return;
        }
        restoring = true;
        const restore = () => {
            if (!restoring)
                return;
            frame.scrollTop = top;
            if (frame.scrollHeight - frame.clientHeight >= top)
                stopRestore();
        };
        observer = new MutationObserver(restore);
        observer.observe(outlet, { childList: true, subtree: true });
        timer = setTimeout(stopRestore, 8000);
        requestAnimationFrame(restore);
    });
    let room = appFor(globalThis.companyDemoLocation.pathname).id;
    const offRoom = onRoute(path => {
        const next = appFor(path).id;
        if (next === room)
            return;
        room = next;
        enterRoom(outlet);
    });
    const off = mountHeader(header);
    return { outlet, unmount() { savePosition(); globalThis.removeEventListener?.('pagehide', savePosition); off(); offBefore(); offScroll(); offRoom(); stopRestore(); layoutObserver.disconnect(); dockObserver.disconnect(); globalThis.removeEventListener?.('resize', queueDock); if (dockQueued)
            globalThis.cancelAnimationFrame?.(dockQueued); dockQueued = 0; if (document.body?.classList)
            undock(); markPaneFrame(false); } };
}
