const FOLLOW_MS = 800, FOLLOW_PX = 80, JUMP_PX = 60, GLIDE_MS = 280;
const TEST_KEY = 'kos.keyboard-test', RISE_KEY = 'kos.keyboard-rise';
const OPEN_PATH = [[0, 0], [17, .17], [34, .34], [51, .48], [68, .61], [85, .71], [102, .8], [119, .87], [136, .92], [153, .97], [190, 1]];
const CLOSE_PATH = [[0, 0], [17, .15], [34, .27], [51, .4], [68, .55], [85, .67], [102, .81], [119, .91], [136, 1]];
const FREEZE_GAP_MS = 40, OPEN_WAIT_MS = 160, CLOSE_WAIT_MS = 90, OPEN_HEAD_START_MS = 17;
const HOLD_WAIT_MS = 900, TAP_SLOP_PX = 14, LONG_PRESS_MS = 700, SAME_KEYBOARD = ['autocapitalize', 'autocorrect', 'spellcheck', 'enterkeyhint', 'inputmode'];
const stored = key => { try {
    return globalThis.localStorage?.getItem(key) || '';
}
catch {
    return '';
} };
const keep = (key, value) => { try {
    if (value)
        globalThis.localStorage.setItem(key, value);
    else
        globalThis.localStorage.removeItem(key);
}
catch { } };
export const keyboardTest = () => stored(TEST_KEY) === 'old' ? 'old' : 'new';
export const setKeyboardTest = mode => keep(TEST_KEY, mode === 'old' ? 'old' : '');
const FOOT = '.ca-chat .ca-foot, .ph-chat .chat-foot', LOG = '.ca-chat .ca-log, .ph-chat .chat-log';
const FIELD = 'textarea, input, [contenteditable="true"]';
let owner = null;
function start() {
    const vv = window.visualViewport, body = document.body, users = new Set();
    let was = false, frame = 0, until = 0, seen = '', rideAnims = [], riding = null, rideTimer = 0, restBottom = 0, touch = null, held = null, holdTimer = 0, standIn = null;
    if (['tap', 'snap', 'now'].includes(stored(TEST_KEY)))
        keep(TEST_KEY, '');
    const wide = () => !body.classList.contains('ph');
    const read = () => {
        const full = Math.max(window.innerHeight, document.documentElement.clientHeight);
        const open = vv ? vv.scale < 1.01 && full - vv.height > (wide() ? 40 : 80) : false;
        return { full, open, height: open ? Math.max(0, Math.round(full - vv.height)) : 0 };
    };
    const logs = () => [...(document.querySelectorAll?.(LOG) || [])];
    const atEnd = () => logs().filter(log => log.scrollHeight - log.scrollTop - log.clientHeight <= FOLLOW_PX);
    const toEnd = list => { for (const log of list)
        log.scrollTop = log.scrollHeight; };
    const apply = (open, height, full) => {
        const ends = open === was ? [] : atEnd();
        body.classList.toggle('ph-kb', open);
        body.style.setProperty('--vvt', `${vv ? vv.offsetTop : 0}px`);
        if (open && !wide())
            body.style.setProperty('--vvh', `${vv ? vv.height : full}px`);
        else
            body.style.removeProperty('--vvh');
        if (open && wide())
            body.style.setProperty('--kbh', `${height}px`);
        else
            body.style.removeProperty('--kbh');
        if (open && (window.scrollY || vv?.offsetTop))
            window.scrollTo(0, 0);
        toEnd(ends);
        was = open;
        for (const user of users)
            user();
    };
    const foot = () => document.querySelector?.(FOOT);
    const still = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const rise = () => (still() ? 0 : Number(stored(RISE_KEY)));
    const move = (path, from, to, fill) => {
        const total = path.at(-1)[0], frames = path.map(([ms, part]) => ({ offset: ms / total, transform: `translateY(${Math.round(from + (to - from) * part)}px)` }));
        return [foot(), ...logs()].map(node => node?.animate?.(frames, { duration: total, easing: 'linear', ...(fill ? { fill: 'forwards' } : {}) })).filter(Boolean);
    };
    const stopRide = () => { clearTimeout(rideTimer); riding = null; for (const anim of rideAnims)
        anim.cancel?.(); rideAnims = []; };
    const startOpen = () => {
        const by = rise();
        if (!by || riding || rideAnims.length || !foot()?.animate)
            return;
        riding = 'open';
        rideAnims = move(OPEN_PATH, 0, -by, true);
        for (const anim of rideAnims)
            anim.currentTime = OPEN_HEAD_START_MS;
        rideTimer = setTimeout(() => { riding = null; if (read().open)
            settle(); }, OPEN_PATH.at(-1)[0] - OPEN_HEAD_START_MS);
    };
    const startClose = () => {
        const by = rise(), { full } = read();
        if (!by || !was || riding || !foot()?.animate)
            return;
        apply(false, 0, full);
        riding = 'close';
        rideAnims = move(CLOSE_PATH, -by, 0, true);
        rideTimer = setTimeout(() => { stopRide(); seen = ''; fit(); }, CLOSE_PATH.at(-1)[0]);
    };
    const afterFreeze = (wanted, go, limit) => {
        const begun = globalThis.performance.now();
        let last = begun;
        const step = () => {
            const at = globalThis.performance.now(), gap = at - last;
            last = at;
            if (!wanted())
                return;
            if (gap > FREEZE_GAP_MS || at - begun > limit)
                go();
            else
                requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    };
    const watch = ms => { until = globalThis.performance.now() + ms; if (!frame)
        frame = requestAnimationFrame(tick); };
    const letGo = () => { if (!held)
        return; held = null; clearTimeout(holdTimer); stopRide(); };
    const standInFor = field => {
        if (!standIn?.isConnected) {
            standIn = document.createElement('textarea');
            standIn.className = 'kb-stand-in';
            standIn.rows = 1;
            standIn.tabIndex = -1;
            standIn.setAttribute('aria-hidden', 'true');
            standIn.addEventListener('blur', letGo);
            body.append(standIn);
        }
        for (const name of SAME_KEYBOARD) {
            const value = field.getAttribute?.(name);
            if (value === null || value === undefined)
                standIn.removeAttribute?.(name);
            else
                standIn.setAttribute(name, value);
        }
        return standIn;
    };
    const handOver = () => {
        const field = held;
        if (!field)
            return;
        held = null;
        clearTimeout(holdTimer);
        const typed = standIn.value;
        standIn.value = '';
        field.focus({ preventScroll: true });
        if (typed) {
            field.value += typed;
            field.dispatchEvent(new Event('input', { bubbles: true }));
        }
    };
    const pressed = event => { const point = event.touches?.[0]; touch = point ? { x: point.clientX, y: point.clientY, at: globalThis.performance.now(), moved: false } : null; };
    const dragged = event => { const point = event.touches?.[0]; if (touch && point && Math.hypot(point.clientX - touch.x, point.clientY - touch.y) > TAP_SLOP_PX)
        touch.moved = true; };
    const take = event => {
        const press = touch, target = event.target;
        touch = null;
        if (!target?.closest?.(FOOT))
            return;
        const field = target.closest(FIELD) ?? (target.closest('button, a, label, summary') ? null : target.closest('.k-composer')?.querySelector?.('textarea'));
        const missed = keyboardTest() === 'old' ? 'old' : wide() ? 'wide' : was ? 'open' : held ? 'held' : !press ? 'no-press' : press.moved ? 'moved' : !event.cancelable ? 'not-cancelable' : !field ? 'no-field'
            : !('value' in field) ? 'no-value' : document.activeElement === field ? 'focused' : field.disabled || field.readOnly ? 'locked' : globalThis.performance.now() - press.at > LONG_PRESS_MS ? 'long-press' : '';
        globalThis.__kbTap = missed || 'taken';
        if (missed)
            return;
        const stand = standInFor(field);
        event.preventDefault();
        stand.focus({ preventScroll: true });
        if (document.activeElement !== stand)
            return void field.focus();
        held = field;
        holdTimer = setTimeout(() => { handOver(); settle(); }, HOLD_WAIT_MS);
        watch(HOLD_WAIT_MS);
        afterFreeze(() => !!held && !riding && !rideAnims.length, startOpen, OPEN_WAIT_MS);
    };
    const settle = () => {
        if (riding === 'close')
            return;
        const { open, height, full } = read();
        if (open && held && !riding)
            startOpen();
        if (open && riding === 'open')
            return;
        const box = foot(), before = box?.getBoundingClientRect().bottom, mode = keyboardTest(), wasOpen = was;
        apply(open, height, full);
        stopRide();
        if (open)
            handOver();
        const bottom = box?.getBoundingClientRect().bottom;
        if (!open)
            restBottom = bottom || restBottom;
        else if (mode === 'new' && !wasOpen && restBottom > bottom)
            keep(RISE_KEY, String(Math.round(restBottom - bottom)));
        const by = box ? before - bottom : 0;
        if (Math.abs(by) <= JUMP_PX || !box.animate || still())
            return;
        if (mode === 'new' && !wide())
            return void move(by > 0 ? OPEN_PATH : CLOSE_PATH, by, 0, false);
        box.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: GLIDE_MS, easing: 'cubic-bezier(.2,.8,.2,1)' });
    };
    const fit = () => {
        const now = `${vv?.height}|${vv?.offsetTop}|${vv?.scale}`;
        if (now === seen)
            return;
        seen = now;
        settle();
    };
    const tick = () => {
        frame = 0;
        fit();
        if (globalThis.performance.now() < until)
            frame = requestAnimationFrame(tick);
    };
    const follow = event => {
        if (!event.target?.closest?.(FIELD) || !event.target.closest(FOOT))
            return;
        watch(FOLLOW_MS);
        if (event.type === 'focusout' && keyboardTest() === 'new' && !wide() && !event.relatedTarget?.closest?.(FIELD))
            afterFreeze(() => was && !riding && !document.activeElement?.closest?.(FIELD), startClose, CLOSE_WAIT_MS);
    };
    vv?.addEventListener('resize', fit);
    vv?.addEventListener('scroll', fit);
    document.addEventListener?.('focusin', follow);
    document.addEventListener?.('focusout', follow);
    document.addEventListener?.('touchstart', pressed, { passive: true });
    document.addEventListener?.('touchmove', dragged, { passive: true });
    document.addEventListener?.('touchend', take, { passive: false });
    return {
        users, settle,
        stop() {
            if (frame)
                cancelAnimationFrame(frame);
            vv?.removeEventListener('resize', fit);
            vv?.removeEventListener('scroll', fit);
            document.removeEventListener?.('focusin', follow);
            document.removeEventListener?.('focusout', follow);
            document.removeEventListener?.('touchstart', pressed);
            document.removeEventListener?.('touchmove', dragged);
            document.removeEventListener?.('touchend', take);
            handOver();
            standIn?.remove?.();
            standIn = null;
            stopRide();
            body.classList.remove('ph-kb');
            body.style.removeProperty('--vvt');
            body.style.removeProperty('--vvh');
            body.style.removeProperty('--kbh');
        },
    };
}
export function keyboardFit(after = () => { }, { view = true } = {}) {
    const body = document.body;
    if (view)
        body.dataset.view = 'chat';
    owner ||= start();
    owner.users.add(after);
    owner.settle();
    return () => {
        owner?.users.delete(after);
        if (owner && !owner.users.size) {
            owner.stop();
            owner = null;
        }
        if (view)
            delete body.dataset.view;
    };
}
