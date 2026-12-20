import { api } from './api.js';
import { avatar, esc, fmtCompact, fmtDay, fmtDuration, fmtTime, fmtWhen } from './ui.js';
import { modelName } from './company.js';
import { captureList } from './motion.js';
import { stableHTML } from './stable-html.js';
import { liveRefresh } from './live.js';
export const LONG_RUNS = '/apps/company/long-runs';
const ENDED = { running: 'Still running', shipped: 'Shipped', done: 'Done', blocked: 'Blocked', stuck: 'Stuck', stopped: 'Stopped' };
const TONE = { running: 'ok', shipped: 'ok', done: 'ok', stuck: 'bad' };
const usd = (n) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n < 10 ? 2 : 0, maximumFractionDigits: 2 })}`;
const brain = (r) => [r.model ? modelName(r.model) : null, r.effort].filter(Boolean).join(' ');
const length = (r) => fmtDuration(r.ms / 1000);
const day = (iso) => fmtDay(iso).replace(/^(Today|Yesterday)$/, (m) => m.toLowerCase());
const shipped = (n) => `${n} shipped`;
const BOARDS = [
    { key: 'longest', label: 'Longest', value: (r) => length(r), sub: (r) => (r.shipped.length ? shipped(r.shipped.length) : ENDED[r.ended] || ''), share: (r, top) => r.ms / top.ms },
    { key: 'mostShipped', label: 'Most shipped', value: (r) => shipped(r.shipped.length), sub: (r) => length(r), share: (r, top) => r.shipped.length / top.shipped.length },
    { key: 'cheapestPerShip', label: 'Cheapest', value: (r) => usd(r.usdPerShip), sub: (r) => `per ship · ${shipped(r.shipped.length)}` },
];
const EMPTY = { longest: 'No run over 30 minutes yet.', mostShipped: 'No run has shipped yet.', cheapestPerShip: 'No priced run has shipped yet.' };
const memory = { board: 'longest' };
export function rankRow(r, i, board, top) {
    const share = board.share && top ? Math.max(0.02, Math.min(1, board.share(r, top))) : null;
    return `<li data-key="${esc(r.id)}"><a class="k-row k-ranked" href="${LONG_RUNS}/${esc(r.id)}" data-link>
    <span class="k-rank-n">${i + 1}</span>${avatar({ id: r.staff, name: r.name, picture: r.picture })}
    <span class="k-row-main"><span class="k-row-title">${esc(r.name)}</span><span class="k-row-sub">${esc([brain(r), day(r.start)].filter(Boolean).join(' · '))}</span>${share == null ? '' : `<span class="k-rank-bar" aria-hidden="true"><i style="width:${(share * 100).toFixed(1)}%"></i></span>`}</span>
    <span class="k-rowwhen"><b class="k-num">${esc(board.value(r))}</b>${board.sub(r) ? `<small>${esc(board.sub(r))}</small>` : ''}</span></a></li>`;
}
export function boardsHtml(d, key = memory.board) {
    const board = BOARDS.find((x) => x.key === key) || BOARDS[0];
    const runs = d.boards[board.key] || [];
    const current = d.running || [];
    return `<section class="lr-current" aria-label="Running now"><h2 class="k-h3">Running now</h2><p class="k-muted">Runs of 30 minutes or more${d.at ? ` · measured ${esc(fmtWhen(d.at))}` : ''}</p>
