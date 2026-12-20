export function springEase(stiffness, damping, mass = 1) {
    const dt = 1 / 600;
    let x = 0, v = 0, t = 0;
    const path = [0];
    while (t < 2) {
        v += (-stiffness * (x - 1) - damping * v) / mass * dt;
        x += v * dt;
        t += dt;
        path.push(x);
        if (t > 0.1 && Math.abs(x - 1) < 0.002 && Math.abs(v) < 0.02)
            break;
    }
    const stops = 48, out = [];
    for (let i = 0; i <= stops; i++)
        out.push(+path[Math.round(i / stops * (path.length - 1))].toFixed(3));
    out[out.length - 1] = 1;
    const ms = Math.round(t * 1000);
    const linearOk = typeof CSS === 'undefined' || CSS.supports?.('animation-timing-function', 'linear(0, 1)') !== false;
    return { ease: linearOk ? `linear(${out.join(', ')})` : 'cubic-bezier(0.34, 1.36, 0.64, 1)', ms };
}
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
const SPRING = 'cubic-bezier(0.32, 0.72, 0, 1)';
const GLIDE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const FOCUS = 'cubic-bezier(0.16, 1, 0.3, 1)';
const lively = springEase(220, 20);
const panelSpring = springEase(260, 22);
const bouncy = springEase(240, 17);
export const PATTERNS = [
    { id: 'reorder', name: 'A chat moves to the top', when: 'Someone in Company sends a message and their chat jumps up the list.', variants: [
            { id: 'quick', name: 'Quick settle', says: 'Everything slides to its new place together. Fast and quiet.',
                tokens: { '--k-move-dur': '300ms', '--k-move-ease': EASE, '--k-move-stagger': '0ms', '--k-move-lift': '1' } },
            { id: 'soft', name: 'Soft stagger', rec: true, now: true, says: 'The chat glides up; the rows it passes step down one after another.',
                tokens: { '--k-move-dur': '520ms', '--k-move-ease': GLIDE, '--k-move-stagger': '28ms', '--k-move-lift': '1.02' } },
            { id: 'springy', name: 'Springy', says: 'The chat springs into place with a small overshoot; the rest ripple after it.',
                tokens: { '--k-move-dur': `${lively.ms}ms`, '--k-move-ease': lively.ease, '--k-move-stagger': '22ms', '--k-move-lift': '1.03' } },
        ] },
    { id: 'panel', name: 'A panel opens and closes', when: 'The app drawer or your account panel, from its button in the corner.', variants: [
            { id: 'quick', name: 'Quick fade', says: 'Fades in almost where it sits. Closes the same way.',
                tokens: { '--k-panel-dur': '180ms', '--k-panel-ease': EASE, '--k-panel-scale': '0.98', '--k-panel-drop': '0px', '--k-panel-blur': '0px', '--k-panel-stagger': '0ms' } },
            { id: 'corner', name: 'Grow from the corner', rec: true, now: true, says: 'Grows out of its button and sharpens; the contents follow a beat behind.',
                tokens: { '--k-panel-dur': '240ms', '--k-panel-ease': SPRING, '--k-panel-scale': '0.92', '--k-panel-drop': '-8px', '--k-panel-blur': '4px', '--k-panel-stagger': '16ms' } },
            { id: 'springy', name: 'Springy', says: 'Pops out of its button with a little bounce; the contents cascade in.',
                tokens: { '--k-panel-dur': `${panelSpring.ms}ms`, '--k-panel-ease': panelSpring.ease, '--k-panel-scale': '0.86', '--k-panel-drop': '-12px', '--k-panel-blur': '6px', '--k-panel-stagger': '24ms' } },
        ] },
    { id: 'room', name: 'You go to another room', when: 'Moving between Today, Company, Games and the rest. The room you leave makes way at once.', variants: [
            { id: 'fade', name: 'Quick fade', says: 'The new room fades in where it is.',
                tokens: { '--k-room-dur': '200ms', '--k-room-ease': EASE, '--k-room-rise': '0px', '--k-room-scale': '1', '--k-room-blur': '0px' } },
            { id: 'rise', name: 'Rise', rec: true, now: true, says: 'The new room rises a little as it fades in.',
                tokens: { '--k-room-dur': '360ms', '--k-room-ease': EASE, '--k-room-rise': '10px', '--k-room-scale': '1', '--k-room-blur': '0px' } },
            { id: 'focus', name: 'Rise into focus', says: 'The new room rises from slightly further back and comes into focus.',
                tokens: { '--k-room-dur': '520ms', '--k-room-ease': FOCUS, '--k-room-rise': '18px', '--k-room-scale': '0.985', '--k-room-blur': '6px' } },
        ] },
    { id: 'pin', name: 'You pin or unpin a room', when: 'In the app drawer: a tile flies between Pinned and More.', variants: [
            { id: 'quick', name: 'Quick slide', says: 'The tile and its neighbours slide straight to their places.',
                tokens: { '--k-pin-dur': '240ms', '--k-pin-ease': EASE, '--k-pin-stagger': '0ms', '--k-pin-lift': '1' } },
            { id: 'fly', name: 'Fly and settle', rec: true, now: true, says: 'The tile flies across and eases in; its neighbours make room just after.',
                tokens: { '--k-pin-dur': '360ms', '--k-pin-ease': SPRING, '--k-pin-stagger': '14ms', '--k-pin-lift': '1.06' } },
            { id: 'bouncy', name: 'Bouncy', says: 'The tile lands with a bounce and the others bounce out of its way.',
                tokens: { '--k-pin-dur': `${bouncy.ms}ms`, '--k-pin-ease': bouncy.ease, '--k-pin-stagger': '20ms', '--k-pin-lift': '1.1' } },
        ] },
    { id: 'reveal', name: 'Loading turns into content', when: 'A list that was loading fills in with your real things.', variants: [
            { id: 'swap', name: 'Swap', says: 'The placeholders are replaced in one quick fade.',
                tokens: { '--k-reveal-dur': '160ms', '--k-reveal-ease': EASE, '--k-reveal-rise': '0px', '--k-reveal-stagger': '0ms', '--k-reveal-blur': '0px' } },
            { id: 'rise', name: 'Soft rise', rec: true, says: 'Each row lifts into place, a quick beat apart.',
                tokens: { '--k-reveal-dur': '220ms', '--k-reveal-ease': GLIDE, '--k-reveal-rise': '4px', '--k-reveal-stagger': '10ms', '--k-reveal-blur': '0px' } },
            { id: 'focus', name: 'Focus in', says: 'Rows rise from a soft blur into focus, one after another.',
                tokens: { '--k-reveal-dur': '520ms', '--k-reveal-ease': FOCUS, '--k-reveal-rise': '12px', '--k-reveal-stagger': '48ms', '--k-reveal-blur': '8px' } },
        ] },
];
export const patternFor = (id) => PATTERNS.find((p) => p.id === id);
export const REVEAL_STEPS = 6;
const way = (pattern, id) => patternFor(pattern).variants.find((v) => v.id === id).tokens;
const NUMBER_EASE = 'cubic-bezier(0.32, 0, 0.2, 1)';
const NUMBER_MOTION = { '--k-number-dur': '240ms', '--k-number-ease': NUMBER_EASE, '--k-number-stagger': '50ms', '--k-number-width-dur': '360ms', '--k-number-travel': '0.65em', '--k-number-blur': '2px' };
export const PACKS = [
    { id: 'rise', name: 'Rise', says: 'Calm and quick: things glide into place and new content rises in.', tokens: {
            ...way('reorder', 'soft'), ...way('panel', 'corner'), ...way('room', 'rise'), ...way('pin', 'fly'), ...way('reveal', 'rise'),
            '--k-enter-dur': '380ms', '--k-enter-ease': EASE, '--k-enter-rise': '8px', '--k-enter-blur': '0px', '--k-spring': SPRING, '--k-sheet-dur': '380ms', '--k-leave-blur': '0px', ...NUMBER_MOTION
        } },
    { id: 'focus', name: 'Focus', says: 'Rise, then sharpen: rooms, panels and new content come up from a soft blur into focus.', tokens: {
            ...way('reorder', 'soft'), '--k-move-dur': '560ms', '--k-move-ease': FOCUS,
            ...way('panel', 'corner'), '--k-panel-dur': '300ms', '--k-panel-ease': FOCUS, '--k-panel-blur': '8px', '--k-panel-stagger': '20ms',
            ...way('room', 'focus'), ...way('pin', 'fly'), ...way('reveal', 'focus'),
            '--k-enter-dur': '460ms', '--k-enter-ease': FOCUS, '--k-enter-rise': '12px', '--k-enter-blur': '6px', '--k-spring': SPRING, '--k-sheet-dur': '420ms', '--k-leave-blur': '4px', ...NUMBER_MOTION
        } },
    { id: 'springy', name: 'Springy', says: 'Playful: everything lands with a little bounce. More fun than calm.', tokens: {
            ...way('reorder', 'springy'), ...way('panel', 'springy'),
            ...way('room', 'rise'), '--k-room-dur': `${lively.ms}ms`, '--k-room-ease': lively.ease, '--k-room-rise': '14px',
            ...way('pin', 'bouncy'),
            ...way('reveal', 'rise'), '--k-reveal-dur': `${lively.ms}ms`, '--k-reveal-ease': lively.ease, '--k-reveal-rise': '12px', '--k-reveal-stagger': '30ms',
            '--k-enter-dur': `${lively.ms}ms`, '--k-enter-ease': lively.ease, '--k-enter-rise': '12px', '--k-enter-blur': '0px', '--k-spring': panelSpring.ease, '--k-sheet-dur': `${panelSpring.ms}ms`, '--k-leave-blur': '0px', ...NUMBER_MOTION
        } },
];
export const DEFAULT_PACK = 'rise';
export const packFor = (id) => PACKS.find((p) => p.id === id) || PACKS[0];
export const packCss = (pack, selector) => `${selector} {\n${Object.entries(pack.tokens).map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}`;
export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const booting = () => typeof document !== 'undefined' && document.body?.dataset?.booting !== undefined;
import { time } from './time-token.js';
export { time };
export function tokens(el, kind) {
    const css = getComputedStyle(el);
    const get = (name) => css.getPropertyValue(`--k-${kind}-${name}`).trim();
    return {
        dur: time(get('dur'), 360), ease: get('ease') || EASE, stagger: time(get('stagger'), 0),
        lift: parseFloat(get('lift')) || 1, rise: parseFloat(get('rise')) || 0, scale: parseFloat(get('scale')) || 1, blur: parseFloat(get('blur')) || 0,
    };
}
const quick = (el) => time(getComputedStyle(el).getPropertyValue('--k-dur-1'), 120);
const visible = (r) => r.bottom > -120 && r.top < innerHeight + 120 && r.width > 0;
function stayers(indices) {
    const tails = [], prev = new Array(indices.length);
    indices.forEach((v, i) => {
        let lo = 0, hi = tails.length;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (indices[tails[mid]] < v)
                lo = mid + 1;
            else
                hi = mid;
        }
        prev[i] = lo ? tails[lo - 1] : -1;
        tails[lo] = i;
    });
    const keep = new Set();
    for (let i = tails.length ? tails[tails.length - 1] : -1; i >= 0; i = prev[i])
        keep.add(i);
    return keep;
}
function setDown(node) {
    node.classList.remove('k-moving', 'k-moving-sticker');
}
function bezier(css) {
    const m = /^cubic-bezier\(([^)]+)\)$/.exec(css || '');
    if (!m)
        return null;
    const [x1, y1, x2, y2] = m[1].split(',').map(Number), B = (a, b, s) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3, pts = [];
    for (let k = 0; k <= 96; k++) {
        const s = k / 96;
        pts.push([B(x1, x2, s), B(y1, y2, s)]);
    }
    return { timeAt(p) {
            for (let k = 1; k < pts.length; k++)
                if (pts[k][1] >= p) {
                    const [xa, ya] = pts[k - 1], [xb, yb] = pts[k];
                    return xa + (xb - xa) * (yb === ya ? 0 : (p - ya) / (yb - ya));
                }
            return 1;
        } };
}
export function captureList(container, { selector = '[data-id]', key = (n) => n.dataset.id, kind = 'move' } = {}) {
    if (!container?.isConnected || typeof Element === 'undefined' || !Element.prototype.animate)
        return () => [];
    const before = new Map();
    [...container.querySelectorAll(selector)].forEach((n, index) => before.set(key(n), { rect: n.getBoundingClientRect(), index }));
    return function settle() {
        if (!container.isConnected || !before.size)
            return [];
        const nodes = [...container.querySelectorAll(selector)];
        for (const n of nodes)
            for (const old of n.getAnimations?.() || [])
                if (old.id === 'k-move')
                    old.cancel();
        const after = nodes.map((node) => ({ node, old: before.get(key(node)), rect: node.getBoundingClientRect() }));
        const known = after.filter((a) => a.old);
        const keep = stayers(known.map((a) => a.old.index));
        const movers = known.filter((_, i) => !keep.has(i)).map((a) => after.indexOf(a));
        const reduced = reducedMotion();
        const t = tokens(container, kind);
        const ran = [];
        const carryEase = getComputedStyle(container).getPropertyValue(`--k-${kind}-carry-ease`).trim(), curve = bezier(carryEase);
        const trips = curve ? movers.map((m) => {
            const a = after[m], h = a.rect.height || 1, from = a.old.rect.top + h / 2, to = a.rect.top + h / 2;
            return { m, from, to, dur: t.dur * Math.min(1.5, 0.85 + 0.15 * Math.sqrt(Math.abs(to - from) / h)) };
        }).filter((tr) => Math.abs(tr.to - tr.from) > 0.5) : [];
        const reach = (a) => {
            let best = null;
            for (const tr of trips) {
                const span = tr.to - tr.from, cy = a.old.rect.top + a.old.rect.height / 2, f = (cy - tr.from) / span;
                if (f <= 0 || f > 1.001)
                    continue;
                const lead = Math.max(0, f - (a.old.rect.height * 0.6) / Math.abs(span));
                const ms = tr.dur * curve.timeAt(lead);
                if (best == null || ms < best)
                    best = ms;
            }
            return best;
        };
        after.forEach((a, i) => {
            if (!a.old) {
                if (before.size && visible(a.rect))
                    ran.push(a.node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduced ? quick(container) : t.dur * 0.6, easing: t.ease, delay: reduced ? 0 : t.dur * 0.25, fill: 'backwards' }));
                return;
            }
            const dx = a.old.rect.left - a.rect.left, dy = a.old.rect.top - a.rect.top;
            const sx = a.rect.width ? a.old.rect.width / a.rect.width : 1, sy = a.rect.height ? a.old.rect.height / a.rect.height : 1;
            if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01)
                return;
            if (!visible(a.rect) && !visible(a.old.rect))
                return;
            const moved = movers.includes(i);
            if (reduced) {
                if (moved)
                    ran.push(a.node.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: quick(container), easing: 'ease-out' }));
                return;
            }
            const sized = Math.abs(sx - 1) >= 0.01 || Math.abs(sy - 1) >= 0.01;
            const at = (p, lift = 1) => ({ transformOrigin: sized ? '0 0' : '50% 50%', transform: `translate(${dx * (1 - p)}px, ${dy * (1 - p)}px) scale(${(sx + (1 - sx) * p) * lift}, ${(sy + (1 - sy) * p) * lift})` });
            if (moved) {
                a.node.classList.add('k-moving');
                if (a.node.classList.contains('k-moving-sticker') || getComputedStyle(a.node).backgroundColor === 'rgba(0, 0, 0, 0)')
                    a.node.classList.add('k-moving-sticker');
                const grow = (p) => 1 + (t.lift - 1) * (p < 0.55 ? p / 0.55 : (1 - p) / 0.45);
                const trip = trips.find((tr) => tr.m === i);
                const anim = a.node.animate([0, 0.12, 0.55, 0.8, 1].map((p) => ({ ...at(p, grow(p)), offset: p })), { duration: trip ? trip.dur : t.dur, easing: trip ? carryEase : t.ease });
                anim.id = 'k-move';
                a.node._kMove = anim;
                anim.finished.catch(() => { }).then(() => { if (a.node._kMove === anim)
                    setDown(a.node); });
                ran.push(anim);
                return;
            }
            const met = reach(a);
            const steps = movers.length ? Math.min(8, Math.min(...movers.map((m) => Math.abs(m - i))) - 1) : 0;
            const step = a.node.animate([at(0), at(1)], { duration: t.dur, easing: t.ease, delay: met ?? Math.max(0, steps) * t.stagger, fill: 'backwards' });
            step.id = 'k-move';
            if (a.node.classList.contains('k-moving')) {
                a.node._kMove = step;
                setDown(a.node);
            }
            ran.push(step);
        });
        return ran;
    };
}
export const FRAME_STALL_MS = 1000;
const tasks = new Set();
let ticking = false, asked = 0, ask = 0, watch = null;
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const shown = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
function request() {
    const mine = ++ask;
    asked = now();
    requestAnimationFrame((t) => tick(t, mine));
    guard();
}
function guard() {
    if (watch != null)
        return;
    watch = setTimeout(() => { watch = null; if (!ticking)
        return; if (now() - asked > FRAME_STALL_MS && shown())
        request();
    else
        guard(); }, FRAME_STALL_MS);
}
function tick(t, mine) {
    if (mine !== ask)
        return;
    for (const task of [...tasks].sort((a, b) => a.order - b.order)) {
        let r;
        try {
            r = task.fn(t);
        }
        catch (e) {
            r = false;
            queueMicrotask(() => { throw e; });
        }
        if (r === false)
            tasks.delete(task);
    }
    if (tasks.size)
        request();
    else
        ticking = false;
}
export function eachFrame(fn, order = 0) {
    const task = { fn, order };
    tasks.add(task);
    if (typeof requestAnimationFrame === 'function' && (!ticking || now() - asked > FRAME_STALL_MS)) {
        ticking = true;
        request();
    }
    return () => tasks.delete(task);
}
if (typeof document !== 'undefined' && document.addEventListener)
    document.addEventListener('visibilitychange', () => { if (ticking && document.visibilityState === 'visible')
        request(); });
