import { esc } from './ui.js';
let current = null;
export const closePop = () => current?.close();
const phone = () => document.body.classList.contains('ph');
export const menuItem = ({ id, label, icon = '', sub = '', keys = '', on = false, danger = false, attr = '' }) => `<button type="button" class="k-menu-item${danger ? ' mail-danger' : ''}" role="menuitem" data-pick="${esc(id)}"${on ? ' aria-checked="true"' : ''}${attr ? ' ' + attr : ''}><span class="k-menu-mark">${icon}</span><b>${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}${keys ? `<kbd class="k-kbd-group mail-pop-keys"><kbd class="k-kbd">${esc(keys)}</kbd></kbd>` : `<span class="k-menu-check"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span>`}</button>`;
export const menuLabel = text => `<div class="k-menu-label">${esc(text)}</div>`;
export const menuSep = '<div class="k-menu-sep"></div>';
export function openPop(anchor, { html, label = '', width = 300, side = 'below', align = 'start', onPick, onOpen, onClose, times = false, keepOpen = false, x = null, y = null, dock = phone() }) {
    if (current) {
        const same = current.anchor === anchor;
        current.close();
        if (same && anchor)
            return null;
    }
    const box = document.createElement('div');
    box.className = times ? 'k-menu mail-pop mail-times' : 'k-menu mail-pop';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', label);
    box.setAttribute('popover', 'manual');
    box.tabIndex = -1;
    box.style.setProperty('--mail-pop-w', `${width}px`);
    box.innerHTML = html;
    document.body.append(box);
    box.showPopover();
    const docked = dock;
    if (docked) {
        box.classList.add('dock');
        box.insertAdjacentHTML('afterbegin', '<span class="mail-grab" aria-hidden="true"></span>');
    }
    else {
        const r = anchor ? anchor.getBoundingClientRect() : { left: x, right: x, top: y, bottom: y, width: 0, height: 0 }, w = box.offsetWidth, h = box.offsetHeight;
        const room = { below: innerHeight - r.bottom - 12, above: r.top - 12 };
        const down = side === 'below' ? room.below >= Math.min(h, 280) || room.below >= room.above : room.above < Math.min(h, 280);
        let left = align === 'end' ? r.right - w : align === 'center' ? r.left + r.width / 2 - w / 2 : r.left;
        left = Math.max(12, Math.min(left, innerWidth - w - 12));
        const top = down ? r.bottom + 8 : Math.max(12, r.top - 8 - Math.min(h, room.above));
        box.style.setProperty('--mail-pop-x', `${left}px`);
        box.style.setProperty('--mail-pop-y', `${top}px`);
        box.style.setProperty('--mail-pop-max', `${Math.max(160, down ? room.below - 8 : room.above - 8)}px`);
        box.style.setProperty('--mail-pop-ox', `${Math.round(r.left + r.width / 2 - left)}px`);
        box.style.setProperty('--mail-pop-oy', down ? '-8px' : 'calc(100% + 8px)');
    }
    anchor?.setAttribute('aria-expanded', 'true');
    let closed = false;
    const close = (focus = true) => {
        if (closed)
            return;
        closed = true;
        document.removeEventListener('pointerdown', outside, true);
        document.removeEventListener('keydown', keys, true);
        anchor?.setAttribute('aria-expanded', 'false');
        if (current?.box === box)
            current = null;
        const end = () => { try {
            box.hidePopover();
        }
        catch { } box.remove(); };
        box.classList.add('leaving');
        const a = box.animate(docked ? [{ transform: 'none', opacity: 1 }, { transform: 'translateY(24px)', opacity: 0 }] : [{ transform: 'none', opacity: 1 }, { transform: 'scale(.97)', opacity: 0 }], { duration: 120, easing: 'ease-in', fill: 'forwards' });
        a.onfinish = end;
        a.oncancel = end;
        if (focus && anchor?.isConnected)
            anchor.focus({ preventScroll: true });
        onClose?.();
    };
    const outside = e => { if (!box.contains(e.target) && !anchor?.contains(e.target))
        close(false); };
    const keys = e => {
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopImmediatePropagation();
            return close();
        }
        if (!['ArrowDown', 'ArrowUp'].includes(e.key) || !box.contains(document.activeElement))
            return;
        const items = [...box.querySelectorAll('.k-menu-item:not(:disabled)')], at = items.indexOf(document.activeElement);
        if (!items.length)
            return;
        e.preventDefault();
        items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    };
    setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
    document.addEventListener('keydown', keys, true);
    box.addEventListener('click', e => {
        const pick = e.target.closest('[data-pick]');
        if (!pick || pick.disabled)
            return;
        if (!keepOpen)
            close(false);
        onPick?.(pick.dataset.pick, pick);
    });
    if (docked) {
        let start = null, dy = 0;
        box.addEventListener('pointerdown', e => { if (box.scrollTop <= 0 && !e.target.closest('input,textarea')) {
            start = e.clientY;
            dy = 0;
        } });
        box.addEventListener('pointermove', e => { if (start == null)
            return; dy = Math.max(0, e.clientY - start); if (dy > 6)
            box.style.setProperty('--k-pop-y', `${dy}px`); });
        const end = () => { if (start == null)
            return; start = null; if (dy > 70)
            close(false);
        else
            box.style.removeProperty('--k-pop-y'); };
        box.addEventListener('pointerup', end);
        box.addEventListener('pointercancel', end);
    }
    current = { box, anchor, close };
    onOpen?.(box, close);
    (box.querySelector('[autofocus]') || box.querySelector('[aria-checked="true"]') || (anchor ? box.querySelector('.k-menu-item:not(:disabled)') : null) || box).focus({ preventScroll: true });
    return current;
}
