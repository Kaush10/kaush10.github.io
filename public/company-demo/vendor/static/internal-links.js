import { SCREEN_ROUTES } from './screen-registry.js';
import { APPLICATIONS, appPath } from './app-contract.js';
export const linkHref = el => el?.getAttribute('data-href') ?? el?.getAttribute('href');
export const LINK_SELECTOR = 'a[href],a[data-href]';
const baseUrl = () => globalThis.companyDemoLocation?.href || 'http://localhost/';
let installed = 0;
export function prepareInternalLinks(root) { if (installed)
    adoptInternalLinks(root); }
export function internalDestination(href, { base = baseUrl(), marked = false } = {}) {
    if (!href || href.startsWith('#'))
        return null;
    try {
        const url = new URL(href, base), origin = new URL(base).origin;
        if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin || /^\/(?:api|static|ds|auth|logout)(?:\/|$)/.test(url.pathname))
            return null;
        const pathname = appPath(url.pathname);
        if (!marked && !SCREEN_ROUTES.some(r => r.pattern.test(pathname)) && !APPLICATIONS.some(a => pathname === a.entry || pathname === a.entry.replace(/\/$/, '')))
            return null;
        return url;
    }
    catch {
        return null;
    }
}
export function adoptInternalLinks(root, { base = baseUrl() } = {}) {
    const links = [...(root?.matches?.(LINK_SELECTOR) ? [root] : []), ...root?.querySelectorAll?.(LINK_SELECTOR) || []];
    for (const el of links) {
        const href = el.getAttribute('href') ?? el.getAttribute('data-href');
        if (el.hasAttribute('download') || !internalDestination(href, { base, marked: el.hasAttribute('data-link') })) {
            if (el.hasAttribute('data-href')) {
                el.removeAttribute('data-href');
                if (!el.hasAttribute('href'))
                    el.setAttribute('href', href);
            }
            continue;
        }
        if (el.getAttribute('data-href') !== href)
            el.setAttribute('data-href', href);
        if (!el.hasAttribute('role'))
            el.setAttribute('role', 'link');
        if (!el.hasAttribute('tabindex'))
            el.setAttribute('tabindex', '0');
        if (!el.hasAttribute('data-link'))
            el.setAttribute('data-link', '');
        if (el.hasAttribute('href'))
            el.removeAttribute('href');
    }
}
export function installInternalLinks({ navigate, prefetch = () => { }, onRoute, document: doc = globalThis.document } = {}) {
    if (!doc?.querySelectorAll)
        return () => { };
    installed++;
    adoptInternalLinks(doc);
    const Observer = doc.defaultView?.MutationObserver || globalThis.MutationObserver;
    const observer = Observer ? new Observer(records => {
        for (const r of records) {
            if (r.type === 'attributes')
                adoptInternalLinks(r.target);
            else
                for (const node of r.addedNodes)
                    if (node.nodeType === 1)
                        adoptInternalLinks(node);
        }
    }) : null;
    observer?.observe(doc.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['href', 'download'] });
    const target = e => {
        const el = e.target.closest?.(LINK_SELECTOR);
        if (!el)
            return null;
        adoptInternalLinks(el);
        return el.hasAttribute('data-href') ? el : null;
    };
    const blocked = el => el.getAttribute('aria-disabled') === 'true';
    const openTab = el => doc.defaultView.open(new URL(linkHref(el), baseUrl()).href, '_blank', 'noopener');
    const modified = e => {
        const el = target(e);
        if (!el || e.defaultPrevented || !(e.button === 1 || e.button === 0 && (e.metaKey || e.ctrlKey || e.shiftKey || el.target && el.target !== '_self')))
            return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!blocked(el))
            openTab(el);
    };
    const click = e => {
        const el = target(e);
        if (!el || e.defaultPrevented || e.button > 0 || e.altKey)
            return;
        e.preventDefault();
        if (!blocked(el))
            navigate(linkHref(el));
    };
    const key = e => {
        if (e.key !== 'Enter' || e.defaultPrevented || e.repeat)
            return;
        const el = target(e);
        if (!el || e.target !== el)
            return;
        e.preventDefault();
        if (!blocked(el))
            el.dispatchEvent(new doc.defaultView.MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, altKey: e.altKey }));
    };
    const warm = e => { const el = target(e); if (el && !blocked(el))
        prefetch(linkHref(el)); };
    let closeMenu = () => { };
    const context = e => {
        const el = target(e);
        if (!el || e.defaultPrevented || blocked(el))
            return;
        e.preventDefault();
        closeMenu();
        const menu = doc.createElement('div');
        menu.className = 'k-menu k-pick-menu';
        menu.setAttribute('role', 'menu');
        menu.setAttribute('aria-label', 'Link actions');
        const add = (label, run) => {
            const button = doc.createElement('button');
            button.type = 'button';
            button.className = 'k-menu-item';
            button.setAttribute('role', 'menuitem');
            const text = doc.createElement('b');
            text.textContent = label;
            button.append(text);
            menu.append(button);
            button.addEventListener('click', run);
            return button;
        };
        add('Open in new tab', () => { openTab(el); closeMenu(); });
        const copy = add('Copy link', async () => {
            try {
                const href = new URL(linkHref(el), baseUrl()).href;
                if (doc.defaultView.navigator.clipboard?.writeText)
                    await doc.defaultView.navigator.clipboard.writeText(href);
                else {
                    const input = doc.createElement('textarea');
                    input.value = href;
                    input.style.position = 'fixed';
                    input.style.opacity = '0';
                    menu.append(input);
                    input.select();
                    try {
                        if (!doc.execCommand('copy'))
                            throw new Error('Copy unavailable');
                    }
                    finally {
                        input.remove();
                    }
                }
                closeMenu();
            }
            catch {
                copy.querySelector('b').textContent = 'Couldn’t copy. Try again.';
                copy.focus();
            }
        });
        menu.setAttribute('popover', 'manual');
        menu.style.margin = '0';
        menu.style.inset = 'auto';
        (el.closest('dialog[open]') || doc.body).append(menu);
        menu.showPopover?.();
        const rect = el.getBoundingClientRect(), view = doc.defaultView;
        const x = e.clientX || rect.left, y = e.clientY || rect.bottom;
        menu.style.left = `${Math.max(8, Math.min(x, view.innerWidth - menu.offsetWidth - 8))}px`;
        menu.style.top = `${Math.max(8, Math.min(y, view.innerHeight - menu.offsetHeight - 8))}px`;
        const outside = event => { if (!menu.contains(event.target))
            closeMenu(); };
        const keys = event => {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                return closeMenu();
            }
            const items = [...menu.querySelectorAll('button')], at = items.indexOf(doc.activeElement);
            if (event.key === 'Tab') {
                closeMenu();
                return;
            }
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key))
                return;
            event.preventDefault();
            items[event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
        };
        closeMenu = () => { menu.remove(); doc.removeEventListener('pointerdown', outside, true); doc.removeEventListener('keydown', keys, true); view.removeEventListener('pagehide', closeMenu); if (el.isConnected)
            el.focus({ preventScroll: true }); closeMenu = () => { }; };
        doc.addEventListener('pointerdown', outside, true);
        doc.addEventListener('keydown', keys, true);
        view.addEventListener('pagehide', closeMenu, { once: true });
        menu.querySelector('button').focus();
    };
    const bindings = [['click', modified, true], ['auxclick', modified, true], ['click', click, false], ['keydown', key, false], ['contextmenu', context, false], ...['pointerover', 'focusin', 'touchstart'].map(name => [name, warm, { passive: true }])];
    for (const [name, fn, options] of bindings)
        doc.addEventListener(name, fn, options);
    const offRoute = onRoute?.(() => closeMenu());
    let disposed = false;
    return () => { if (disposed)
        return; disposed = true; installed--; observer?.disconnect(); closeMenu(); offRoute?.(); for (const [name, fn, options] of bindings)
        doc.removeEventListener(name, fn, options); };
}
