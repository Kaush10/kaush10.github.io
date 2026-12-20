import { navigate } from './router.js';
let active = null;
const path = () => globalThis.companyDemoLocation.pathname + globalThis.companyDemoLocation.search + globalThis.companyDemoLocation.hash;
if (typeof window !== 'undefined')
    window.addEventListener('popstate', event => {
        if (!active)
            return;
        const rec = active;
        if (path() === rec.path)
            event.stopImmediatePropagation();
        rec.finish(path() === rec.path && rec.restore !== false, !rec.next);
        if (rec.next)
            navigate(rec.next);
    }, true);
export function cornerPanel(trigger, { label, className = '', width = '380px', html, keyboardTarget = null, onClose = () => { } }) {
    if (trigger?.hasAttribute?.('data-corner-secondary'))
        trigger = trigger.closest('.os-cluster[data-compact]')?.querySelector('[data-header-more]') || trigger;
    const reuse = active && active.path === path();
    active?.finish(false, false);
    const el = document.createElement('dialog');
    el.className = `k-panel ${className}`;
    el.setAttribute('aria-label', label);
    el.tabIndex = -1;
    el.style.setProperty('--panel-w', width);
    el.innerHTML = html;
    [...el.children].forEach((child, i) => child.style.setProperty('--i', i));
    const rec = { el, path: path(), next: null, closing: false };
    const viewport = window.visualViewport;
    let frame = 0, disposed = false;
    const fit = () => {
        frame = 0;
        if (disposed)
            return;
        const full = Math.max(innerHeight, document.documentElement.clientHeight), phone = document.body.classList.contains('ph');
        const keyboard = !!viewport && viewport.scale < 1.01 && full - viewport.height > (phone ? 80 : 40);
        el.style.setProperty('--panel-full', `${full}px`);
        for (const [name, value] of Object.entries({ '--panel-vvh': viewport?.height, '--panel-vvt': viewport?.offsetTop, '--panel-bottom': Math.max(0, full - (viewport?.height || full) - (viewport?.offsetTop || 0)) })) {
            if (keyboard)
                el.style.setProperty(name, `${value}px`);
            else
                el.style.removeProperty(name);
        }
        el.toggleAttribute('data-panel-keyboard', keyboard);
        const target = keyboard && keyboardTarget ? el.querySelector(keyboardTarget) : null;
        const composing = !!target && target.contains(document.activeElement);
        el.toggleAttribute('data-panel-compose', composing);
        if (composing) {
            const padding = parseFloat(getComputedStyle(el).paddingBottom) || 0;
            let top = 0;
            for (let node = target; node && node !== el; node = node.offsetParent)
                top += node.offsetTop;
            el.style.setProperty('--panel-focus-h', `${top + target.offsetHeight + padding + el.offsetHeight - el.clientHeight}px`);
            el.scrollTop = Math.max(0, top + target.offsetHeight + padding - el.clientHeight);
        }
        else
            el.style.removeProperty('--panel-focus-h');
    };
    const queueFit = () => { if (!disposed && !frame)
        frame = requestAnimationFrame(fit); };
    const stopFit = () => {
        disposed = true;
        cancelAnimationFrame(frame);
        for (const type of ['resize', 'scroll'])
            viewport?.removeEventListener(type, queueFit);
        window.removeEventListener('resize', queueFit);
        el.removeEventListener('focusin', queueFit);
        el.removeEventListener('focusout', queueFit);
    };
    const restoration = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    const positions = [...new Set([document.scrollingElement, ...document.querySelectorAll('.ph-screen:not([inert]) .ph-scroll,.desk-frame')])].filter(Boolean).map(node => [node, node.scrollTop, node.scrollLeft]);
    const away = event => {
        const r = el.getBoundingClientRect();
        if (!el.contains(event.target) && !trigger.contains(event.target) || event.target === el && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom))
            close(null, { restore: !event.target.closest('button,a,input,textarea,select') });
    };
    const key = event => { if (event.key === 'Escape') {
        event.preventDefault();
        close();
    } };
    const finish = rec.finish = (restore = true, animate = true) => {
        if (active === rec)
            active = null;
        stopFit();
        document.removeEventListener('pointerdown', away, true);
        document.removeEventListener('keydown', key, true);
        trigger.setAttribute('aria-expanded', 'false');
        onClose();
        history.scrollRestoration = restoration;
        let removed = false;
        const remove = () => { if (removed)
            return; removed = true; el.close(); el.remove(); if (restore && !active && trigger.isConnected)
            trigger.focus({ preventScroll: true }); };
        if (animate) {
            el.classList.add('closing');
            el.addEventListener('animationend', remove, { once: true });
            setTimeout(remove, 200);
        }
        else
            remove();
        if (restore) {
            for (const [node, top, left] of positions)
                if (node.isConnected) {
                    node.scrollTop = top;
                    node.scrollLeft = left;
                }
        }
    };
    const close = (next = null, { restore = true } = {}) => {
        if (rec.closing || active !== rec)
            return;
        rec.closing = true;
        rec.next = next;
        rec.restore = restore;
        if (history.state?.osCornerPanel)
            history.back();
        else {
            finish();
            if (next)
                navigate(next);
        }
    };
    document.body.append(el);
    document.body.classList.contains('ph') ? el.showModal() : el.show();
    for (const type of ['resize', 'scroll'])
        viewport?.addEventListener(type, queueFit);
    window.addEventListener('resize', queueFit);
    el.addEventListener('focusin', queueFit);
    el.addEventListener('focusout', queueFit);
    queueFit();
    el.focus({ preventScroll: true });
    trigger.setAttribute('aria-expanded', 'true');
    if (!reuse)
        history.pushState({ ...history.state, osCornerPanel: true }, '', rec.path);
    active = rec;
    el.addEventListener('cancel', event => { event.preventDefault(); close(); });
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', key, true);
    return { el, close, destroy: () => finish(false, false) };
}
