import { haptic } from '../haptic.js';
import { onRoute } from '../router.js';
import { esc } from '../ui.js';
import { time } from '../time-token.js';
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export function openSheet({ title = '', html = '', el = null, detents = [0.5, 0.92], fit = false, onClose } = {}) {
    const scrim = document.createElement('div');
    scrim.className = 'ph-scrim';
    const sheet = document.createElement('section');
    sheet.className = 'ph-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', title || 'Sheet');
    sheet.innerHTML = `<div class="ph-sheet-head" data-drag><span class="ph-grabber" aria-hidden="true"></span>${title ? `<h2 class="ph-sheet-title">${esc(title)}</h2>` : ''}</div><div class="ph-sheet-body"></div>`;
    const body = sheet.querySelector('.ph-sheet-body');
    if (el)
        body.append(el);
    else
        body.innerHTML = html;
    document.body.append(scrim, sheet);
    document.body.classList.add('ph-sheet-open');
    const stops = [...detents].sort((a, b) => a - b);
    let idx = 0;
    let y = 0;
    const H = () => sheet.offsetHeight;
    const hiddenY = () => H() + 8;
    const yFor = (i) => H() * (1 - stops[i] / stops[stops.length - 1]);
    const set = (v, animate) => {
        y = v;
        sheet.style.transition = animate && !reduce() ? 'transform var(--k-sheet-dur) var(--k-spring)' : 'none';
        sheet.style.transform = `translateY(${v}px)`;
        sheet.style.setProperty('--ph-below', `${Math.max(0, Math.round(v))}px`);
        scrim.style.transition = animate ? 'opacity var(--k-sheet-dur) var(--k-spring)' : 'none';
        scrim.style.opacity = String(Math.max(0, Math.min(1, 1 - (v - yFor(0)) / hiddenY() * 1.2)));
    };
    if (fit) {
        stops.splice(0, stops.length - 1);
        sheet.style.maxHeight = `${stops[0] * 100}dvh`;
    }
    else
        sheet.style.height = `${stops[stops.length - 1] * 100}dvh`;
    set(fit ? innerHeight : hiddenY(), false);
    sheet.getBoundingClientRect();
    requestAnimationFrame(() => { if (fit) {
        set(hiddenY(), false);
        sheet.getBoundingClientRect();
    } set(yFor(idx), true); });
    let closed = false;
    function close() {
        if (closed)
            return;
        closed = true;
        scrim.style.pointerEvents = 'none';
        sheet.style.pointerEvents = 'none';
        sheet.setAttribute('inert', '');
        offRoute();
        set(hiddenY(), true);
        scrim.style.opacity = '0';
        document.body.classList.remove('ph-sheet-open');
        setTimeout(() => {
            scrim.remove();
            sheet.remove();
        }, reduce() ? 0 : time(getComputedStyle(sheet).getPropertyValue('--k-sheet-dur'), 380) + 10);
        removeEventListener('keydown', onKey);
        window.visualViewport?.removeEventListener('resize', onVV);
        onClose?.();
    }
    const onKey = (e) => e.key === 'Escape' && close();
    const offRoute = onRoute(close);
    addEventListener('keydown', onKey);
    scrim.addEventListener('click', close);
    let drag = null;
    sheet.addEventListener('touchstart', (e) => {
        const t = e.touches[0];
        const inHead = !!e.target.closest('[data-drag]');
        drag = { startY: t.clientY, startOffset: y, lastY: t.clientY, lastT: e.timeStamp, v: 0, inHead, live: inHead };
    }, { passive: true });
    sheet.addEventListener('touchmove', (e) => {
        if (!drag)
            return;
        const t = e.touches[0];
        const dy = t.clientY - drag.startY;
        if (!drag.live) {
            if (dy > 6 && body.scrollTop <= 0)
                drag.live = true;
            else
                return;
        }
        if (e.cancelable)
            e.preventDefault();
        drag.v = (t.clientY - drag.lastY) / Math.max(1, e.timeStamp - drag.lastT);
        drag.lastY = t.clientY;
        drag.lastT = e.timeStamp;
        const top = yFor(0);
        let next = drag.startOffset + dy;
        if (next < top)
            next = top - Math.sqrt(top - next) * 2;
        set(next, false);
    }, { passive: false });
    const end = (event) => {
        if (!drag?.live) {
            drag = null;
            return;
        }
        const { v } = drag;
        drag = null;
        const projected = y + v * 220;
        const points = [...stops.map((_, i) => ({ i, y: yFor(i) })), { i: -1, y: hiddenY() }];
        const best = points.reduce((a, b) => (Math.abs(b.y - projected) < Math.abs(a.y - projected) ? b : a));
        if (best.i === -1) {
            if (event.type !== 'touchcancel')
                haptic.effect('sheet-snap', event);
            close();
        }
        else {
            if (best.i !== idx && event.type !== 'touchcancel')
                haptic.effect('sheet-snap', event);
            idx = best.i;
            set(best.y, true);
        }
    };
    sheet.addEventListener('touchend', end);
    sheet.addEventListener('touchcancel', end);
    const vv = window.visualViewport;
    const onVV = () => sheet.style.setProperty('--ph-kb', `${Math.max(0, innerHeight - vv.height - vv.offsetTop)}px`);
    vv?.addEventListener('resize', onVV);
    return {
        el: sheet,
        body,
        close,
        detent(i, event) {
            const next = Math.max(0, Math.min(stops.length - 1, i));
            if (next !== idx)
                haptic.effect('sheet-snap', event);
            idx = next;
            set(yFor(idx), true);
        },
    };
}
