const FADE = 24;
export function edgeFade(el, { axis = 'x' } = {}) {
    if (!el || el.dataset.edgeFade)
        return () => { };
    const vertical = axis === 'y', start = vertical ? '--fade-t' : '--fade-l', end = vertical ? '--fade-b' : '--fade-r';
    el.dataset.edgeFade = vertical ? 'y' : '1';
    el.classList.add('k-edge-fade');
    const set = () => {
        const put = (prop, value) => { if (el.style.getPropertyValue(prop) !== value)
            el.style.setProperty(prop, value); };
        if (!el.childElementCount && !el.textContent) {
            put(start, '0px');
            put(end, '0px');
            return;
        }
        const max = vertical ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth;
        const offset = vertical ? el.scrollTop : el.scrollLeft;
        put(start, `${max > 1 ? Math.max(0, Math.min(FADE, offset)) : 0}px`);
        put(end, `${max > 1 ? Math.max(0, Math.min(FADE, max - offset)) : 0}px`);
    };
    el.addEventListener('scroll', set, { passive: true });
    const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(set) : null;
    resize?.observe(el);
    const changes = typeof MutationObserver === 'function' ? new MutationObserver(set) : null;
    changes?.observe(el, { childList: true, subtree: vertical });
    if (el.childElementCount || typeof ResizeObserver !== 'function')
        set();
    return () => { el.removeEventListener('scroll', set); resize?.disconnect(); changes?.disconnect(); delete el.dataset.edgeFade; el.classList.remove('k-edge-fade'); };
}
