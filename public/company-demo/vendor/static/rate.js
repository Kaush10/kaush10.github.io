import { api } from './api.js';
import { esc, ICONS, toast } from './ui.js';
export function rateHtml(x) {
    const back = x.rating === 'down' && x.sentBack
        ? `<a class="k-rate-note" href="/apps/company/work/${esc(x.sentBack)}" data-link>Sent back${x.owner ? ` to ${esc(x.owner.name)}` : ''}</a>` : '';
    return `<div class="k-rate" data-rate="${esc(x.id)}" role="group" aria-label="Rate it">
    <button type="button" class="k-rate-btn up" data-rate-up aria-pressed="${x.rating === 'up'}" aria-label="Thumbs up">${ICONS.thumbUp}</button>
    <button type="button" class="k-rate-btn down" data-rate-down aria-pressed="${x.rating === 'down'}" aria-label="Thumbs down: send it back">${ICONS.thumbDown}</button>${back}</div>`;
}
const whyHtml = (id) => `<form class="k-rate-why" data-rate-why="${esc(id)}">
  <input class="k-input" name="note" maxlength="1000" autocomplete="off" placeholder="What’s wrong? (optional)" aria-label="What’s wrong (optional)">
  <button class="k-btn primary" type="submit">Send back</button><button class="k-btn ghost" type="button" data-rate-cancel>Cancel</button></form>`;
export function bindRate(root, { find, changed, where = (g) => g }) {
    const send = async (id, rating, note = '') => {
        try {
            const saved = await api('POST', `/api/requests/${encodeURIComponent(id)}/rating`, { rating, note });
            changed(id, saved);
            const owner = find(id)?.owner?.name;
            toast(rating === 'up' ? 'Thanks. Noted as a good one.' : `Sent back${owner ? ` to ${owner}` : ''} as a follow-up.`);
        }
        catch (e) {
            toast(e.status === 403 ? 'Only Kaush can rate deliveries.' : e.message);
        }
    };
    const close = () => root.querySelectorAll('[data-rate-why]').forEach((f) => f.remove());
    const onClick = (e) => {
        const btn = e.target.closest('[data-rate-up], [data-rate-down]');
        if (btn) {
            e.preventDefault();
            e.stopPropagation();
            const group = btn.closest('[data-rate]'), id = group.dataset.rate, x = find(id);
            if (!x)
                return;
            if (btn.matches('[data-rate-up]')) {
                close();
                if (x.rating !== 'up')
                    send(id, 'up');
                return;
            }
            const open = root.querySelector(`[data-rate-why="${CSS.escape(id)}"]`);
            close();
            if (open)
                return;
            where(group).insertAdjacentHTML('afterend', whyHtml(id));
            root.querySelector(`[data-rate-why="${CSS.escape(id)}"] input`)?.focus();
            return;
        }
        if (e.target.closest('[data-rate-cancel]')) {
            e.preventDefault();
            close();
        }
    };
    const onSubmit = (e) => {
        const form = e.target.closest('[data-rate-why]');
        if (!form)
            return;
        e.preventDefault();
        const note = form.querySelector('input').value.trim();
        form.querySelectorAll('button, input').forEach((el) => (el.disabled = true));
        send(form.dataset.rateWhy, 'down', note).finally(() => form.remove());
    };
    root.addEventListener('click', onClick);
    root.addEventListener('submit', onSubmit);
    return () => { root.removeEventListener('click', onClick); root.removeEventListener('submit', onSubmit); };
}
export const rating = (root) => !!root.querySelector('[data-rate-why]');