${current.length ? `<div class="lr-live-grid">${current.map(r => `<article class="k-card k-lit-glass"><a class="k-row wrap" href="${LONG_RUNS}/${esc(r.id)}" data-link>${avatar({ id: r.staff, name: r.name, picture: r.picture })}<span class="k-row-main"><span class="k-row-title">${esc(r.name)}</span><span class="k-row-sub">${esc(brain(r))}</span></span><span class="k-rowwhen"><span class="k-pill sm work">Working</span><b>${esc(length(r))}</b></span></a></article>`).join('')}</div>` : `<p class="k-muted">${Array.isArray(d.running) ? 'No long run is active right now.' : 'Current activity can’t be read right now.'}</p>`}</section>
<section aria-label="Run records"><h2 class="k-eyebrow">Records</h2>
    <div class="k-seg well lr-seg" role="group" aria-label="Board">${BOARDS.map((x) => `<button type="button" data-board="${x.key}" aria-pressed="${x.key === board.key}">${x.label}</button>`).join('')}</div>
    ${runs.length ? `<ol class="k-list lr-board">${runs.map((r, i) => rankRow(r, i, board, runs[0])).join('')}</ol>` : `<p class="k-muted">${EMPTY[board.key]}</p>`}
    <p class="k-faint fine lr-foot">${d.runs} runs of 30 minutes or more kept. Cost at API prices, not a bill.</p></section>`;
}
export function longRunsDoor(d) {
    const top = d?.boards?.longest?.slice(0, 3) || [];
    if (!top.length)
        return '';
    const board = BOARDS[0];
    return `<section class="k-card k-glass lr-door" aria-label="Long runs"><a class="lr-door-head" href="${LONG_RUNS}" data-link><span class="k-eyebrow">Long runs</span><span class="lr-door-all">All boards <span aria-hidden="true">›</span></span></a>
    <ol class="k-list lr-board">${top.map((r, i) => rankRow(r, i, board, top[0])).join('')}</ol></section>`;
}
const stat = (label, value, sub = '') => `<div class="k-stat${value == null ? ' none' : ''}"><div class="k-stat-value">${value == null ? 'Not recorded' : esc(value)}</div><div class="k-stat-label">${label}</div>${sub ? `<div class="k-stat-sub">${esc(sub)}</div>` : ''}</div>`;
const ticketRows = (xs, refs) => `<div class="k-ledger">${xs.map((t) => `<a class="k-row wrap" href="/apps/company/work/${esc(t.id)}" data-link><span class="k-row-main"><span class="k-row-title">${esc(t.title || t.id)}</span>${refs && t.refs?.length ? `<span class="k-row-sub lr-refs">${esc(t.refs.join(' · '))}</span>` : ''}</span></a>`).join('')}</div>`;
export function runHtml(r) {
    const done = new Set(r.shipped.map((t) => t.id));
    const also = r.tickets.filter((t) => !done.has(t.id));
    const when = r.end ? `${fmtWhen(r.start)} to ${fmtDay(r.end) === fmtDay(r.start) ? fmtTime(r.end) : fmtWhen(r.end)}` : `Since ${fmtWhen(r.start)}`;
    return `<a class="k-btn ghost lr-back" href="${LONG_RUNS}" data-link><span aria-hidden="true">←</span> Long runs</a>
    <header class="lr-hero">
      <span class="k-eyebrow">${r.rank ? `#${r.rank} longest` : r.active ? 'Running now' : 'Long run'}</span>
      <div class="lr-who">${avatar({ id: r.staff, name: r.name, picture: r.picture })}<span><b>${esc(r.name)}</b>${brain(r) ? `<small>${esc(brain(r))}</small>` : ''}</span></div>
      <p class="lr-clock">${esc(length(r))}</p>
      <p class="k-muted">${esc(when[0].toUpperCase() + when.slice(1))}</p>
      <a class="k-btn primary" href="/apps/company/${esc(r.staff)}" data-link>${esc(r.name)}’s chat</a>
    </header>
    <div class="k-stat-row lr-stats">
      <div class="k-stat lr-ended" data-tone="${TONE[r.ended] || 'idle'}"><div class="k-stat-value"><span class="k-pill ${r.active ? 'work' : TONE[r.ended] || ''}">${esc(ENDED[r.ended] || 'Unknown')}</span></div><div class="k-stat-label">${r.active ? 'Right now' : 'How it ended'}</div>${r.next ? `<div class="k-stat-sub">NEXT: ${esc(r.next)}</div>` : ''}</div>
      ${stat('Turns', r.turns)}${stat('Compactions', r.compactions)}
      ${stat('Tokens', r.tokens == null ? null : fmtCompact(r.tokens))}${stat('Cost', r.usd == null ? null : usd(r.usd), r.usd == null ? '' : 'API-equivalent')}
    </div>
    <section class="lr-section"><h3 class="k-h3">Shipped <span class="k-muted">${r.shipped.length}</span></h3>${r.shipped.length ? ticketRows(r.shipped, true) : '<p class="k-muted">Nothing shipped in this run.</p>'}</section>
    ${also.length ? `<section class="lr-section"><h3 class="k-h3">Also worked on <span class="k-muted">${also.length}</span></h3>${ticketRows(also)}</section>` : ''}`;
}
export function mountLongRuns(root, [id = ''] = []) {
    let gone = false, data = null, sequence = 0;
    root.innerHTML = `<div class="cr lr${id ? ' lr-reader' : ''}"><h1 class="k-sr-only">Long runs</h1><div data-body><div class="lr-skel" role="status" aria-label="Reading long runs"><i class="k-skeleton"></i><i class="k-skeleton"></i><i class="k-skeleton"></i></div></div></div>`;
    const body = root.querySelector('[data-body]');
    const click = (e) => {
        const b = e.target.closest('[data-board]');
        if (!b || !data)
            return;
        memory.board = b.dataset.board;
        const settle = captureList(body, { selector: '.lr-board > li', key: (n) => n.dataset.key });
        stableHTML(body, boardsHtml(data));
        settle();
    };
    body.addEventListener('click', click);
    const render = d => id ? runHtml(d) : boardsHtml(d);
    const load = () => {
        const request = ++sequence;
        return api('GET', id ? `/api/company/long-runs/${encodeURIComponent(id)}` : '/api/company/long-runs')
            .then((d) => { if (!gone && request === sequence) {
            data = d;
            stableHTML(body, render(d));
        } }, (err) => { if (!gone && request === sequence)
            stableHTML(body, `<p class="k-notice bad" role="alert"><span>Long runs couldn’t refresh. ${esc(err.message)}${data ? ' Last reading shown.' : ''}</span></p>${data ? render(data) : ''}`); });
    };
    load();
    const stop = liveRefresh(load, '/api/company/long-runs');
    return () => { gone = true; stop(); body.removeEventListener('click', click); };
}
