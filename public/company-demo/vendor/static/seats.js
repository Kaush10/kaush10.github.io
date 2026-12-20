import { avatar, esc } from './ui.js';
import { stableHTML } from './stable-html.js';
export function seatsHtml({ max, n, min = 1, people = [], label = (i, p) => `${i}${p ? `, ${p.name} here` : ''}`, disabled = false, compact = false }) {
    return Array.from({ length: max }, (_, k) => {
        const i = k + 1, p = people[k];
        const cls = ['k-seat', i <= n ? 'on' : '', p ? 'busy' : '', i < min ? 'min' : ''].filter(Boolean).join(' ');
        if (compact)
            return `<span class="${cls}" data-seat="${i}" aria-hidden="true"${p?.ring ? ` style="--ring:${esc(p.ring)}"` : ''}>${p ? avatar(p) : ''}</span>`;
        return `<button type="button" class="${cls}" data-seat="${i}" data-hit44 aria-pressed="${i === n}" aria-label="${esc(label(i, p))}"`
            + `${p?.ring ? ` style="--ring:${esc(p.ring)}"` : ''}${disabled || i < min ? ' disabled' : ''}>${p ? avatar(p) : ''}</button>`;
    }).join('');
}
const compactControls = new WeakMap();
export function setSeats(el, opts) {
    el.classList.add('k-seats');
    el.style.setProperty('--n', String(Math.max(0, Math.min(opts.n, opts.max))));
    el.style.setProperty('--max', String(opts.max));
    stableHTML(el, seatsHtml(opts));
    if (opts.compact) {
        el.classList.add('sm');
        el.setAttribute('role', 'slider');
        el.tabIndex = opts.disabled ? -1 : 0;
        for (const [key, value] of Object.entries({ 'aria-valuemin': opts.min ?? 1, 'aria-valuemax': opts.max,
            'aria-valuenow': opts.n, 'aria-valuetext': `Crew of ${opts.n} at once`, 'aria-disabled': !!opts.disabled }))
            el.setAttribute(key, String(value));
        let control = compactControls.get(el);
        if (!control) {
            control = { opts };
            const choose = n => {
                const o = control.opts, value = Math.max(o.min ?? 1, Math.min(o.max, n));
                if (!o.disabled && value !== o.n)
                    o.onChange?.(value);
            };
            el.addEventListener('click', event => {
                const seat = event.target.closest('[data-seat]');
                if (seat && el.contains(seat))
                    choose(Number(seat.dataset.seat));
                else if (event.detail && Number.isFinite(event.clientX)) {
                    let nearest, distance = Infinity;
                    for (const cell of el.querySelectorAll('[data-seat]')) {
                        const box = cell.getBoundingClientRect(), delta = Math.abs(event.clientX - box.left - box.width / 2);
                        if (delta <= distance) {
                            nearest = Number(cell.dataset.seat);
                            distance = delta;
                        }
                    }
                    if (nearest)
                        choose(nearest);
                }
            });
            el.addEventListener('keydown', event => {
                const o = control.opts, value = { ArrowLeft: o.n - 1, ArrowDown: o.n - 1,
                    ArrowRight: o.n + 1, ArrowUp: o.n + 1, Home: o.min ?? 1, End: o.max }[event.key];
                if (value !== undefined) {
                    event.preventDefault();
                    choose(value);
                }
            });
            compactControls.set(el, control);
        }
        control.opts = opts;
    }
}
