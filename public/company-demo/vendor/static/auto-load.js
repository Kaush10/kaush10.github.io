export const listEnd = (attribute, label = 'Earlier items') => `<p class="k-faint" ${attribute} role="status" aria-live="polite">${label} load as you scroll</p>`;
export function autoLoad(container, selector, load, { root } = {}) {
    if (typeof IntersectionObserver !== 'function')
        return () => { };
    let observer, target, busy = false, stopped = false, failed = false;
    const refresh = (force = false) => {
        if (stopped || busy)
            return;
        const next = container.querySelector(selector);
        if (!force && next === target)
            return;
        observer?.disconnect();
        target = next;
        if (!target || failed)
            return;
        let pane = root;
        if (pane === undefined) {
            pane = target.parentElement;
            while (pane && !/(auto|scroll)/.test(getComputedStyle(pane).overflowY))
                pane = pane.parentElement;
        }
        observer = new IntersectionObserver(entries => {
            if (entries.some(e => e.target === target && e.isIntersecting))
                advance();
        }, { root: pane === document.body || pane === document.documentElement ? null : pane, rootMargin: '240px 0px' });
        observer.observe(target);
    };
    const advance = async () => {
        if (stopped || busy || failed || !target?.isConnected || target.closest('[hidden],[inert]'))
            return;
        busy = true;
        const current = target;
        const text = current.textContent;
        current.textContent = 'Loading earlier items…';
        try {
            if (await load() === false)
                throw Error('Page unavailable');
        }
        catch {
            if (!stopped && current.isConnected) {
                failed = true;
                current.textContent = 'Earlier items couldn’t load. ';
                const retry = document.createElement('button');
                retry.type = 'button';
                retry.className = 'k-btn ghost';
                retry.textContent = 'Try again';
                retry.onclick = () => { failed = false; current.textContent = text; advance(); };
                current.append(retry);
            }
        }
        finally {
            busy = false;
            if (!stopped && !failed) {
                if (current.isConnected)
                    current.textContent = text;
                refresh(true);
            }
        }
    };
    const changes = new MutationObserver(() => refresh());
    changes.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    refresh();
    return () => { stopped = true; observer?.disconnect(); changes.disconnect(); };
}
export function keepPrepend(pane, draw) {
    const top = pane.scrollTop, height = pane.scrollHeight;
    draw();
    pane.scrollTop = top + pane.scrollHeight - height;
}
