let lib = null;
const figures = () => (lib ||= import('./hairline.js'));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const live = new Map();
export const figureNames = async () => Object.keys(await figures());
const intensityOf = (el) => (el.dataset.intensity === undefined ? 0.5 : Math.min(1, Math.max(0, Number(el.dataset.intensity) || 0)));
function mount(el) {
    if (!el.dataset.figure || live.has(el))
        return;
    const rec = { handle: null, visible: false };
    live.set(el, rec);
    rec.io = new IntersectionObserver(([e]) => {
        rec.visible = e.isIntersecting;
        if (rec.visible && !rec.handle)
            draw(el, rec);
        else if (!rec.visible && rec.handle)
            release(rec);
    });
    rec.io.observe(el);
}
async function draw(el, rec) {
    const make = (await figures())[el.dataset.figure];
    if (typeof make !== 'function' || !rec.visible || rec.handle || live.get(el) !== rec)
        return;
    try {
        rec.handle = make(el, {
            theme: 'dark',
            intensity: intensityOf(el),
            label: el.dataset.label || undefined,
            play: el.classList.contains('hero') && !reduced.matches,
        });
    }
    catch (err) {
        console.warn('hairline:', err);
    }
}
function release(rec) {
    try {
        rec.handle?.destroy();
    }
    catch { }
    rec.handle = null;
}
function unmount(el) {
    const rec = live.get(el);
    if (!rec)
        return;
    rec.io.disconnect();
    release(rec);
    live.delete(el);
}
let haptic = null;
document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !e.target.closest?.('.k-hairline'))
        return;
    const el = e.target.closest('.k-hairline');
    if (el._ticked)
        return;
    el._ticked = true;
    (haptic ||= import('/haptic.js').then((m) => m.haptic || m.default).catch(() => null)).then((h) => h?.light?.());
}, { passive: true });
function scan(root = document) {
    if (root.matches?.('.k-hairline[data-figure]'))
        mount(root);
    root.querySelectorAll?.('.k-hairline[data-figure]').forEach(mount);
}
function sweep() {
    for (const el of live.keys())
        if (!el.isConnected)
            unmount(el);
}
reduced.addEventListener?.('change', () => {
    for (const [el, rec] of live) {
        if (!rec.handle)
            continue;
        release(rec);
        if (rec.visible)
            draw(el, rec);
    }
});
new MutationObserver((muts) => {
    for (const m of muts)
        m.addedNodes.forEach((n) => n.nodeType === 1 && scan(n));
    if (muts.some((m) => m.removedNodes.length))
        sweep();
}).observe(document.documentElement, { childList: true, subtree: true });
scan();
