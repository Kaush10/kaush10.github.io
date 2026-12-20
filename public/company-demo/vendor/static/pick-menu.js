import { esc, ICONS } from './ui.js';
import { openSheet } from './phone/sheet.js';
import { leave } from './motion.js';
let open = null;
export function pickMenu(chip, { label = '', value = '', sections = [], onPick = () => { }, onToggle = () => { }, appearance = 'default' } = {}) {
    if (open) {
        const was = open.chip;
        open.close();
        if (was === chip)
            return;
    }
    const phone = document.body.classList.contains('ph');
    const on = (v) => (Array.isArray(value) ? value.includes(v) : v === value);
    const box = document.createElement('div');
    box.className = `k-menu k-pick-menu${appearance === 'settings' ? ' k-settings-menu' : ''}`;
    box.setAttribute('role', 'menu');
    box.setAttribute('aria-label', label);
    box.innerHTML = sections.filter((s) => s.items.length).map((s, i) => `${i ? '<div class="k-menu-sep"></div>' : ''}${s.label ? `<div class="k-menu-label">${esc(s.label)}</div>` : ''}${s.items.map((it) => it.toggle ?
        `<button type="button" class="k-menu-item" role="menuitemcheckbox" aria-checked="${!!it.on}" data-toggle="${esc(it.value)}"><span class="k-menu-mark">${it.mark || ''}</span><b>${esc(it.label)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}<span class="k-menu-switch" aria-hidden="true"></span></button>` :
        `<button type="button" class="k-menu-item" role="menuitemradio" aria-checked="${on(it.value)}" data-pick="${esc(it.value)}"${it.disabled ? ' disabled' : ''}><span class="k-menu-mark">${it.mark || ''}</span><b>${esc(it.label)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}<span class="k-menu-check">${ICONS.check}</span></button>`).join('')}`).join('');
    let sheet = null;
    const done = () => {
        document.removeEventListener('pointerdown', outside, true);
        chip.setAttribute('aria-expanded', 'false');
        if (chip.isConnected)
            chip.focus({ preventScroll: true });
        if (open?.box === box)
            open = null;
    };
    let closed = false;
    const close = () => { if (closed)
        return; closed = true; if (sheet)
        return sheet.close(); leave(box, { y: '-4px', scale: 0.98 }); done(); };
    const outside = (e) => { if (!box.contains(e.target) && !chip.contains(e.target))
        close(); };
    if (phone) {
        sheet = openSheet({ title: label, el: box, detents: appearance === 'settings' ? [0.8] : [0.6, 0.92], fit: appearance === 'settings', onClose: done });
        if (appearance === 'settings')
            sheet.el.classList.add('k-settings-sheet');
    }
    else {
        document.body.append(box);
        const r = (appearance === 'settings' ? chip.querySelector('.k-setting-value') : null)?.getBoundingClientRect() || chip.getBoundingClientRect();
        const left = appearance === 'settings' ? r.right - box.offsetWidth + 8 : r.left;
        box.style.setProperty('--k-pick-x', `${Math.max(12, Math.min(left, innerWidth - box.offsetWidth - 12))}px`);
        const below = innerHeight - r.bottom - 16;
        const opensBelow = below >= Math.min(box.offsetHeight, 320) || below > r.top;
        const available = opensBelow ? innerHeight - r.bottom - 20 : r.top - 20;
        box.style.maxHeight = `min(70vh,540px,${Math.max(0, available)}px)`;
        if (opensBelow)
            box.style.top = `${r.bottom + 8}px`;
        else
            box.style.bottom = `${innerHeight - r.top + 8}px`;
        setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
    }
    open = { box, chip, close };
    chip.setAttribute('aria-expanded', 'true');
    box.addEventListener('click', (e) => {
        const sw = e.target.closest('[data-toggle]');
        if (sw) {
            const on = sw.getAttribute('aria-checked') !== 'true';
            sw.setAttribute('aria-checked', String(on));
            return onToggle(sw.dataset.toggle, on);
        }
        const it = e.target.closest('[data-pick]');
        if (!it || it.disabled)
            return;
        const v = it.dataset.pick;
        close();
        if (v !== value)
            onPick(v);
    });
    box.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            return close();
        }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key))
            return;
        const items = [...box.querySelectorAll('.k-menu-item:not(:disabled)')];
        const at = items.indexOf(document.activeElement);
        e.preventDefault();
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items[next]?.focus();
    });
    (box.querySelector('[aria-checked="true"]:not(:disabled)') || box.querySelector('.k-menu-item:not(:disabled)'))?.focus({ preventScroll: true });
    return { close };
}
