import { avatar } from './ui.js';
import { ringHtml } from './company-release-live.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const known = ms => Number.isFinite(ms);
export const mins = ms => ms < 60e3 ? 'under a min' : ms < 3600e3 ? `${Math.round(ms / 60e3)} min` : `${Math.floor(ms / 3600e3)} h ${Math.round(ms % 3600e3 / 60e3)} min`;
const timeText = row => {
    if (row.state === 'hold')
        return known(row.etaMs) ? `up to ${mins(row.etaMs)}` : '';
    if (!known(row.ms))
        return '';
    return known(row.usualMs) ? `${mins(row.ms)} · usually ${mins(row.usualMs)}` : mins(row.ms);
};
const ticketLink = t => t ? `<a href="/apps/company/work/${encodeURIComponent(t.id)}">${esc(t.title || t.id)}</a>` : '';
const face = who => who?.id ? avatar(who, { size: 'xs' }) : '';
const parts = list => list.filter(Boolean).join('<i aria-hidden="true"> · </i>');
const TONE = { over: 'slow', hold: 'hold', wait: 'wait', run: 'run' };
const ring = row => ringHtml({ size: 'sm', tone: TONE[row.state], value: row.state === 'over' ? 1 : row.state === 'run' && known(row.ms) && known(row.usualMs) ? Math.min(0.99, row.ms / row.usualMs) : row.state === 'hold' ? 0 : null });
const behindRow = (row, index) => `<li>${face(row.who)}<span class="rl-slot-who">${index ? '' : '<b>Next</b> '}${parts([esc(row.who?.name), esc(row.job), ticketLink(row.ticket)])}</span><small>${known(row.etaMs) ? `in about ${mins(row.etaMs)}` : known(row.ms) ? `waiting ${mins(row.ms)}` : ''}</small></li>`;
const slotRow = row => `<li data-key="${esc(row.key)}" data-state="${row.state}">${ring(row)}<div class="rl-slot-body"><header><b>${esc(row.lane)}</b><time>${esc(timeText(row))}</time></header>${row.job ? `<p>${face(row.who)}<span class="rl-slot-who">${parts([row.who ? esc(row.who.name) : '', row.job === row.lane ? '' : esc(row.job), ticketLink(row.ticket), row.inLine ? `${row.inLine} in line` : ''])}</span></p>` : '<p><span class="rl-slot-who">Free, next one starting</span></p>'}${row.note ? `<p class="rl-slot-note">${esc(row.note)}</p>` : ''}${row.waiters.length ? `<ul class="rl-slot-behind" aria-label="Waiting behind ${esc(row.lane)}">${row.waiters.map(behindRow).join('')}</ul>` : ''}</div></li>`;
export function waitsHtml(w) {
    const head = n => `<h2 class="rl-head">Running and waiting<span>${n || ''}</span></h2>`;
    const wrap = (n, body) => `<section class="rl-sec" aria-label="Running and waiting">${head(n)}${body}</section>`;
    if (!w)
        return wrap(0, '<span class="k-skel-card" style="--h:64px" aria-hidden="true"></span>');
    if (!w.known)
        return wrap(0, '<p class="rl-empty" data-state="unknown">Can’t read the shared slots right now, so this may not be everything.</p>');
    if (!w.rows.length)
        return wrap(0, `<p class="rl-empty">${w.clear ? 'Nothing running or waiting.' : `Nothing running. ${w.waiting} in line.`}</p>`);
    return wrap(w.running + w.rows.reduce((sum, row) => sum + row.waiters.length, 0), `<ol class="rl-slot-list">${w.rows.map(slotRow).join('')}</ol>`);
}
