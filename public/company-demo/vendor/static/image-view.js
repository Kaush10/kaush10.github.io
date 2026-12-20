const DOM = typeof addEventListener === 'function' && typeof document?.addEventListener === 'function';
let viewer = null;
const pops = new Set();
export const setViewerPop = (fn) => { pops.add(fn); };
if (DOM)
    addEventListener('popstate', (e) => { for (const fn of pops) {
        fn(e);
        if (e.cancelBubble)
            break;
    } }, true);
const load = () => viewer ??= import('./image-viewer.js').catch(error => { viewer = null; throw error; });
export const openViewer = (images, startIndex = 0) => load().then(m => m.openViewer(images, startIndex));
function fromImg(img) {
    const group = img.closest('[data-view-group],.k-prose');
    const all = group ? [...group.querySelectorAll('img[data-view],[data-view-src]')] : [img];
    const source = x => x.dataset.viewSrc || x.dataset.src || x.currentSrc || x.src;
    const unique = all.filter((x, n) => all.findIndex(y => source(x) === source(y)) === n);
    return { images: unique.map((x) => ({ src: source(x), alt: x.dataset.viewName || x.alt, video: x.hasAttribute('data-view-video'), poster: x.hasAttribute('data-view-video') ? x.querySelector('img')?.src : undefined })), index: Math.max(0, unique.findIndex(x => source(x) === source(img))) };
}
const show = (img) => { const { images, index } = fromImg(img); openViewer(images, index).catch(() => { }); };
if (DOM) {
    document.addEventListener('pointerdown', (e) => { if (e.target.closest?.('img[data-view],[data-view-src]'))
        load().catch(() => { }); }, { capture: true, passive: true });
    document.addEventListener('click', (e) => {
        const img = e.target.closest?.('img[data-view],[data-view-src]');
        if (!img)
            return;
        e.preventDefault();
        e.stopPropagation();
        img.focus?.({ preventScroll: true });
        show(img);
    }, true);
    document.addEventListener('keydown', (e) => {
        if ((e.key !== 'Enter' && e.key !== ' ') || !e.target.matches?.('img[data-view],[data-view-src]'))
            return;
        e.preventDefault();
        show(e.target);
    });
}
