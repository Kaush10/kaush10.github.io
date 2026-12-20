import { p as paintFrame } from './orb-engine.js';
import { OrbEntity, legible } from './orb-entity.js';
import './state-orb.js';
import { orbId, handOver, tell as tellPainter, onPainterFailed } from './orb-painter.js';
export const JANE_TO_ORB = {
    idle: 'breathing',
    starting: 'connecting',
    listening: 'listening',
    thinking: 'working',
    searching: 'searching',
    speaking: 'composing',
    error: 'shaping',
    offline: 'breathing',
    paused: 'breathing',
};
const ORB_STATES = new Set(['working', 'searching', 'solving', 'listening', 'connecting', 'weaving', 'composing', 'breathing', 'shaping']);
const STILL = new Set(['offline', 'paused']);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const live = new Set();
onPainterFailed(() => {
    for (const orb of live) {
        if (!orb.remote)
            continue;
        const canvas = document.createElement('canvas');
        canvas.setAttribute('aria-hidden', 'true');
        orb.canvas.replaceWith(canvas);
        Object.assign(orb, { canvas, ctx: canvas.getContext('2d'), remote: false, size: 0 });
        configure(orb);
    }
    wake();
});
const tell = (orb, message) => tellPainter(orb.id, message);
function upgrade(el) {
    if (el._orb)
        return;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    el.prepend(canvas);
    el.classList.add('dots');
    const orb = { el, canvas, id: orbId(), key: '', visible: true, remote: false };
    if (handOver(canvas, orb.id, 'swarm'))
        orb.remote = true;
    else
        orb.ctx = canvas.getContext('2d');
    el._orb = orb;
    orb.seen = new IntersectionObserver(([e]) => { orb.visible = e.isIntersecting; if (orb.remote)
        tell(orb, { op: 'visible', visible: orb.visible }); });
    orb.resize = new ResizeObserver(() => configure(orb));
    orb.seen.observe(el);
    orb.resize.observe(el);
    live.add(orb);
    configure(orb);
    if (!orb.remote) {
        wake();
        if (orb.size)
            draw(orb, performance.now());
    }
}
function retire(orb) {
    live.delete(orb);
    orb.seen.disconnect();
    orb.resize.disconnect();
    if (orb.remote)
        tell(orb, { op: 'drop' });
    orb.canvas.remove();
    delete orb.el._orb;
}
function orbStateOf(orb) {
    const orbState = orb.el.dataset.orb || '';
    return ORB_STATES.has(orbState) ? orbState : JANE_TO_ORB[orb.el.dataset.state || 'idle'] || 'breathing';
}
function configure(orb) {
    const size = Math.round(parseFloat(getComputedStyle(orb.el).getPropertyValue('--size')) || orb.el.clientWidth || 64);
    const state = orbStateOf(orb);
    const still = STILL.has(orb.el.dataset.state || '') || reduced.matches;
    const now = performance.now();
    if (size !== orb.size) {
        const dpr = Math.min(2, devicePixelRatio || 1);
        orb.canvas.style.width = orb.canvas.style.height = `${size}px`;
        if (orb.remote) {
            Object.assign(orb, { size, dpr });
            tell(orb, { op: 'size', size, dpr });
        }
        else {
            orb.canvas.width = Math.round(size * dpr);
            orb.canvas.height = Math.round(size * dpr);
            Object.assign(orb, { size, dpr, entity: new OrbEntity(size), drawn: false });
        }
    }
    orb.still = still;
    if (orb.remote)
        return tell(orb, { op: 'state', state, still });
    orb.entity.setState(state, now, still);
    orb.drawn = false;
    wake();
}
function draw(orb, now) {
    const { ctx, size, dpr } = orb;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    paintFrame(ctx, legible(orb.entity.frame(now), size), true);
    orb.drawn = true;
}
const SMALL_MS = 1000 / 30 - 2;
let ticking = false;
function wake() { if (!ticking && [...live].some(orb => !orb.remote)) {
    ticking = true;
    requestAnimationFrame(tick);
} }
function tick(now) {
    let more = false;
    if (document.visibilityState === 'visible') {
        for (const orb of live) {
            if (orb.remote)
                continue;
            if (!orb.el.isConnected) {
                retire(orb);
                continue;
            }
            const flying = orb.entity.progress(now) < 1;
            if (!orb.visible || orb.still && !flying && orb.drawn)
                continue;
            more = true;
            if (orb.drawn && orb.size < 30 && now - (orb.drawnAt || 0) < SMALL_MS)
                continue;
            draw(orb, now);
            orb.drawnAt = now;
        }
    }
    if (more)
        requestAnimationFrame(tick);
    else
        ticking = false;
}
document.addEventListener?.('visibilitychange', wake);
reduced.addEventListener?.('change', () => { for (const orb of live)
    configure(orb); });
function decorate(el) {
    if (el._decorated)
        return;
    el._decorated = true;
    if (el.querySelector(':scope > .k-orb'))
        return;
    const orb = document.createElement('span');
    orb.className = 'k-orb';
    orb.dataset.orb = el.dataset.orb || 'working';
    el.prepend(orb);
}
const scan = (root) => {
    for (const sel of ['.k-pill.live', '.k-thinking']) {
        if (root.matches?.(sel))
            decorate(root);
        root.querySelectorAll?.(sel).forEach(decorate);
    }
    if (root.matches?.('.k-orb'))
        upgrade(root);
    root.querySelectorAll?.('.k-orb').forEach(upgrade);
};
new MutationObserver((muts) => {
    if (muts.some(m => m.removedNodes?.length))
        for (const orb of live)
            if (!orb.el.isConnected)
                retire(orb);
    for (const m of muts) {
        m.addedNodes.forEach((n) => n.nodeType === 1 && scan(n));
        if (m.type === 'attributes' && m.target._orb)
            configure(m.target._orb);
    }
}).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-state', 'data-orb', 'style'] });
scan(document);
wake();
