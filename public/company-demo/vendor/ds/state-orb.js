import { stateOrb, sizeOrb, retargetOrb, paintStateOrb } from './state-orb-paint.js';
import { orbId, handOver, tell, onPainterFailed } from './orb-painter.js';
const stateOf = (el) => (el.dataset.orbState === 'working' ? 'working' : 'idle');
const reduced = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const orbs = new Set();
let running = false;
const pendingFits = new Set();
let fitting = false;
const now = () => performance.now() / 1000;
function queueFit(o) {
    pendingFits.add(o);
    if (fitting)
        return;
    fitting = true;
    queueMicrotask(() => {
        fitting = false;
        const measurements = [...pendingFits].filter(o => o.el.isConnected).map(o => [o,
            Math.round(parseFloat(getComputedStyle(o.el).getPropertyValue('--size')) || o.el.clientWidth || 16)]);
        pendingFits.clear();
        for (const [o, size] of measurements) {
            if (!o.canvas.isConnected)
                o.el.prepend(o.canvas);
            fit(o, size);
        }
        wake();
    });
}
function retire(o) {
    o.intersection.disconnect();
    o.resize.disconnect();
    pendingFits.delete(o);
    orbs.delete(o);
    if (o.remote)
        tell(o.id, { op: 'drop' });
    o.canvas.remove();
    delete o.el._stateOrb;
}
function fit(o, size) {
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (size === o.size && dpr === o.dpr)
        return;
    o.canvas.style.width = o.canvas.style.height = `${size}px`;
    if (o.remote) {
        Object.assign(o, { size, dpr });
        tell(o.id, { op: 'size', size, dpr });
        return;
    }
    o.canvas.width = Math.round(size * dpr);
    o.canvas.height = Math.round(size * dpr);
    sizeOrb(o.look, size, dpr);
    Object.assign(o, { size, dpr });
    draw(o, now());
}
function local(o) {
    o.remote = false;
    o.ctx = o.canvas.getContext('2d');
    o.look = stateOrb(stateOf(o.el));
}
function upgrade(el) {
    if (el._stateOrb || stateOf(el) !== 'working')
        return;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.dataset.kKeep = '';
    const o = { el, canvas, id: orbId(), state: stateOf(el), visible: true, size: 0, remote: false };
    if (handOver(canvas, o.id, 'state')) {
        o.remote = true;
        tell(o.id, { op: 'state', state: o.state, still: reduced.matches });
    }
    else
        local(o);
    el._stateOrb = o;
    o.intersection = new IntersectionObserver(([e]) => { o.visible = e.isIntersecting; if (o.remote)
        tell(o.id, { op: 'visible', visible: o.visible });
    else
        wake(); });
    o.resize = new ResizeObserver(() => queueFit(o));
    o.intersection.observe(el);
    o.resize.observe(el);
    orbs.add(o);
    queueFit(o);
}
function retarget(o) {
    const next = stateOf(o.el);
    if (next === o.state)
        return;
    o.state = next;
    if (o.remote)
        return tell(o.id, { op: 'state', state: next, still: reduced.matches });
    const t = now();
    if (retargetOrb(o.look, next, t)) {
        draw(o, t);
        wake();
    }
}
function draw(o, time) { paintStateOrb(o.look, o.ctx, time, reduced.matches); }
onPainterFailed(() => {
    for (const o of orbs) {
        if (!o.remote)
            continue;
        const canvas = document.createElement('canvas');
        canvas.setAttribute('aria-hidden', 'true');
        canvas.dataset.kKeep = '';
        o.canvas.replaceWith(canvas);
        o.canvas = canvas;
        local(o);
        o.size = 0;
        queueFit(o);
    }
});
function frame(ms) {
    const t = ms / 1000;
    let any = false;
    for (const o of orbs) {
        if (o.remote)
            continue;
        if (!o.el.isConnected) {
            retire(o);
            continue;
        }
        if (!o.visible)
            continue;
        const look = o.look;
        if (look.state === 'working' || look.from)
            any = true;
        if (look.state === 'idle' && !look.from) {
            if (!o.cleared) {
                o.ctx.setTransform(1, 0, 0, 1, 0, 0);
                o.ctx.clearRect(0, 0, o.canvas.width, o.canvas.height);
                o.cleared = true;
            }
            continue;
        }
        o.cleared = false;
        if (!reduced.matches && t - (o.drawnAt || 0) >= (o.size < 30 ? 1 / 30 : 1 / 60) - 0.002) {
            draw(o, t);
            o.drawnAt = t;
        }
    }
    if (any && !reduced.matches && document.visibilityState === 'visible')
        requestAnimationFrame(frame);
    else
        running = false;
}
function wake() {
    if (running || reduced.matches || document.visibilityState !== 'visible' || ![...orbs].some(o => !o.remote))
        return;
    running = true;
    requestAnimationFrame(frame);
}
const scan = (root) => {
    if (root.matches?.('.k-state-orb'))
        upgrade(root);
    root.querySelectorAll?.('.k-state-orb').forEach(upgrade);
};
if (typeof document !== 'undefined') {
    new MutationObserver((muts) => {
        if (muts.some(m => m.removedNodes?.length))
            for (const o of orbs)
                if (!o.el.isConnected)
                    retire(o);
        for (const m of muts) {
            if (m.type === 'attributes') {
                if (m.target._stateOrb)
                    retarget(m.target._stateOrb);
                else if (m.target.matches?.('.k-state-orb'))
                    upgrade(m.target);
                continue;
            }
            m.addedNodes.forEach((x) => x.nodeType === 1 && scan(x));
        }
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-orb-state'] });
    document.addEventListener('visibilitychange', wake);
    reduced.addEventListener?.('change', () => {
        for (const o of orbs)
            if (o.remote)
                tell(o.id, { op: 'state', state: o.state, still: reduced.matches });
            else
                draw(o, now());
        wake();
    });
    scan(document);
}
