export const moreHtml = () => '<div class="ca-more" data-earlier data-key="load-more"><button type="button" data-more-key data-hit44>Load more</button><i aria-hidden="true"></i></div>';
const REST_MS = 350;
export function chatMore(log, load) {
    let rested = 0, pull = 0, busy = false, fall = 0, touch = null;
    const fill = (v) => { pull = v; log.style.setProperty('--more', `${Math.min(100, v)}%`); log.toggleAttribute('data-more-pulling', v > 0); };
    const word = (w) => { const key = log.querySelector('[data-more-key]'); if (key)
        key.textContent = w; };
    const more = async () => {
        if (busy || !log.querySelector('[data-earlier]'))
            return;
        busy = true;
        fill(0);
        word('Loading…');
        let ok = true;
        try {
            ok = await load() !== false;
        }
        catch {
            ok = false;
        }
        busy = false;
        rested = 0;
        word(ok ? 'Load more' : 'Try again');
    };
    const resting = () => { const now = performance.now(); if (log.scrollTop > 1)
        return false; if (!rested)
        rested = now; return now - rested >= REST_MS; };
    const add = (by) => { fill(pull + by); clearTimeout(fall); fall = setTimeout(() => fill(0), 450); if (pull >= 100)
        more(); };
    const onScroll = () => { if (log.scrollTop > 1) {
        rested = 0;
        if (pull)
            fill(0);
    }
    else if (!rested)
        rested = performance.now(); };
    const onWheel = (e) => { if (e.deltaY >= 0 || busy || !log.querySelector('[data-earlier]') || !resting())
        return; e.preventDefault(); add(Math.abs(e.deltaY) * 0.35); };
    const onStart = (e) => { touch = e.touches[0]?.clientY ?? null; };
    const onMove = (e) => { const y = e.touches[0]?.clientY; if (touch == null || y == null)
        return; const by = y - touch; touch = y; if (by > 0 && !busy && log.querySelector('[data-earlier]') && resting())
        add(by * 0.6); };
    const onClick = (e) => { if (e.target.closest('[data-more-key]'))
        more(); };
    log.addEventListener('scroll', onScroll, { passive: true });
    log.addEventListener('wheel', onWheel, { passive: false });
    log.addEventListener('touchstart', onStart, { passive: true });
    log.addEventListener('touchmove', onMove, { passive: true });
    log.addEventListener('click', onClick);
    return () => { clearTimeout(fall); log.removeEventListener('scroll', onScroll); log.removeEventListener('wheel', onWheel); log.removeEventListener('touchstart', onStart); log.removeEventListener('touchmove', onMove); log.removeEventListener('click', onClick); };
}
