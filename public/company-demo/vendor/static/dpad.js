import { esc } from './ui.js';
const ARROW = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const KEYS = [
    ['up', 'Up', 'm6 15 6-6 6 6'],
    ['left', 'Left', 'm15 18-6-6 6-6'],
    ['right', 'Right', 'm9 18 6-6-6-6'],
    ['down', 'Down', 'm6 9 6 6 6-6'],
];
export function dpadHtml({ label = 'Remote', ok = 'OK', disabled = false } = {}) {
    const off = disabled ? ' disabled' : '';
    return `<div class="k-dpad" role="group" aria-label="${esc(label)}">${KEYS.map(([key, name, d]) => `<button type="button" class="k-dpad-key ${key}" data-key="${key}" aria-label="${name}"${off}>${ARROW(d)}</button>`).join('')}`
        + `<button type="button" class="k-dpad-ok" data-key="ok"${off}>${esc(ok)}</button></div>`;
}
