import { countTo } from './motion.js';
import { adoptTitles } from './tooltip.js';
import { prepareInternalLinks, linkHref } from './internal-links.js';
const keyOf = (n) => (n.nodeType === 1 ? n.getAttribute('data-id') ?? n.getAttribute('data-key') : null);
const SKEL = '.k-skeleton, .k-loading, [data-loading]';
const holds = (n) => n.nodeType === 1 && (n.matches(SKEL) || !!n.querySelector(SKEL));
const counts = (el) => el?.nodeType === 1 && el.matches('.k-num, [data-count]');
const copy = (node, body, rows) => {
    const fresh = node.cloneNode(true);
    if (rows)
        for (const row of fresh.querySelectorAll?.('[data-id], [data-key]') || [])
            row._stableRowHTML = row.innerHTML;
    if (body != null)
        fresh._stableRowHTML = body;
    return fresh;
};
export function htmlFragment(html, { rows = false } = {}) {
    const template = document.createElement('template');
    template.innerHTML = html;
    adoptTitles(template.content);
    prepareInternalLinks(template.content);
    if (rows)
        for (const row of template.content.querySelectorAll('[data-id], [data-key]'))
            row._stableRowHTML = row.innerHTML;
    return template.content;
}
export function stableHTML(root, html, { rows = false, parts } = {}) {
    if (root._viewHTML === html)
        return [];
    if (!root.childNodes || typeof document === 'undefined' || typeof document.createElement !== 'function') {
        root.innerHTML = html;
        root._viewHTML = html;
        return [];
    }
    const added = [];
    const groups = parts?.map(text => {
        const kept = root._stableParts?.get(text)?.shift();
        const nodes = kept?.every(node => node.parentNode === root) ? kept : [...htmlFragment(text).childNodes];
        return { text, nodes };
    });
    const fragment = groups ? { childNodes: groups.flatMap(group => group.nodes) } : htmlFragment(html);
    let syncedTop;
    function sync(parent, next, top = false) {
        if (counts(parent) && next.childNodes.length === 1 && next.firstChild.nodeType === 3) {
            countTo(parent, parent.textContent, next.firstChild.nodeValue);
            return;
        }
        const all = [...parent.childNodes];
        const injected = parent._decorated && parent.firstChild?.nodeType === 1 && parent.firstChild.classList.contains('k-orb') ? parent.firstChild : null;
        const kept = (n) => n.nodeType === 1 && (n === injected || n.hasAttribute('data-k-keep'));
        const firstOwn = all.findIndex((n) => !kept(n));
        const lead = all.filter((n, i) => kept(n) && (firstOwn < 0 || i < firstOwn)), tail = all.filter((n) => kept(n) && !lead.includes(n));
        const before = all.filter((n) => !kept(n));
        const beforeSet = new Set(before);
        const after = [...next.childNodes];
        const keyed = new Map();
        for (const n of before) {
            const k = keyOf(n);
            if (k != null)
                keyed.set(k, [...(keyed.get(k) || []), n]);
        }
        const used = new Set();
        let plain = 0;
        const plainBefore = before.filter((n) => keyOf(n) == null);
        const out = after.map((b) => {
            const k = keyOf(b);
            const paired = k != null ? keyed.get(k)?.shift() : plainBefore[plain++];
            const a = beforeSet.has(b) ? b : paired;
            if (a === b) {
                used.add(a);
                return a;
            }
            const body = rows && k != null ? b.innerHTML : null;
            const sameBody = body != null && a?._stableRowHTML === body;
            if (!a || used.has(a) || (!sameBody && holds(a)))
                return copy(b, body, rows);
            if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName)
                return copy(b, body, rows);
            if (a.nodeType !== 1) {
                if (a.nodeValue !== b.nodeValue) {
                    a.nodeValue = b.nodeValue;
                }
                used.add(a);
                return a;
            }
            if (linkHref(a) !== linkHref(b))
                return copy(b, body, rows);
            if (a.matches('.k-pill.live, .k-thinking, .k-orb') !== b.matches('.k-pill.live, .k-thinking, .k-orb'))
                return copy(b, body, rows);
            used.add(a);
            if (b.classList.contains('k-orb')) {
                for (const name of ['data-state', 'data-orb', 'style'])
                    if (b.hasAttribute(name) && a.getAttribute(name) !== b.getAttribute(name))
                        a.setAttribute(name, b.getAttribute(name));
                return a;
            }
            for (const attr of [...a.attributes])
                if (!b.hasAttribute(attr.name) && !(attr.name === 'open' && b.matches('details[data-k-disclosure]')) && attr.name !== 'data-k-off' && attr.name !== 'data-k-layer' && attr.name !== 'data-settling' && attr.name !== 'data-flash' && !(attr.name === 'aria-describedby' && attr.value === 'k-tip'))
                    a.removeAttribute(attr.name);
            for (const attr of [...b.attributes])
                if (a.getAttribute(attr.name) !== attr.value)
                    a.setAttribute(attr.name, attr.value);
            if (a.nodeName === 'INPUT' && (a.type === 'checkbox' || a.type === 'radio'))
                a.checked = b.checked;
            if (!a.hasAttribute('data-k-own') && !sameBody)
                sync(a, b);
            if (body != null)
                a._stableRowHTML = body;
            return a;
        });
        const gone = new Set(before.filter((a) => !used.has(a)).map((a) => a.textContent.trim()));
        for (const a of before)
            if (!used.has(a))
                a.remove();
        if (top) {
            syncedTop = out;
            for (const n of out)
                if (n.nodeType === 1 && !beforeSet.has(n) && !gone.has(n.textContent.trim()))
                    added.push(n);
        }
        let at = parent.firstChild;
        for (const n of [...lead, ...out, ...tail]) {
            if (n === at) {
                at = at.nextSibling;
                continue;
            }
            parent.insertBefore(n, at);
        }
    }
    sync(root, fragment, true);
    if (groups) {
        const cache = new Map();
        let at = 0;
        for (const group of groups) {
            if (!cache.has(group.text))
                cache.set(group.text, []);
            cache.get(group.text).push(syncedTop.slice(at, at + group.nodes.length));
            at += group.nodes.length;
        }
        root._stableParts = cache;
    }
    else
        root._stableParts = null;
    root._viewHTML = html;
    return added;
}
export const patchHTML = stableHTML;