export const FLOW = {
    speed: 0.82,
    anchor: { k: 150, c: 24.5 },
    follow: { k: 420, c: 41 },
    longer: 0.15,
    maxLonger: 1.5,
    lead: 0.6,
    land: 1400,
};
export function flowList(container, { selector = '[data-id]', key = (n) => n.dataset.id, tune = FLOW } = {}) {
    const items = new Map();
    let snap = null, stop = null, last = 0;
    const nodes = () => [...container.querySelectorAll(selector)];
    const near = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es) => { for (const e of es)
        e.target.toggleAttribute('data-k-layer', e.isIntersecting); }, { rootMargin: '100% 0px' }) : null;
    const watched = new Set();
    const adopt = () => {
        for (const n of watched)
            if (!n.isConnected) {
                near.unobserve(n);
                watched.delete(n);
            }
        for (const n of nodes()) {
            if (!n.hasAttribute)
                continue;
            if (near) {
                if (!watched.has(n)) {
                    watched.add(n);
                    near.observe(n);
                }
            }
            else if (!n.hasAttribute('data-k-layer'))
                n.setAttribute('data-k-layer', '');
        }
    };
    adopt();
    const watch = typeof MutationObserver === 'function' && container.nodeType === 1 ? new MutationObserver(adopt) : null;
    watch?.observe(container, { childList: true, subtree: true });
    const lay = (n) => n.offsetTop;
    function paint(it) {
        const n = it.node, tf = Math.abs(it.y) < 0.01 ? '' : `translate3d(0, ${it.y.toFixed(2)}px, 0)`;
        if (n.style.transform !== tf)
            n.style.transform = tf;
        if (it.rise) {
            if (!n.classList.contains('k-moving'))
                n.classList.add('k-moving');
            if (it.ink)
                n.classList.add('k-moving-sticker');
            n.style.zIndex = String(it.z);
        }
        else if (n.classList.contains('k-moving')) {
            n.classList.remove('k-moving', 'k-moving-sticker');
            n.style.removeProperty('z-index');
        }
    }
    function capture() {
        snap = new Map(nodes().map((n) => { const k = key(n), it = items.get(k); return [k, lay(n) + (it && it.node === n ? it.y : 0)]; }));
        return settle;
    }
    function settle() {
        if (!snap)
            return;
        const reduced = reducedMotion(), now = performance.now(), list = nodes(), seen = new Set();
        for (const n of list) {
            const k = key(n), was = snap.get(k);
            seen.add(k);
            let it = items.get(k);
            if (was == null) {
                if (!reduced && n.animate)
                    n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 / tune.speed, easing: 'ease-out' });
                items.delete(k);
                continue;
            }
            const top = lay(n), y = reduced ? 0 : was - top;
            if (!it)
                it = { y: 0, v: 0, a: 0, av: 0, slow: 1, rise: false, since: 0, wait: new Set(), z: 2 };
            const d = y - it.y;
            it.node = n;
            it.top = top;
            it.y = y;
            it.a += d;
            if (Math.abs(d) > 0.5)
                it.began = now;
            const h = n.offsetHeight || 72;
            if (Math.abs(d) > 0.5 && Math.abs(y) > 0.5)
                it.slow = Math.min(tune.maxLonger, Math.max(1, 0.85 + tune.longer * Math.sqrt(Math.abs(it.a) / h)));
            const rising = y > h * 0.5;
            if (rising && (!it.rise || d > h * 0.5))
                it.since = now;
            it.rise = rising;
            if (rising && it.ink == null)
                it.ink = getComputedStyle(n).backgroundColor === 'rgba(0, 0, 0, 0)';
            it.h = h;
            items.set(k, it);
        }
        for (const k of [...items.keys()])
            if (!seen.has(k))
                items.delete(k);
        const risers = [...items.entries()].filter(([, it]) => it.rise);
        risers.sort((a, b) => a[1].since - b[1].since).forEach(([, it], i) => { it.z = 2 + Math.min(i, 5); });
        for (const [k, it] of items) {
            it.wait.clear();
            if (it.rise || it.y > -0.5)
                continue;
            const mid = it.top + it.y + it.h / 2;
            for (const [rk, r] of risers) {
                const rNow = r.top + r.y + r.h / 2, rTo = r.top + r.h / 2;
                if (rNow > mid && rTo < mid + it.h * 0.25)
                    it.wait.add(rk);
            }
        }
        snap = null;
        for (const it of items.values())
            paint(it);
        if (!stop && [...items.values()].some((it) => Math.abs(it.y) > 0.5 || Math.abs(it.v) > 1)) {
            last = null;
            stop = eachFrame(frame, 0);
        }
    }
    function frame(now) {
        try {
            return glide(now);
        }
        catch (e) {
            stop = null;
            try {
                clear();
            }
            catch { }
            throw e;
        }
    }
    function glide(now) {
        const dt = (last == null ? 1 / 60 : Math.min(1 / 40, (now - last) / 1000)) * tune.speed;
        last = now;
        const steps = Math.max(1, Math.round(dt * 240)), h = dt / steps;
        let busy = false;
        for (const it of items.values()) {
            if (it.began != null && now - it.began > (tune.land ?? FLOW.land) * it.slow && (it.y || it.rise || it.wait.size)) {
                it.y = it.v = it.a = it.av = 0;
                it.rise = false;
                it.wait.clear();
                paint(it);
                continue;
            }
            if (it.wait.size) {
                const mid = it.top + it.y + it.h / 2;
                for (const rk of it.wait) {
                    const r = items.get(rk);
                    if (!r || !r.rise || r.top + r.y + r.h / 2 < mid + tune.lead * it.h)
                        it.wait.delete(rk);
                }
                if (it.wait.size) {
                    busy = true;
                    continue;
                }
            }
            if (Math.abs(it.y) < 0.3 && Math.abs(it.v) < 4 && Math.abs(it.a) < 0.3) {
                if (it.y || it.rise) {
                    it.y = it.v = it.a = it.av = 0;
                    it.rise = false;
                    paint(it);
                }
                continue;
            }
            const s = it.slow, ka = tune.anchor.k / (s * s), ca = tune.anchor.c / s;
            for (let i = 0; i < steps; i++) {
                it.av += (-ka * it.a - ca * it.av) * h;
                it.a += it.av * h;
                it.v += (-tune.follow.k * (it.y - it.a) - tune.follow.c * (it.v - it.av)) * h;
                it.y += it.v * h;
            }
            paint(it);
            busy = true;
        }
        if (!busy)
            stop = null;
        return busy;
    }
    function clear() {
        stop?.();
        stop = null;
        for (const it of items.values()) {
            it.y = it.v = it.a = it.av = 0;
            it.rise = false;
            it.wait.clear();
            paint(it);
        }
        items.clear();
    }
    function destroy() { clear(); watch?.disconnect(); near?.disconnect(); watched.clear(); for (const n of nodes())
        n.removeAttribute?.('data-k-layer'); }
    return { capture, clear, destroy, offset(node) { const it = items.get(key(node)); return it?.node === node ? it.y : 0; }, get moving() { return [...items.values()].some((it) => Math.abs(it.y) > 0.5); } };
}
export function enterRoom(el) {
    if (!el?.animate)
        return null;
    if (reducedMotion())
        return null;
    const t = tokens(el, 'room');
    return el.animate([
        { opacity: 0, transform: `translateY(${t.rise}px) scale(${t.scale})`, filter: t.blur ? `blur(${t.blur}px)` : 'none' },
        { opacity: 1, transform: 'none', filter: 'none' },
    ], { duration: t.dur, easing: t.ease });
}
export function reveal(container, selector = ':scope > *') {
    if (!container?.animate)
        return [];
    const reduced = reducedMotion();
    const t = tokens(container, 'reveal');
    let n = 0;
    return [...container.querySelectorAll(selector)].filter((el) => visible(el.getBoundingClientRect())).map((el) => el.animate(reduced ? [{ opacity: 0 }, { opacity: 1 }] : [
        { opacity: 0, transform: `translateY(${t.rise}px)`, filter: t.blur ? `blur(${t.blur}px)` : 'none' },
        { opacity: 1, transform: 'none', filter: 'none' },
    ], { duration: reduced ? quick(container) : t.dur, easing: t.ease, delay: reduced ? 0 : Math.min(n++, REVEAL_STEPS) * t.stagger, fill: 'backwards' }));
}
export const FOLLOW_BAND = 40;
export function followBottom(log, { pinned = true, initialTop } = {}) {
    const page = typeof document !== 'undefined' && log === document.scrollingElement;
    const target = page ? window : log;
    const gap = () => log.scrollHeight - log.scrollTop - log.clientHeight;
    let last = initialTop ?? log.scrollTop, input = -Infinity, held = false, moved = -Infinity, glide = -Infinity, want = false, timer = 0;
    const busy = () => { const now = performance.now(); return held || now < glide || now - input < 250 || (now - moved < 140 && now - input < 2500); };
    const later = () => { clearTimeout(timer); timer = setTimeout(() => { if (busy())
        return later(); if (want) {
        want = false;
        if (pinned)
            log.scrollTop = log.scrollHeight - log.clientHeight;
    } }, 160); };
    const touched = () => { input = performance.now(); };
    const press = () => { held = true; touched(); }, lift = () => { if (!held)
        return; held = false; touched(); };
    const onScroll = () => {
        moved = performance.now();
        const top = log.scrollTop;
        if (top < last - 1) {
            if (held || performance.now() - input < 500)
                pinned = gap() <= FOLLOW_BAND;
        }
        else if (gap() <= FOLLOW_BAND)
            pinned = true;
        last = top;
    };
    target.addEventListener('scroll', onScroll, { passive: true });
    for (const type of ['wheel', 'touchmove', 'keydown'])
        target.addEventListener(type, touched, { passive: true });
    target.addEventListener('pointerdown', press, { passive: true });
    for (const type of ['pointerup', 'pointercancel'])
        globalThis.addEventListener?.(type, lift, { passive: true });
    return {
        get pinned() { return pinned; },
        set pinned(v) { pinned = !!v; },
        get busy() { return busy(); },
        stick(smooth = true) {
            if (!pinned)
                return;
            if (busy()) {
                want = true;
                later();
                return;
            }
            const to = log.scrollHeight - log.clientHeight;
            const by = to - log.scrollTop;
            if (by <= 1)
                return;
            if (smooth && by < log.clientHeight && !reducedMotion())
                target.scrollTo({ top: to, behavior: 'smooth' });
            else
                log.scrollTop = to;
        },
        toBottom() {
            if (pinned && gap() <= FOLLOW_BAND) {
                log.scrollTop = log.scrollHeight - log.clientHeight;
                return;
            }
            pinned = true;
            glide = performance.now() + 1200;
            glideTo(log, log.scrollHeight - log.clientHeight);
        },
        off() { clearTimeout(timer); target.removeEventListener('scroll', onScroll); for (const type of ['wheel', 'touchmove', 'keydown'])
            target.removeEventListener(type, touched); target.removeEventListener('pointerdown', press); for (const type of ['pointerup', 'pointercancel'])
            globalThis.removeEventListener?.(type, lift); },
    };
}
export function glideTo(scroller, top) {
    const page = typeof document !== 'undefined' && scroller === document.scrollingElement;
    const target = page ? window : scroller;
    top = Math.max(0, Math.min(scroller.scrollHeight - scroller.clientHeight, top));
    const by = top - scroller.scrollTop;
    if (Math.abs(by) <= 1)
        return;
    if (reducedMotion()) {
        target.scrollTo({ top, behavior: 'instant' });
        return;
    }
    target.scrollTo({ top, behavior: 'smooth' });
}
const folds = new WeakMap();
const folding = (el) => { const a = folds.get(el); return a ? [a] : []; };
export function fold(el, open) {
    if (!el)
        return null;
    if (!el.animate || !el.isConnected || !el.getBoundingClientRect) {
        el.hidden = !open;
        return null;
    }
    if (!open && el.hidden)
        return null;
    const running = folding(el);
    if (open && !el.hidden && !running.length)
        return null;
    const now = el.hidden ? 0 : el.getBoundingClientRect().height;
    running.forEach((a) => a.cancel());
    el.hidden = false;
    const css = getComputedStyle(el);
    const full = el.getBoundingClientRect().height;
    const pad = [css.paddingTop, css.paddingBottom, css.marginTop, css.marginBottom];
    const reduced = reducedMotion();
    const t = tokens(el, 'panel');
    const share = full ? now / full : 0;
    const at = (h, f) => ({ height: `${h}px`, paddingTop: `${parseFloat(pad[0]) * f}px`, paddingBottom: `${parseFloat(pad[1]) * f}px`,
        marginTop: `${(parseFloat(pad[2]) || 0) * f}px`, marginBottom: `${(parseFloat(pad[3]) || 0) * f}px`, overflow: 'clip' });
    const frames = reduced ? [{ opacity: open ? 0 : 1 }, { opacity: open ? 1 : 0 }]
        : open ? [{ ...at(now, share), opacity: share }, { ...at(full, 1), opacity: 1 }]
            : [{ ...at(now, share), opacity: share }, { ...at(0, 0), opacity: 0 }];
    const anim = el.animate(frames, { id: 'k-fold', duration: reduced ? quick(el) : open ? t.dur : Math.round(t.dur * 0.75), easing: t.ease, fill: open ? 'none' : 'forwards' });
    folds.set(el, anim);
    const forget = () => { if (folds.get(el) === anim)
        folds.delete(el); };
    anim.addEventListener?.('cancel', forget);
    anim.finished.then(() => {
        if (!open)
            el.hidden = true;
        anim.cancel();
        forget();
    }, forget);
    return anim;
}
export function foldDetails(root = document, { force = false } = {}) {
    if (!root?.addEventListener || !Element.prototype.animate)
        return () => { };
    if (!force && typeof CSS !== 'undefined' && CSS.supports?.('interpolate-size', 'allow-keywords'))
        return () => { };
    const shut = (d, s) => {
        const css = getComputedStyle(d), sc = getComputedStyle(s);
        return s.getBoundingClientRect().height + parseFloat(sc.marginTop) + parseFloat(sc.marginBottom)
            + parseFloat(css.paddingTop) + parseFloat(css.paddingBottom) + parseFloat(css.borderTopWidth) + parseFloat(css.borderBottomWidth);
    };
    const onClick = (e) => {
        const s = e.target.closest?.('summary');
        const d = s?.parentElement;
        if (!d || d.tagName !== 'DETAILS' || d.querySelector(':scope > summary') !== s || e.defaultPrevented || reducedMotion())
            return;
        const control = e.target.closest('a, button, input, select, textarea, label');
        if (control && control !== s && s.contains(control))
            return;
        e.preventDefault();
        const running = d.getAnimations().filter((a) => a.id === 'k-details');
        const closing = d.open && !d.dataset.kClosing;
        const from = d.getBoundingClientRect().height;
        running.forEach((a) => a.cancel());
        const t = tokens(d, 'panel');
        if (closing) {
            d.dataset.kClosing = '1';
            const anim = d.animate([{ height: `${from}px`, overflow: 'clip' }, { height: `${shut(d, s)}px`, overflow: 'clip' }], { id: 'k-details', duration: Math.round(t.dur * 0.75), easing: t.ease });
            anim.finished.then(() => { delete d.dataset.kClosing; d.open = false; }, () => { });
            return;
        }
        delete d.dataset.kClosing;
        d.open = true;
        const to = d.getBoundingClientRect().height;
        if (Math.abs(to - from) > 1)
            d.animate([{ height: `${from}px`, overflow: 'clip' }, { height: `${to}px`, overflow: 'clip' }], { id: 'k-details', duration: t.dur, easing: t.ease });
    };
    root.addEventListener('click', onClick);
    return () => root.removeEventListener('click', onClick);
}
export function pop(el, { scale = 0.6, rise = 0 } = {}) {
    if (!el?.animate || !el.isConnected)
        return null;
    const reduced = reducedMotion();
    const css = getComputedStyle(el);
    const spring = css.getPropertyValue('--k-spring').trim() || SPRING;
    return el.animate(reduced ? [{ opacity: 0 }, { opacity: 1 }] : [
        { opacity: 0, transform: `translateY(${rise}px) scale(${scale})` },
        { opacity: 1, transform: 'none' },
    ], { duration: reduced ? quick(el) : time(css.getPropertyValue('--k-dur-3'), 360), easing: spring });
}
const LOOPING = '.k-shimmer, .k-orb, .k-typing, .k-step-g.live, .k-sweep, .k-skeleton';
export function pauseOffscreen(root = document.body) {
    if (typeof IntersectionObserver === 'undefined' || typeof MutationObserver === 'undefined' || !root)
        return () => { };
    const io = new IntersectionObserver((entries) => {
        for (const e of entries) {
            if (!e.target.isConnected) {
                io.unobserve(e.target);
                continue;
            }
            e.target.toggleAttribute('data-k-off', !e.isIntersecting);
        }
    });
    const each = (node, fn) => {
        if (node.nodeType !== 1)
            return;
        if (node.matches(LOOPING))
            fn(node);
        node.querySelectorAll(LOOPING).forEach(fn);
    };
    const watch = (el) => io.observe(el);
    const drop = (el) => io.unobserve(el);
    each(root, watch);
    const mo = new MutationObserver((records) => {
        for (const r of records) {
            if (r.type === 'attributes') {
                if (r.target.matches(LOOPING))
                    watch(r.target);
                continue;
            }
            r.addedNodes.forEach((n) => each(n, watch));
            r.removedNodes.forEach((n) => each(n, drop));
        }
    });
    mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    return () => { mo.disconnect(); io.disconnect(); };
}
export function leave(el, { y = '0px', scale = 1, fade = true, hide = false } = {}) {
    if (!el?.isConnected)
        return Promise.resolve();
    const done = () => { if (!hide)
        return el.remove(); el.hidden = true; el.removeAttribute('inert'); el.style.pointerEvents = ''; el.getAnimations().forEach((a) => a.id === 'k-leave' && a.cancel()); };
    if (!el.animate) {
        done();
        return Promise.resolve();
    }
    const css = getComputedStyle(el);
    const reduced = reducedMotion();
    const dur = reduced ? quick(el) : time(css.getPropertyValue('--k-dur-out'), 160);
    const blur = reduced ? 0 : parseFloat(css.getPropertyValue('--k-leave-blur')) || 0;
    const from = css.transform === 'none' ? '' : css.transform;
    el.style.pointerEvents = 'none';
    el.setAttribute('inert', '');
    const frames = reduced ? [{ opacity: css.opacity }, { opacity: 0 }] : [
        { opacity: css.opacity, transform: from || 'none', filter: 'none' },
        { opacity: fade ? 0 : css.opacity, transform: `${from} translateY(${y}) scale(${scale})`.trim(), filter: blur ? `blur(${blur}px)` : 'none' },
    ];
    return el.animate(frames, { id: 'k-leave', duration: dur, easing: css.getPropertyValue('--k-ease-in').trim() || 'ease-in', fill: 'forwards' })
        .finished.catch(() => { }).then(done);
}
const GROUPS = [
    { group: '.k-seg', active: 'button[aria-pressed="true"], a[aria-current="page"]', kind: 'fill' },
    { group: '.k-subnav', active: 'a[aria-current="page"]', kind: 'line' },
    { group: '.k-filters, .k-menu-seg', active: '[aria-pressed="true"]', kind: 'fill' },
];
const groupKey = (g, spec) => g.getAttribute('aria-label') || `${spec.group}#${[...document.querySelectorAll(spec.group)].indexOf(g)}`;
export function slideMarkers(root = document) {
    if (!root?.addEventListener || !Element.prototype.animate)
        return () => { };
    const onClick = (e) => {
        const hit = e.target.closest?.('button, a');
        if (!hit || reducedMotion())
            return;
        for (const spec of GROUPS) {
            const g = hit.closest(spec.group);
            const old = g?.querySelector(spec.active);
            if (!g || !old || old === hit || !g.contains(hit))
                continue;
            const key = groupKey(g, spec), label = sideName(old), r = place(skin(old), g);
            g.classList.add('k-gliding');
            let frames = 0, over = false;
            const watch = typeof MutationObserver === 'function' ? new MutationObserver(() => look()) : null;
            const look = () => {
                if (over)
                    return;
                const now = g.isConnected ? g : [...document.querySelectorAll(spec.group)].find((x) => groupKey(x, spec) === key);
                const to = now?.querySelector(spec.active);
                if (to && sideName(to) !== label) {
                    over = true;
                    watch?.disconnect();
                    return glide(now, to, r, spec.kind, g);
                }
            };
            watch?.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-current'] });
            const tick = () => { look(); if (over)
                return; if (frames++ < 40)
                return requestAnimationFrame(tick); over = true; watch?.disconnect(); g.classList.remove('k-gliding'); };
            requestAnimationFrame(tick);
            return;
        }
    };
    root.addEventListener('click', onClick, true);
    return () => root.removeEventListener('click', onClick, true);
}
const sideName = (el) => el.textContent.trim() || el.getAttribute('aria-label') || '';
const skin = (el) => el.querySelector(':scope > .k-chip') || el;
const place = (el, g) => {
    const a = el.getBoundingClientRect(), b = g.getBoundingClientRect();
    return { left: a.left - b.left + g.scrollLeft, top: a.top - b.top + g.scrollTop, width: a.width, height: a.height };
};
function glide(group, to, from, kind, pressed = group) {
    const done = () => { for (const g of new Set([group, pressed]))
        g.classList.remove('k-gliding'); };
    group.classList.add('k-gliding');
    const t = place(skin(to), group);
    if (!t.width || Math.abs(t.left - from.left) < 1 && Math.abs(t.top - from.top) < 1)
        return done();
    const css = getComputedStyle(skin(to));
    const mark = document.createElement('i');
    mark.className = `k-marker ${kind}`;
    mark.setAttribute('aria-hidden', 'true');
    const box = kind === 'line' ? { ...t, top: t.top + t.height - 1, height: 2 } : t;
    Object.assign(mark.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`,
        borderRadius: kind === 'line' ? '2px' : css.borderRadius }, kind === 'line' ? {} : { backgroundColor: css.backgroundColor, backgroundImage: css.backgroundImage, boxShadow: css.boxShadow });
    group.append(mark);
    to.classList.add('k-marker-to');
    const m = tokens(to, 'move');
    const dy = kind === 'line' ? 0 : from.top - box.top;
    mark.animate([{ transform: `translate(${from.left - box.left}px, ${dy}px)`, width: `${from.width}px`, height: `${kind === 'line' ? box.height : from.height}px` },
        { transform: 'none', width: `${box.width}px`, height: `${box.height}px` }], { duration: Math.min(m.dur, 420), easing: m.ease, fill: 'both' })
        .finished.catch(() => { }).then(() => {
        to.classList.remove('k-marker-to');
        getComputedStyle(to).backgroundColor;
        mark.remove();
        requestAnimationFrame(done);
    });
}
const numberStates = new WeakMap();
function reading(text) {
    const m = /^([^\d]*)(\d[\d,]*(?:\.\d+)?)([^\d]*)$/.exec(text);
    if (!m || !/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(m[2]) || (m[1].match(/[-−+]/g) || []).length > 1)
        return null;
    const value = Number(m[2].replaceAll(',', '')) * (/[-−]/.test(m[1]) ? -1 : 1);
    if (!Number.isFinite(value))
        return null;
    const chars = [];
    let order = 0;
    const add = (key, char, digit = false) => chars.push({ key, char, digit, order: digit ? order++ : order });
    const seen = {};
    for (const char of m[1])
        add(`prefix:${char}:${seen[char] = (seen[char] || 0) + 1}`, char);
    const [integer, fraction] = m[2].split('.');
    let i = 0;
    for (const char of integer) {
        if (char === ',')
            add(`group:${i}`, char);
        else
            add(`integer:${i++}`, char, true);
    }
    if (fraction != null) {
        add('point', '.');
        [...fraction].forEach((char, index) => add(`fraction:${index}`, char, true));
    }
    [...m[3]].forEach((char, index) => add(`suffix:${index}`, char));
    return { value, unit: m[1].replace(/[-−+]/g, '') + '\0' + m[3], chars };
}
export function numberTransition(from, to) {
    const a = reading(String(from)), b = reading(String(to));
    return !a || !b || a.unit !== b.unit ? null : { before: a.chars, after: b.chars, direction: Math.sign(b.value - a.value) };
}
const numberSpan = (className, text) => {
    const node = document.createElement('span');
    node.className = className;
    if (text != null)
        node.textContent = text;
    return node;
};
function finishNumber(el, text) {
    const s = numberStates.get(el);
    if (s) {
        numberStates.delete(el);
        s.media?.removeEventListener?.('change', s.reduce);
        for (const a of s.animations)
            a.cancel();
    }
    el.textContent = text;
}
export function countTo(el, from, to) {
    to = String(to);
    if (booting())
        return finishNumber(el, to);
    let s = numberStates.get(el);
    const previous = s?.text ?? String(from);
    const reduced = reducedMotion();
    if (previous === to && !reduced)
        return;
    const plan = numberTransition(previous, to);
    if (!plan?.direction || reduced || !el.isConnected || !el.animate || typeof document === 'undefined' || document.hidden || !visible(el.getBoundingClientRect()))
        return finishNumber(el, to);
    if (!s) {
        const box = numberSpan('k-number'), value = numberSpan('k-number-value', previous), glyphs = numberSpan('k-number-glyphs');
        glyphs.setAttribute('aria-hidden', 'true');
        box.append(value, glyphs);
        el.replaceChildren(box);
        s = { text: previous, box, value, glyphs, columns: new Map(), animations: new Set(), removed: [], version: 0 };
        for (const part of plan.before) {
            const node = numberSpan('k-number-slot'), face = numberSpan('k-number-face', part.char);
            node.append(face);
            glyphs.append(node);
            s.columns.set(part.key, { ...part, node, face, effects: [] });
        }
        numberStates.set(el, s);
        s.media = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
        s.reduce = () => { if (s.media.matches)
            finishNumber(el, s.text); };
        s.media?.addEventListener?.('change', s.reduce);
    }
    const css = getComputedStyle(el), get = (name) => css.getPropertyValue(`--k-number-${name}`).trim();
    const dur = time(get('dur'), 240), stagger = time(get('stagger'), 50), ease = get('ease') || NUMBER_EASE;
    const widthDur = time(get('width-dur'), 360);
    const travel = get('travel') || '0.65em', blur = get('blur') || '2px';
    const shift = (sign) => `translateY(${sign < 0 ? '-' : ''}${travel})`;
    const play = (node, frames, extra = {}) => {
        const a = node.animate(frames, { duration: dur, easing: ease, fill: 'both', ...extra });
        s.animations.add(a);
        a.finished.catch(() => { }).then(() => s.animations.delete(a));
        return a;
    };
    const startWidth = s.box.getBoundingClientRect().width, origin = s.glyphs.getBoundingClientRect().left;
    const before = new Map([...s.columns].map(([key, col]) => {
        const faces = [col.face, col.old].filter(Boolean);
        const face = faces.sort((a, b) => +getComputedStyle(b).opacity - +getComputedStyle(a).opacity)[0];
        const style = getComputedStyle(face);
        return [key, { left: col.node.getBoundingClientRect().left - origin, char: face.textContent, opacity: style.opacity, transform: style.transform, filter: style.filter }];
    }));
    s.width?.cancel();
    for (const ghost of s.removed) {
        ghost.effect.cancel();
        ghost.node.remove();
    }
    s.removed = [];
    s.text = to;
    s.value.textContent = to;
    const next = new Map();
    for (const part of plan.after) {
        let col = s.columns.get(part.key);
        const old = before.get(part.key), delay = Math.min(part.order, 6) * stagger;
        if (!col) {
            col = { ...part, node: numberSpan('k-number-slot'), face: numberSpan('k-number-face', part.char), effects: [] };
            col.node.append(col.face);
        }
        else
            col.move?.cancel();
        if (!old || col.char !== part.char) {
            for (const a of col.effects)
                a.cancel();
            col.node.replaceChildren(col.face = numberSpan('k-number-face', part.char));
            col.old = null;
            col.char = part.char;
            const roll = part.digit;
            col.effects = [play(col.face, [{ opacity: 0, transform: roll ? shift(plan.direction) : 'none', filter: roll ? `blur(${blur})` : 'none' }, { opacity: 1, transform: 'none', filter: 'none' }], { delay })];
            if (old) {
                col.old = numberSpan('k-number-old', old.char);
                col.node.append(col.old);
                const ghost = col.old;
                const out = play(ghost, [{ opacity: old.opacity, transform: old.transform, filter: old.filter }, { opacity: 0, transform: roll ? shift(-plan.direction) : 'none', filter: roll ? `blur(${blur})` : 'none' }], { delay });
                col.effects.push(out);
                out.finished.catch(() => { }).then(() => { ghost.remove(); if (col.old === ghost)
                    col.old = null; });
            }
        }
        s.glyphs.append(col.node);
        next.set(part.key, col);
    }
    for (const [key, col] of s.columns)
        if (!next.has(key)) {
            const old = before.get(key);
            col.move?.cancel();
            for (const a of col.effects)
                a.cancel();
            col.node.remove();
            const ghost = numberSpan('k-number-removed', old.char);
            ghost.style.left = `${old.left}px`;
            s.glyphs.append(ghost);
            const effect = play(ghost, [{ opacity: old.opacity, transform: old.transform, filter: old.filter }, { opacity: 0, transform: col.digit ? shift(-plan.direction) : 'none', filter: col.digit ? `blur(${blur})` : 'none' }]);
            s.removed.push({ node: ghost, effect });
        }
    s.columns = next;
    const endWidth = s.value.getBoundingClientRect().width;
    const targetOrigin = s.glyphs.getBoundingClientRect().left;
    for (const [key, col] of next) {
        const old = before.get(key);
        const dx = old ? old.left - (col.node.getBoundingClientRect().left - targetOrigin) : 0;
        if (Math.abs(dx) > 0.5)
            col.move = play(col.node, [{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: widthDur });
    }
    if (Math.abs(startWidth - endWidth) > 0.5)
        s.width = play(s.box, [{ width: `${startWidth}px` }, { width: `${endWidth}px` }], { duration: widthDur });
    const version = ++s.version;
    Promise.allSettled([...s.animations].filter((a) => a.playState !== 'idle').map((a) => a.finished)).then(() => {
        if (numberStates.get(el) === s && s.version === version)
            finishNumber(el, s.text);
    });
}
const PLACEHOLDER = '.k-skeleton, .k-loading, [data-loading]';
export function revealLoaded(root = document.body) {
    if (typeof MutationObserver === 'undefined' || !root)
        return () => { };
    const mo = new MutationObserver((records) => {
        if (document.body.classList.contains('app-standalone'))
            return;
        const loaded = new Map();
        for (const r of records) {
            if (r.target.closest?.('[data-reveal-owned]'))
                continue;
            const gone = [...r.removedNodes].some((n) => n.nodeType === 1 && (n.matches(PLACEHOLDER) || n.querySelector(PLACEHOLDER)));
            if (gone)
                loaded.set(r.target, loaded.get(r.target) || []);
        }
        const moved = new Set(records.flatMap((r) => [...r.removedNodes]));
        for (const r of records)
            if (loaded.has(r.target))
                loaded.get(r.target).push(...[...r.addedNodes].filter((n) => n.nodeType === 1 && !moved.has(n) && n.isConnected && !n.matches(PLACEHOLDER)));
        for (const nodes of loaded.values())
            riseIn(nodes);
    });
    mo.observe(root, { childList: true, subtree: true });
    return () => mo.disconnect();
}
export const arrive = (nodes) => riseIn(nodes, false);
export function appear(el) {
    if (!el?.animate)
        return null;
    return el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: Math.min(tokens(el, 'reveal').dur, 160), easing: 'ease-out' });
}
function riseIn(nodes, expand = true) {
    if (booting())
        return;
    const busy = (el) => !el.getAnimations || el.getAnimations().some((a) => a.playState === 'running' || a.pending);
    const open = (els, depth = 0) => els.filter((el) => !busy(el)).flatMap((el) => depth < 3 && el.childElementCount > 1 && (els.length === 1 || el.getBoundingClientRect().height > innerHeight / 2) ? open([...el.children], depth + 1) : [el]);
    const list = expand ? open(nodes.filter((n) => n.isConnected)) : nodes.filter((n) => n.isConnected);
    const reduced = reducedMotion();
    let n = 0;
    const pending = [];
    for (const el of list) {
        if (!el.animate || el.getAnimations().length || !visible(el.getBoundingClientRect()))
            continue;
        const t = tokens(el, 'reveal');
        pending.push([el, reduced ? [{ opacity: 0 }, { opacity: 1 }] : [
                { opacity: 0, transform: `translateY(${t.rise}px)`, filter: t.blur ? `blur(${t.blur}px)` : 'none' },
                { opacity: 1, transform: 'none', filter: 'none' },
            ], { duration: reduced ? quick(el) : t.dur, easing: t.ease, delay: reduced ? 0 : Math.min(n++, REVEAL_STEPS) * t.stagger, fill: 'backwards' }]);
    }
    for (const [el, frames, options] of pending)
        el.animate(frames, options);
}
export function settleWidth(el, from) {
    if (!el?.animate || reducedMotion() || !from)
        return null;
    const to = el.getBoundingClientRect().width;
    if (Math.abs(to - from.width) < 1)
        return null;
    const t = tokens(el, 'move');
    el.classList.add('k-settling');
    const anim = el.animate([{ width: `${from.width}px` }, { width: `${to}px` }], { duration: t.dur, easing: t.ease });
    anim.finished.catch(() => { }).then(() => { el.classList.remove('k-settling'); });
    return anim;
}
const slides = new WeakMap();
export function slideSize(target, change, prop = 'width') {
    const el = () => (typeof target === 'function' ? target() : target);
    const before = el();
    if (reducedMotion() || (before && !before.animate)) {
        change();
        return null;
    }
    const was = before?.isConnected ? before.getBoundingClientRect()[prop] : 0;
    if (before)
        slides.get(before)?.cancel();
    change();
    const node = el();
    if (!node?.animate || !node.isConnected)
        return null;
    const to = node.getBoundingClientRect()[prop];
    if (Math.abs(to - was) < 1)
        return null;
    const anim = node.animate([{ [prop]: `${was}px`, overflow: 'clip' }, { [prop]: `${to}px`, overflow: 'clip' }], { id: 'k-slide', duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });
    slides.set(node, anim);
    return anim;
}
export function fadeIn(els, dur = 180) {
    for (const el of [els].flat()) {
        if (!el?.animate || reducedMotion())
            continue;
        el.animate([{ opacity: 0 }, { opacity: 1 }], { id: 'k-fade', duration: dur, easing: 'ease-out' });
    }
}
export function fadeGone(log, rows, dur) {
    if (!log?.append || reducedMotion())
        return;
    const box = log.getBoundingClientRect(), t = tokens(log, 'move');
    for (const { node, rect } of rows) {
        if (node.isConnected || rect.bottom < box.top || rect.top > box.bottom)
            continue;
        const ghost = node.cloneNode(true);
        ghost.removeAttribute('data-id');
        ghost.removeAttribute('data-m');
        ghost.removeAttribute('data-key');
        ghost.classList.add('ca-log-gone');
        ghost.setAttribute('aria-hidden', 'true');
        ghost.setAttribute('data-k-keep', '');
        ghost.style.setProperty('--k-gone-top', `${rect.top - box.top + log.scrollTop}px`);
        ghost.style.setProperty('--k-gone-left', `${rect.left - box.left}px`);
        ghost.style.setProperty('--k-gone-w', `${rect.width}px`);
        log.append(ghost);
        const anim = ghost.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: dur ?? t.dur * 0.6, easing: t.ease, fill: 'forwards' });
        const done = () => ghost.remove();
        if (anim)
            anim.finished.then(done, done);
        else
            done();
    }
}
export function enterPane(el) {
    if (!el?.animate || reducedMotion())
        return null;
    const t = tokens(el, 'enter');
    return el.animate([
        { opacity: 0, transform: `translateY(${Math.round(t.rise / 2)}px)`, filter: t.blur ? `blur(${t.blur / 2}px)` : 'none' },
        { opacity: 1, transform: 'none', filter: 'none' },
    ], { duration: Math.min(t.dur, 380), easing: t.ease });
}
export const PAINT_FALLBACK_MS = 400;
export function afterPaint(work) {
    let task = null, late = null, done = false;
    const stop = () => { if (frame != null)
        cancelAnimationFrame(frame); if (task != null)
        clearTimeout(task); if (late != null)
        clearTimeout(late); frame = task = late = null; };
    const go = (painted = false) => { if (done)
        return; done = true; stop(); work({ painted }); };
    let frame = requestAnimationFrame(() => {
        frame = null;
        task = setTimeout(() => go(true), 0);
    });
    late = setTimeout(go, PAINT_FALLBACK_MS);
    return () => { done = true; stop(); };
}
