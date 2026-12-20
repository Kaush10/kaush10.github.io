import { haptic } from '../haptic.js';
import { layoutState } from '../layout-state.js';
import { esc } from '../ui.js';
import { mountSystemHeader } from '../system-header.js';
import { goBack } from '../router.js';
import { backTarget } from './back-target.js';
import { companyBase, companyParent } from '../company-navigation.js';
import { keyboardFit } from './chatfit.js';
import { appFor } from '../app-catalog.js';
import { syncFrameMarks } from '../frame-marks.js';
import { companyBarTitle } from '../company-navigation.js';
import { enterRoom, tokens } from '../motion.js';
const CORP_WORDS = { people: 'Agents', history: 'Runs', work: 'Work', now: 'Now', releases: 'Releases' };
export const backWord = (path = '/') => {
    const p = path.replace(/\/+$/, '') || '/';
    if (p === '/')
        return 'Home';
    const corp = /^\/apps\/company(?:\/(people|history|work|now|releases))?$/.exec(p);
    if (corp)
        return CORP_WORDS[corp[1] || 'people'];
    return companyBarTitle(p) || appFor(p).name || '';
};
const spring = () => getComputedStyle(document.documentElement).getPropertyValue('--k-spring').trim() || 'cubic-bezier(0.32, 0.72, 0, 1)';
const MS = 300;
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export async function finishTransition(animation, timeout) {
    let timer;
    try {
        await Promise.race([animation.finished.catch(() => { }), new Promise(resolve => { timer = setTimeout(resolve, timeout); })]);
    }
    finally {
        clearTimeout(timer);
        animation.cancel();
    }
}
export const TAB_ROOTS = ['/', '/jane', '/company', '/apps/company', '/apps/company/people', '/apps/company/history', '/apps/company/work', '/apps/company/now', '/apps/company/releases', '/games', '/more'];
const corpPlace = (p) => /^\/apps\/company(?:\/(?:people|history|work|now|releases))?$/.test(p);
export const depthOf = (p) => {
    const path = p.length > 1 ? p.replace(/\/$/, '') : p;
    if (TAB_ROOTS.includes(path) || /^\/chat(\/|$)/.test(path))
        return 0;
    if (companyParent(path) !== null) {
        let depth = 0, parent = path;
        while (parent !== '/' && !companyBase(parent) && !corpPlace(parent)) {
            depth++;
            parent = companyParent(parent);
        }
        return depth;
    }
    if (/^\/inbox\/./.test(path))
        return 2;
    return 1 + Math.max(0, path.split('/').filter(Boolean).length - 2);
};
export function createStack(host, { mountHeader = mountSystemHeader, getDepth = depthOf } = {}) {
    let cur = null;
    let keyboard = false;
    const stopKeyboard = keyboardFit(() => {
        const open = document.body.classList.contains('ph-kb');
        if (open && !keyboard) {
            const field = document.activeElement;
            if (field && host.contains(field))
                requestAnimationFrame(() => field.scrollIntoView?.({ block: 'nearest' }));
        }
        keyboard = open;
    }, { view: false });
    const positions = new Map();
    const positionKey = `kaushos.scroll.${document.documentElement?.dataset?.app || 'kaushos'}.phone`;
    try {
        for (const [path, top] of JSON.parse(globalThis.sessionStorage?.getItem(positionKey) || '[]'))
            positions.set(path, top);
    }
    catch { }
    const savePosition = () => {
        if (cur)
            positions.set(cur.path, cur.scroll.scrollTop);
        try {
            globalThis.sessionStorage?.setItem(positionKey, JSON.stringify([...positions].slice(-50)));
        }
        catch { }
    };
    globalThis.addEventListener?.('pagehide', savePosition);
    let swiped = false;
    const old = [];
    const anim = (el, frames, ms = MS) => {
        if (reduce())
            return Promise.resolve();
        const a = el.animate(frames, { duration: ms, easing: spring(), fill: 'both' });
        return finishTransition(a, ms + 150);
    };
    function build(depth) {
        const el = document.createElement('div');
        el.className = depth ? 'ph-screen' : 'ph-screen ph-root';
        el.innerHTML = '<header class="os-header"></header><div class="ph-scroll"><div class="ph-view"></div></div><div class="ph-ptr" aria-hidden="true"><span></span></div>';
        const bar = el.querySelector('.os-header');
        const head = globalThis.ResizeObserver ? new ResizeObserver(() => el.style.setProperty('--ph-head', `${bar.offsetHeight}px`)) : null;
        head?.observe(bar);
        return { el, view: el.querySelector('.ph-view'), scroll: el.querySelector('.ph-scroll'), bar, title: '', stopHead: () => head?.disconnect() };
    }
    function pullToRefresh(s, refresh) {
        const ind = s.el.querySelector('.ph-ptr');
        let y0 = null;
        let armed = false;
        const innerScroll = (t) => {
            for (let n = t instanceof Element ? t : null; n && n !== s.scroll; n = n.parentElement) {
                if (/auto|scroll/.test(getComputedStyle(n).overflowY))
                    return true;
            }
            return false;
        };
        s.scroll.addEventListener('touchstart', (e) => {
            const chat = ['chat', 'person', 'focus'].includes(document.body.dataset.view);
            y0 = s.scroll.scrollTop <= 0 && !chat && !innerScroll(e.target) && !document.body.classList.contains('ph-sheet-open') ? e.touches[0].clientY : null;
            armed = false;
        }, { passive: true });
        s.scroll.addEventListener('touchmove', (e) => {
            if (y0 == null)
                return;
            const dy = e.touches[0].clientY - y0;
            if (dy <= 0 || s.scroll.scrollTop > 0)
                return;
            const pull = Math.min(110, dy * 0.5);
            ind.style.transition = 'none';
            ind.style.transform = `translateY(${pull}px)`;
            ind.style.opacity = String(Math.min(1, pull / 60));
            ind.firstElementChild.style.transform = `rotate(${pull * 4}deg)`;
            const now = pull >= 64;
            if (now && !armed)
                haptic.effect('refresh-threshold', e);
            armed = now;
        }, { passive: true });
        const end = () => {
            if (y0 == null)
                return;
            y0 = null;
            ind.style.transition = `transform 300ms ${spring()}, opacity 200ms var(--k-ease)`;
            if (armed) {
                ind.classList.add('spin');
                ind.style.transform = 'translateY(56px)';
                Promise.resolve(refresh()).finally(() => setTimeout(() => {
                    ind.classList.remove('spin');
                    ind.style.transform = '';
                    ind.style.opacity = '0';
                }, 450));
            }
            else {
                ind.style.transform = '';
                ind.style.opacity = '0';
            }
        };
        s.scroll.addEventListener('touchend', end);
        s.scroll.addEventListener('touchcancel', end);
    }
    function edgeSwipe() {
        let t = null;
        host.addEventListener('touchstart', (e) => {
            const x = e.touches[0].clientX;
            if (!cur || cur.depth < 1 || x > 22 || document.body.classList.contains('ph-sheet-open'))
                return;
            t = { x, y: e.touches[0].clientY, dx: 0, live: false, last: e.timeStamp, v: 0 };
        }, { passive: true });
        host.addEventListener('touchmove', (e) => {
            if (!t)
                return;
            const dx = e.touches[0].clientX - t.x;
            const dy = e.touches[0].clientY - t.y;
            if (!t.live) {
                if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8)
                    return void (t = null);
                if (dx > 8)
                    t.live = true;
                else
                    return;
            }
            if (e.cancelable)
                e.preventDefault();
            t.v = (dx - t.dx) / Math.max(1, e.timeStamp - t.last);
            t.dx = dx;
            t.last = e.timeStamp;
            cur.el.style.transition = 'none';
            cur.el.style.transform = `translateX(${Math.max(0, dx)}px)`;
            host.style.setProperty('--ph-under', String(Math.min(1, dx / innerWidth)));
        }, { passive: false });
        const end = () => {
            if (!t?.live)
                return void (t = null);
            const done = t.dx > innerWidth * 0.35 || t.v > 0.6;
            const screen = cur;
            const el = screen.el;
            t = null;
            host.style.setProperty('--ph-under', '0');
            if (done) {
                swiped = true;
                el.style.transition = `transform 240ms ${spring()}`;
                el.style.transform = 'translateX(100%)';
                setTimeout(() => { if (cur === screen)
                    goBack(backTarget(screen.path));
                else
                    swiped = false; }, 120);
            }
            else {
                el.style.transition = `transform 260ms ${spring()}`;
                el.style.transform = '';
            }
        };
        host.addEventListener('touchend', end);
        host.addEventListener('touchcancel', end);
    }
    edgeSwipe();
    function show(mount, params, path = globalThis.companyDemoLocation.pathname) {
        const depth = getDepth(path);
        const prev = cur;
        const owner = appFor(path).id;
        const reuse = prev && prev.depth === depth && appFor(prev.path).id === owner && !['jane', 'money'].includes(owner);
        const s = reuse ? prev : build(depth);
        if (!reuse)
            prev?.stopPane?.();
        s.depth = depth;
        s.path = path;
        if (old.length) {
            for (const o of old.splice(0))
                o.remove();
            syncFrameMarks();
        }
        if (!reuse) {
            host.append(s.el);
            const stopHeader = mountHeader(s.bar);
            const scrolled = () => { const on = s.scroll.scrollTop > 28; if (on !== s.el.hasAttribute('data-scrolled'))
                s.el.toggleAttribute('data-scrolled', on); };
            s.scroll.addEventListener('scroll', scrolled, { passive: true });
            let stopped = false;
            s.stopPane = () => { if (stopped)
                return; stopped = true; stopHeader(); s.stopHead(); s.scroll.removeEventListener('scroll', scrolled); };
            pullToRefresh(s, () => s.refresh?.());
        }
        cur = s;
        s.unmount = mount(s.view, params) || null;
        let pageCleanup = s.unmount, disposed = false;
        let chatOpen = false, offChatLayout = () => { };
        const chatLayout = () => {
            const next = !!s.view.querySelector('.ph-chat, .ca-chat.ph');
            if (next === chatOpen)
                return;
            offChatLayout();
            chatOpen = next;
            offChatLayout = next ? layoutState([s.el, host.closest('.ph-app')], 'ph-chat-screen') : () => { };
        };
        const chatLayoutObserver = new MutationObserver(chatLayout);
        chatLayoutObserver.observe(s.view, { childList: true });
        chatLayout();
        let restoreObserver = null, restoreTimer = null, restoring = true;
        const savedTop = positions.get(path) || 0;
        if (!savedTop)
            s.scroll.scrollTop = 0;
        const stopRestore = () => { restoring = false; restoreObserver?.disconnect(); restoreObserver = null; clearTimeout(restoreTimer); };
        if (savedTop > 0) {
            const restore = () => {
                if (!restoring)
                    return;
                if (s.scroll.scrollHeight - s.scroll.clientHeight >= savedTop) {
                    s.scroll.scrollTop = savedTop;
                    stopRestore();
                }
            };
            restoreObserver = new MutationObserver(restore);
            restoreObserver.observe(s.view, { childList: true, subtree: true });
            restoreTimer = setTimeout(stopRestore, 8000);
            requestAnimationFrame(restore);
            for (const event of ['touchstart', 'wheel', 'keydown'])
                s.el.addEventListener(event, stopRestore, { once: true, passive: true });
        }
        s.refresh = () => {
            pageCleanup?.();
            s.view.replaceChildren();
            pageCleanup = s.unmount = mount(s.view, params) || null;
            return new Promise((r) => setTimeout(r, 350));
        };
        const dir = !prev || swiped ? 'none' : depth > prev.depth ? 'push' : depth < prev.depth ? 'pop' : 'tab';
        if (dir === 'push' && !reuse) {
            const label = s.bar.querySelector('[data-os-back-label]');
            if (label) {
                const word = backWord(prev.path);
                label.textContent = word === companyBarTitle(path) ? '' : word.length > 14 ? 'Back' : word;
            }
        }
        swiped = false;
        if (prev && !reuse) {
            old.push(prev.el);
            prev.el.style.pointerEvents = 'none';
            prev.el.setAttribute('inert', '');
            const gone = () => {
                prev.el.remove();
                const i = old.indexOf(prev.el);
                if (i >= 0)
                    old.splice(i, 1);
                syncFrameMarks();
            };
            if (dir === 'push' || dir === 'pop') {
                s.el.style.zIndex = '1';
                prev.el.style.zIndex = '0';
                const rise = enterRoom(s.el);
                if (rise)
                    finishTransition(rise, (tokens(s.el, 'room').dur || 360) + 150);
                anim(prev.el, [{ opacity: 1 }, { opacity: 0 }], 160).then(gone);
            }
            else if (dir === 'tab') {
                anim(s.el, [{ opacity: 0 }, { opacity: 1 }], 160);
                setTimeout(gone, reduce() ? 0 : 170);
            }
            else
                gone();
        }
        const stopPage = () => {
            if (disposed)
                return;
            disposed = true;
            savePosition();
            positions.set(path, s.scroll.scrollTop);
            stopRestore();
            for (const event of ['touchstart', 'wheel', 'keydown'])
                s.el.removeEventListener(event, stopRestore);
            pageCleanup?.();
            pageCleanup = null;
            chatLayoutObserver.disconnect();
            offChatLayout();
        };
        s.stopPage = stopPage;
        return stopPage;
    }
    return { show, destroy() { savePosition(); cur?.stopPage?.(); cur?.stopPane?.(); cur?.el.remove(); cur = null; for (const el of old.splice(0))
            el.remove(); stopKeyboard(); globalThis.removeEventListener?.('pagehide', savePosition); }, get current() { return cur; } };
}
let openSwipeRow = null;
export function swipeRow(row, actions, { fullSwipe = null, rightSwipe = null, label = 'item', glass = false, armFraction = .68 } = {}) {
    const content = row.firstElementChild;
    if (!content || row.classList.contains('ph-swipe'))
        return;
    const wrap = document.createElement('div');
    wrap.className = 'ph-swipe-main';
    const tray = document.createElement('div');
    tray.className = 'ph-swipe-actions';
    tray.setAttribute('role', 'group');
    tray.setAttribute('aria-label', `Actions for ${label}`);
    tray.innerHTML = actions.map((a, i) => `<button type="button" class="ph-swipe-btn ${a.tone || 'plain'}" data-i="${i}">${a.icon || ''}<span>${esc(a.label)}</span></button>`).join('');
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'k-icon-btn ph-swipe-toggle';
    toggle.setAttribute('aria-label', `Actions for ${label}`);
    toggle.innerHTML = '<span aria-hidden="true">•••</span>';
    row.classList.add('ph-swipe');
    row.classList.toggle('k-swipe-glass', glass);
    wrap.append(content, toggle);
    row.append(tray, wrap);
    const rightTray = rightSwipe ? document.createElement('div') : null;
    if (rightTray) {
        rightTray.className = 'ph-swipe-right';
        rightTray.setAttribute('role', 'group');
        rightTray.setAttribute('aria-label', `Actions for ${label}`);
        rightTray.innerHTML = `<button type="button" class="ph-swipe-btn ${esc(rightSwipe.tone || 'plain')}">${rightSwipe.icon || ''}<span>${esc(rightSwipe.label)}</span></button>`;
        row.prepend(rightTray);
    }
    let x = 0, start = null, suppressUntil = 0, busy = false, armed = false;
    const buttons = [...tray.querySelectorAll('button')];
    const width = (direction = -1) => direction > 0 ? rightTray?.offsetWidth || 0 : tray.offsetWidth;
    const set = (value, animate = false) => {
        x = value;
        wrap.style.transition = animate && !reduce() ? `transform 260ms ${spring()}` : 'none';
        wrap.style.transform = `translateX(${value}px)`;
        const showing = value < -2;
        row.toggleAttribute('data-swipe-open', showing);
        row.toggleAttribute('data-swipe-right-open', value > 2);
        tray.inert = !showing;
        tray.setAttribute('aria-hidden', String(!showing));
        if (rightTray) {
            rightTray.inert = value <= 2;
            rightTray.setAttribute('aria-hidden', String(value <= 2));
        }
        toggle.setAttribute('aria-expanded', String(Math.abs(value) > 2));
    };
    const arm = value => {
        armed = value;
        row.toggleAttribute('data-swipe-full', value);
    };
    const close = () => { arm(false); set(0, true); if (openSwipeRow === controller)
        openSwipeRow = null; };
    const reveal = (focus = false, direction = -1) => {
        if (openSwipeRow && openSwipeRow !== controller)
            openSwipeRow.close();
        openSwipeRow = controller;
        arm(false);
        set(direction * width(direction), true);
        if (focus)
            (direction > 0 ? rightTray?.querySelector('button') : buttons[0])?.focus({ preventScroll: true });
    };
    const runAction = async (action) => {
        if (busy || !action)
            return;
        busy = true;
        close();
        buttons.forEach(button => { button.disabled = true; });
        toggle.disabled = true;
        try {
            await action.run(row);
        }
        finally {
            busy = false;
            buttons.forEach(button => { button.disabled = false; });
            toggle.disabled = false;
        }
    };
    const run = index => runAction(actions[index]);
    let wheelTimer = null;
    const travel = next => {
        const right = next > 0, distance = Math.abs(next), size = row.getBoundingClientRect().width;
        if (right && !rightSwipe) {
            set(0);
            return;
        }
        arm((right ? !!rightSwipe : fullSwipe !== null) && distance >= Math.max(144, size * armFraction));
        const limit = size * .92, soft = distance > limit ? limit + (distance - limit) * .3 : distance;
        set((right ? 1 : -1) * Math.min(size, soft));
    };
    const finish = () => {
        suppressUntil = Date.now() + 500;
        const commit = armed, direction = x > 0 ? 1 : -1;
        arm(false);
        if (commit) {
            void (direction > 0 ? runAction(rightSwipe) : run(fullSwipe));
            return;
        }
        if (Math.abs(x) > width(direction) * .4)
            reveal(false, direction);
        else
            close();
    };
    const controller = { close, destroy() { clearTimeout(wheelTimer); if (openSwipeRow === controller)
            openSwipeRow = null; } };
    set(0);
    wrap.addEventListener('touchstart', e => {
        suppressUntil = 0;
        if (busy || e.touches.length !== 1 || e.target.closest('button')) {
            start = null;
            return;
        }
        start = { x: e.touches[0].clientX, y: e.touches[0].clientY, base: x, live: false };
    }, { passive: true });
    wrap.addEventListener('touchmove', e => {
        if (!start)
            return;
        if (e.touches.length !== 1) {
            start = null;
            close();
            return;
        }
        const dx = e.touches[0].clientX - start.x, dy = e.touches[0].clientY - start.y;
        if (!start.live) {
            if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) {
                start = null;
                return;
            }
            if (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(dy) * 1.2)
                return;
            if (start.base === 0 && dx > 0 && !rightSwipe) {
                start = null;
                return;
            }
            start.live = true;
            if (openSwipeRow && openSwipeRow !== controller)
                openSwipeRow.close();
            openSwipeRow = controller;
        }
        if (e.cancelable)
            e.preventDefault();
        travel(start.base + dx);
    }, { passive: false });
    wrap.addEventListener('touchend', e => {
        if (!start?.live) {
            start = null;
            return;
        }
        if (e.cancelable)
            e.preventDefault();
        start = null;
        finish();
    }, { passive: false });
    wrap.addEventListener('touchcancel', () => {
        const previous = start?.base || 0;
        start = null;
        suppressUntil = Date.now() + 500;
        arm(false);
        if (previous !== 0)
            reveal(false, previous > 0 ? 1 : -1);
        else
            close();
    });
    if (glass) {
        let pointer = null;
        wrap.addEventListener('pointerdown', e => {
            if (e.pointerType === 'touch' || e.button !== 0 || busy || e.target.closest('button,input,textarea'))
                return;
            suppressUntil = 0;
            pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, base: x, live: false };
        });
        wrap.addEventListener('pointermove', e => {
            if (!pointer || pointer.id !== e.pointerId)
                return;
            const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
            if (!pointer.live) {
                if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) {
                    pointer = null;
                    return;
                }
                if (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(dy) * 1.2)
                    return;
                if (pointer.base === 0 && dx > 0 && !rightSwipe) {
                    pointer = null;
                    return;
                }
                pointer.live = true;
                wrap.setPointerCapture(e.pointerId);
                if (openSwipeRow && openSwipeRow !== controller)
                    openSwipeRow.close();
                openSwipeRow = controller;
            }
            e.preventDefault();
            travel(pointer.base + dx);
        });
        wrap.addEventListener('pointerup', e => { if (pointer?.id !== e.pointerId)
            return; const live = pointer.live; pointer = null; if (live) {
            e.preventDefault();
            finish();
        } });
        wrap.addEventListener('pointercancel', () => { if (pointer?.live)
            close(); pointer = null; });
        wrap.addEventListener('dragstart', e => e.preventDefault());
        wrap.addEventListener('wheel', e => {
            if (busy || e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.2 || Math.abs(e.deltaX) < .5)
                return;
            if (e.cancelable)
                e.preventDefault();
            if (openSwipeRow && openSwipeRow !== controller)
                openSwipeRow.close();
            openSwipeRow = controller;
            const factor = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? row.clientWidth : 1;
            travel(x - e.deltaX * factor);
            clearTimeout(wheelTimer);
            wheelTimer = setTimeout(() => { if (row.isConnected)
                finish();
            else
                controller.destroy(); }, 160);
        }, { passive: false });
    }
    tray.addEventListener('touchstart', () => { suppressUntil = 0; }, { passive: true });
    tray.addEventListener('pointerdown', () => { suppressUntil = 0; }, { passive: true });
    row.addEventListener('click', e => {
        if (Date.now() < suppressUntil && e.detail !== 0) {
            e.preventDefault();
            e.stopImmediatePropagation();
            return;
        }
        if (wrap.contains(e.target) && !toggle.contains(e.target) && Math.abs(x) > 2) {
            e.preventDefault();
            e.stopPropagation();
            close();
        }
    }, true);
    tray.addEventListener('click', e => {
        const button = e.target.closest('[data-i]');
        if (!button)
            return;
        e.preventDefault();
        e.stopPropagation();
        void run(Number(button.dataset.i));
    });
    rightTray?.addEventListener('touchstart', () => { suppressUntil = 0; }, { passive: true });
    rightTray?.addEventListener('pointerdown', () => { suppressUntil = 0; }, { passive: true });
    rightTray?.addEventListener('click', e => { if (!e.target.closest('button'))
        return; e.preventDefault(); e.stopPropagation(); void runAction(rightSwipe); });
    toggle.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        if (Math.abs(x) > 2)
            close();
        else
            reveal(true);
    });
    row.addEventListener('keydown', e => {
        if (e.key === 'Escape' || e.key === 'ArrowRight') {
            e.preventDefault();
            close();
            toggle.focus({ preventScroll: true });
        }
        else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            reveal(true);
        }
    });
    return controller;
}
