import { keyRows } from './shortcuts.js';
const DELAY = 600, WARM = 400, GAP = 4, EDGE = 8;
let tip = null, owner = null, timer = 0, frame = 0, warmUntil = 0;
const fine = () => matchMedia('(hover: hover) and (pointer: fine)').matches;
const available = el => el?.isConnected && !el.closest('[hidden],[inert]') && el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible';
function tipEl() {
    if (tip?.isConnected)
        return tip;
    tip = document.createElement('div');
    tip.className = 'k-tip';
    tip.id = 'k-tip';
    tip.setAttribute('role', 'tooltip');
    if ('popover' in tip)
        tip.popover = 'manual';
    document.body.append(tip);
    return tip;
}
const words = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
export function adoptTitle(el) {
    if (!el?.hasAttribute?.('title') || el.namespaceURI === 'http://www.w3.org/2000/svg' && !el.closest('a,button'))
        return;
    const t = el.getAttribute('title').trim();
    el.removeAttribute('title');
    if (!t)
        return;
    if (!el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby') && !el.textContent.trim())
        el.setAttribute('aria-label', t);
}
export const adoptTitles = (root) => { if (root?.nodeType === 1)
    adoptTitle(root); root?.querySelectorAll?.('[title]').forEach(adoptTitle); };
const ICON = 'button[aria-label],a[aria-label],[role=button][aria-label],summary[aria-label],[role=img][aria-label]';
const bare = (s) => words(s).replace(/(…|\.\.\.)$/, '').trim();
const repeats = (tip, text) => { const a = bare(tip), b = bare(text); return !!b && (b.includes(a) || a.includes(b) || a.length >= 24 && b.includes(a.slice(0, 24))); };
export const tipFor = (el) => {
    if (el?.getAttribute?.('data-keys'))
        return el.getAttribute('aria-label') || (keyRows(el.getAttribute('data-keys')) ? el.getAttribute('data-keys') : '');
    const t = el?.getAttribute?.('data-tip') || (el?.matches?.(ICON) && !words(el.textContent) ? el.getAttribute('aria-label') : '');
    return t && !repeats(t, el.textContent) ? t : '';
};
function carrier(node) {
    if (node?.nodeType === 1)
        adoptTitle(node);
    const el = node?.closest?.(`[data-keys],[data-tip],[title],${ICON}`);
    if (!el || el.closest('.k-tip'))
        return null;
    adoptTitle(el);
    return tipFor(el) ? el : null;
}
function place(el) {
    if (owner !== el)
        return;
    if (!available(el))
        return hide(true);
    const t = tipEl(), r = el.getBoundingClientRect();
    const keys = el.getAttribute('data-keys');
    if (keys && matchMedia('(hover: hover) and (pointer: fine)').matches)
        t.innerHTML = keyRows(keys, undefined, el.getAttribute('aria-label'));
    else
        t.textContent = tipFor(el);
    if (t.showPopover) {
        if (t.matches(':popover-open'))
            t.hidePopover();
        t.showPopover();
    }
    const w = t.offsetWidth, h = t.offsetHeight;
    const below = r.top - h - GAP < EDGE;
    t.style.left = `${Math.round(Math.min(Math.max(EDGE, r.left + r.width / 2 - w / 2), innerWidth - w - EDGE))}px`;
    t.style.top = `${Math.round(below ? r.bottom + GAP : r.top - h - GAP)}px`;
    t.style.transformOrigin = below ? 'top center' : 'bottom center';
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
        frame = 0;
        if (owner !== el)
            return;
        if (available(el))
            t.classList.add('on');
        else
            hide(true);
    });
    el.setAttribute('aria-describedby', t.id);
    if (el.hasAttribute('data-tip-toggle'))
        el.setAttribute('aria-expanded', 'true');
}
function show(el, instant = false) {
    if (!available(el))
        return hide(true);
    if (owner === el)
        return;
    hide(true);
    owner = el;
    timer = setTimeout(() => place(el), instant || Date.now() < warmUntil ? 0 : DELAY);
}
function hide(quiet = false) {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    frame = 0;
    if (!owner)
        return;
    if (tip?.classList.contains('on'))
        warmUntil = Date.now() + WARM;
    owner.removeAttribute('aria-describedby');
    if (owner.hasAttribute('data-tip-toggle'))
        owner.setAttribute('aria-expanded', 'false');
    owner = null;
    if (!tip)
        return;
    tip.classList.remove('on');
    if (quiet && tip.hidePopover && tip.matches(':popover-open'))
        tip.hidePopover();
}
if (typeof document !== 'undefined' && document.body && document.documentElement?.dataset && !document.documentElement.dataset.tips) {
    document.documentElement.dataset.tips = '1';
    const input = document.documentElement.dataset;
    const pointer = e => {
        if (!e.pointerType)
            return;
        if (input.kPointer !== e.pointerType)
            input.kPointer = e.pointerType;
        if (input.kInput !== 'pointer')
            input.kInput = 'pointer';
    };
    document.addEventListener('pointerdown', pointer, { capture: true, passive: true });
    document.addEventListener('pointerover', e => { if (e.pointerType === 'touch')
        pointer(e); }, { capture: true, passive: true });
    document.addEventListener('pointermove', e => {
        if (e.pointerType !== 'touch' && (e.movementX || e.movementY || input.kPointer === 'touch'))
            pointer(e);
    }, { capture: true, passive: true });
    document.addEventListener('keydown', () => { if (input.kInput !== 'keyboard')
        input.kInput = 'keyboard'; }, true);
    adoptTitles(document.body);
    new MutationObserver((list) => {
        for (const m of list) {
            if (m.type === 'attributes') {
                if (m.attributeName === 'title')
                    adoptTitle(m.target);
            }
            else
                for (const n of m.addedNodes)
                    adoptTitles(n);
        }
        if (owner && (!owner.isConnected || list.some(m => m.type === 'attributes' && m.target.contains(owner))) && !available(owner))
            hide(true);
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['title', 'hidden', 'inert', 'class', 'style', 'open'] });
    document.addEventListener('pointerover', (e) => {
        if (e.pointerType !== 'mouse' && e.pointerType !== 'pen' || !fine())
            return;
        const el = carrier(e.target);
        if (el)
            show(el);
        else if (owner && !owner.contains(e.target))
            hide();
    }, true);
    document.addEventListener('pointerout', (e) => {
        if (e.pointerType === 'touch' && owner?.hasAttribute('data-tip-toggle'))
            return;
        if (owner && !owner.contains(e.relatedTarget))
            hide();
    }, true);
    document.addEventListener('focusin', (e) => { const el = carrier(e.target); if (el && input.kInput !== 'pointer' && el.matches(':focus-visible'))
        show(el, true); }, true);
    document.addEventListener('focusout', () => hide(), true);
    document.addEventListener('pointerdown', e => {
        if (e.target.closest?.('[data-tip-toggle]') === owner)
            return;
        hide(true);
    }, { capture: true, passive: true });
    document.addEventListener('click', e => {
        const el = e.target.closest?.('[data-tip-toggle]');
        const showing = el && owner === el && tip?.classList.contains('on');
        hide(true);
        if (el && !showing && tipFor(el))
            show(el, true);
    }, { capture: true, passive: true });
    document.addEventListener('keydown', e => {
        if (['Enter', ' '].includes(e.key) && e.target.closest?.('[data-tip-toggle]') === owner)
            return;
        hide(true);
    }, { capture: true, passive: true });
    document.addEventListener('wheel', () => hide(true), { capture: true, passive: true });
    let px = -1, py = -1;
    document.addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; }, { capture: true, passive: true });
    document.addEventListener('scroll', () => {
        if (!owner)
            return;
        if (!owner.contains(document.elementFromPoint(px, py)))
            hide(true);
        else if (tip?.classList.contains('on'))
            place(owner);
    }, { capture: true, passive: true });
    addEventListener('blur', () => hide(true));
}
