import { api } from './api.js';
import { brainShort } from './company.js';
import { avatar, esc, fmtDay, fmtTime, ICONS } from './ui.js';
import { schedulesHtml } from './company-schedules.js';
const slug = (n) => String(n || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
const kTok = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : `${Math.round(n / 1000)}K`);
const when = (iso) => (iso ? `${fmtDay(iso)} ${fmtTime(iso)}` : '');
const shotUrl = (f) => `/api/shots?f=${encodeURIComponent(f)}`;
const lower = (s) => String(s || '').replace(/^\w/, (c) => c.toLowerCase());
const upper = (s) => String(s || '').replace(/^\w/, (c) => c.toUpperCase());
export const loadProfile = (id) => api('GET', `/api/company/people/${id}`, undefined, { fresh: true });
const FOLDS_KEY = 'kaushos.company.panel-folds.v1';
export function openFolds() { try {
    return new Set(JSON.parse(localStorage.getItem(FOLDS_KEY) || '[]'));
}
catch {
    return new Set();
} }
export function rememberFold(key, open) { const s = openFolds(); s[open ? 'add' : 'delete'](key); try {
    localStorage.setItem(FOLDS_KEY, JSON.stringify([...s]));
}
catch { } }
const heading = (title, count) => `<h3 class="k-eyebrow ap-h">${esc(title)}${count ? `<span>${count}</span>` : ''}</h3>`;
const section = (title, body, attrs = '') => `<section class="ap-sec"${attrs}>${heading(title)}${body}</section>`;
const fold = (key, title, body, open) => `<details class="ap-fold" data-ap-fold="${key}"${open.has(key) ? ' open' : ''}><summary><span>${esc(title)}</span><i class="k-tri" aria-hidden="true"></i></summary><div class="ap-fold-body">${body}</div></details>`;
const go = `<span class="ap-go" aria-hidden="true">${ICONS.chevron}</span>`;
const row = ({ href = '', button = '', title, sub = '', thumb = '', jump = true }) => {
    const inner = `${thumb}<span class="ap-row-t"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>${go}`;
    return button ? `<li><button class="ap-row" type="button" ${button}>${inner}</button></li>`
        : `<li><a class="ap-row${thumb ? ' thumb' : ''}" href="${esc(href)}" data-link${jump ? ' data-jump' : ''}>${inner}</a></li>`;
};
const rows = (list) => `<ul class="ap-rows">${list.join('')}</ul>`;
const pct = (v) => `${Math.max(0, Math.min(100, v)).toFixed(1)}%`;
const chartHead = (left, tip, label) => `<div class="ap-chart-head">${left}<button class="k-icon-btn sm ap-info" type="button" data-tip-toggle data-tip="${esc(tip)}" aria-label="${esc(label)}" aria-expanded="false">${ICONS.info}</button></div>`;
const bar = (fill, mark = null, cls = '') => `<div class="k-bar${mark == null ? '' : ' marked'}"><i style="--k-fill:${pct(fill)}"></i>${mark == null ? '' : `<i class="k-bar-mark" style="--k-at:${pct(mark)}"></i>`}</div>`;
function meter(ctx) {
    const at = Math.min(ctx.compactAt || ctx.max, ctx.max), used = (ctx.used / ctx.max) * 100, near = ctx.used / at;
    const mark = ctx.compactAt && ctx.compactAt < ctx.max ? (ctx.compactAt / ctx.max) * 100 : null;
    const tip = `${kTok(ctx.used)} of a ${kTok(ctx.max)} window used.${ctx.compactAt ? ` At ${kTok(ctx.compactAt)} (the mark) the thread is summarised and carries on.` : ''}`;
    return `<div class="ap-chart">${chartHead(`<p class="ap-chart-key"><b>${kTok(ctx.used)}</b> of ${kTok(ctx.max)}</p>`, tip, 'About context')}
    <div class="k-meter${near >= 0.9 ? ' bad' : ''}">${bar(used, mark)}</div></div>`;
}
const num = (v, unit) => (unit === '$' ? `$${v.toFixed(2)}` : unit === '%' ? `${Math.round(v)}%` : unit === 'tokens' ? kTok(v) : String(Math.round(v * 10) / 10));
function compare(list, mine, theirs, otherKey, tip) {
    const both = (list || []).filter((r) => r.theirs != null && (r[otherKey] ?? r.claude) != null);
    if (!both.length)
        return '';
    const key = `<p class="ap-chart-key"><span class="ap-key-fill" aria-hidden="true"></span>${esc(mine)}<span class="ap-key-mark" aria-hidden="true"></span>${esc(theirs)}</p>`;
    return `<div class="ap-chart">${chartHead(key, tip, `About ${mine} against ${theirs}`)}${both.map((r) => {
        const other = r[otherKey] ?? r.claude, top = Math.max(r.theirs, other) * 1.15 || 1;
        return `<div class="k-meter" data-tip="${esc(`${mine} ${num(r.theirs, r.unit)} · ${theirs} ${num(other, r.unit)}`)}"><div class="k-meter-head"><span>${esc(r.label)}</span><b><span${r.better === false ? ' class="ap-worse"' : r.better ? ' class="ap-better"' : ''}>${num(r.theirs, r.unit)}</span> <span class="ap-vs">${num(other, r.unit)}</span></b></div>${bar((r.theirs / top) * 100, (other / top) * 100)}</div>`;
    }).join('')}</div>`;
}
export function performanceHtml(perf, p) {
    if (!perf)
        return '';
    const first = p.name.split(' ')[0], them = perf.colleague?.name?.split(' ')[0] || 'Peer';
    const span = perf.count ? `${perf.shipped ?? 0} of ${perf.count} tickets shipped in the last ${perf.days || 30} days.` : '';
    const chart = compare(perf.rows, first, them, 'peer', [`${first}’s last ${perf.days || 30} days against ${perf.colleague?.name || 'a colleague'}${perf.colleague?.why ? `, ${perf.colleague.why}` : ', on the same kind of work'}.`, span, 'Green is the better number.'].filter(Boolean).join(' '));
    return chart || `<p class="ap-quiet">${esc(perf.reason ? `${perf.reason.replace(/\.$/, '')}.` : 'Too few tickets to compare yet.')}</p>`;
}
export function probationHtml(pr, p) {
    if (!pr || pr.count == null)
        return '';
    return compare(pr.rows, p.name.split(' ')[0], 'Claude', 'claude', `Probation: ticket ${Math.min(pr.count, pr.of)} of ${pr.of}, ${pr.shipped} shipped, against Claude on the same kinds of tickets.`)
        || `<p class="ap-quiet">${esc(`On probation: ticket ${Math.min(pr.count, pr.of)} of ${pr.of}.`)}</p>`;
}
const holdHtml = (pr, p) => `<div class="ap-note" data-ap-hold role="status"><p>On hold since ${esc(lower(when(pr.hold.at)))}</p><small>${esc(upper(pr.hold.why))}. New work waits; you can still message them.</small><button class="k-btn soft" type="button" data-lift-hold="${esc(p.id)}">Lift hold</button></div>`;
const chip = (a, tone = '') => a.state && a.state !== 'active'
    ? `<span class="k-focus-chip" data-tone="wait">${ICONS.flag}<span>${esc(`${a.label} · ${a.state === 'parked' ? 'Parked' : 'Quiet'}`)}</span></span>`
    : `<span class="k-focus-chip"${tone ? ` data-tone="${tone}"` : ''}>${ICONS.flag}<span>${esc(a.label)}</span></span>`;
const stat = (value, label, tip = '') => `<div class="ap-stat"${tip ? ` data-tip="${esc(tip)}"` : ''}><dd>${esc(value)}</dd><dt>${esc(label)}</dt></div>`;
const usd = (n) => (n >= 100 ? `$${Math.round(n)}` : `$${n.toFixed(2)}`);
const FILES = [['memory', 'Memory', 'Their notes, read every task · you can edit'], ['briefing', 'Role briefing', 'Generated from their role'], ['startup', 'Startup', 'Who they are when a thread starts']];
function headHtml(p, desk, { about = false, aboutOpen = false, pinnedChat = false, pinReady = true, joined = '' } = {}) {
    const role = [desk, brainShort(p.brain), joined].filter(Boolean).join(' · ');
    const face = avatar(p, { gone: p.status === 'retired' });
    return `<header class="ap-head">
      ${about ? `<button class="ap-face" type="button" data-cp-face aria-expanded="${aboutOpen}" aria-controls="ap-about-${esc(p.id)}" aria-label="About ${esc(p.name.split(' ')[0])}">${face}</button>` : `<span class="ap-face">${face}</span>`}
      <div class="ap-who"><h2>${esc(p.name)}</h2>${role ? `<p data-tip="${esc(role)}">${esc(role)}</p>` : ''}</div>
    </header>
    <div class="ap-keys">
      <a class="k-chatbox-chip" href="/apps/company/${esc(p.id)}/mail" data-link data-jump>${ICONS.mail}<span>Mail</span></a>
      <button class="k-chatbox-chip" type="button" data-chat-index>${ICONS.list}<span>This chat</span></button>
      <button class="k-chatbox-chip" type="button" data-cp-pinchat="${esc(p.id)}" aria-pressed="${!!pinnedChat}" aria-label="${pinnedChat ? 'Unpin chat' : 'Pin chat'}"${pinReady ? '' : ' disabled'}>${ICONS.pin}<span>${pinnedChat ? 'Pinned' : 'Pin'}</span></button>
    </div>`;
}
export function profileHtml(d, desk, { pinnedChat = false, pinReady = true, nowTicket = null, schedules = null, schedulesError = false, folds = openFolds(), aboutOpen = false, stale = null } = {}) {
    const p = d.person, first = p.name.split(' ')[0], staff = /^S\d+$/.test(p.id || '') && p.status !== 'retired';
    const tickets = d.tickets || [], b = d.building;
    const cost = d.cost ? d.cost.claudeUsd + d.cost.codexUsd : 0;
    const share = (Array.isArray(d.weekShare) ? d.weekShare : [d.weekShare || d.performance?.weekShare]).filter(Boolean).sort((x, y) => (y.percent || 0) - (x.percent || 0))[0];
    const ticketHref = (t) => `/apps/company/work/${encodeURIComponent(t.id)}`;
    const working = tickets.filter((t) => t.stage === 'working' && t.id !== nowTicket), onDesk = tickets.filter((t) => t.stage === 'line'), blocked = tickets.filter((t) => t.stage === 'needs');
    const ticketRows = [...working.map((t) => row({ href: ticketHref(t), title: t.title, sub: 'Also working on' })),
        ...blocked.map((t) => row({ href: ticketHref(t), title: t.title, sub: 'Blocked' })),
        ...onDesk.map((t, i) => row({ href: ticketHref(t), title: t.title, sub: i ? 'On their desk' : 'Next on their desk' }))];
    const last = d.shipped[0];
    const idle = p.status === 'retired' ? 'Retired.'
        : b && !tickets.length && b.title ? `${b.status || 'Working'}: ${b.title}${b.since ? `, since ${lower(when(b.since))}` : ''}.`
            : ticketRows.length ? '' : last ? `Free. Last shipped “${last.title}”, ${lower(when(last.at))}.` : 'Free.';
    const nowSec = `<section class="ap-sec">${heading('Now')}<div class="ap-now" data-cp-now></div>${idle ? `<p class="ap-quiet ap-idle">${esc(idle)}</p>` : ''}${ticketRows.length ? rows(ticketRows) : ''}</section>`;
    const stats = [stat(String(d.shipped.length), 'shipped'),
        cost ? stat(usd(cost), 'cost, 7 days', 'API-equivalent cost of their turns in the last 7 days') : '',
        share?.percent != null ? stat(`${share.estimated ? '≈' : ''}${share.percent < 10 ? share.percent.toFixed(1) : Math.round(share.percent)}%`, `of ${share.plan || 'the'} week`, share.basis || '') : ''].filter(Boolean);
    const groups = d.areaGroups;
    const chips = groups ? [...groups.workingIn.map((a) => chip(a, 'work')), ...groups.owns.filter((a) => !groups.workingIn.some((w) => w.label === a.label)).map((a) => chip(a))]
        : (d.areas || []).map((a) => chip({ label: a }));
    const about = [p.project && `<p>${esc(p.project)}</p>`, d.voice && `<p><span class="k-faint">Voice: </span>${esc(d.voice)}</p>`,
        d.areas?.length && `<p class="k-faint">New tickets in ${d.areas.length === 1 ? 'their area go' : 'their areas go'} straight to ${esc(first)}.</p>`,
        p.pictureWhy && `<blockquote class="k-quote ap-why"><small>About their picture</small>“${esc(p.pictureWhy)}”</blockquote>`,
        staff && `<p><button class="k-btn ghost" type="button" data-cp-rename>Rename or change role line</button></p>`].filter(Boolean).join('');
    const hold = d.probation?.hold ? holdHtml(d.probation, p) : '';
    const how = [performanceHtml(d.performance, p), d.probation?.hold ? compare(d.probation.rows, first, 'Claude', 'claude', 'Probation: against Claude on the same kinds of tickets.') : probationHtml(d.probation, p)].filter(Boolean).join('');
    const shipRows = d.shipped.slice(0, 8).map((s) => row({ href: ticketHref(s), title: s.title, sub: when(s.at), thumb: s.shots?.length ? `<img class="ap-thumb" src="${shotUrl(s.shots[0])}" alt="" loading="lazy">` : '<span class="ap-thumb" aria-hidden="true"></span>' }));
    const built = (d.owns || []).map((o) => row({ href: o.path, title: o.label, sub: o.title }));
    const failed = stale ? `<div class="ap-note" role="status"><p>${stale.at ? `Showing what ${esc(first)} was doing at ${esc(fmtTime(stale.at))}.` : 'This is an older reading.'}</p><small>Company couldn’t be reached just now.</small><button class="k-btn soft" type="button" data-ap-retry>Try again</button></div>` : '';
    return `<div class="ap">
    ${headHtml(p, desk, { about: !!about, aboutOpen, pinnedChat, pinReady, joined: d.hiredAt ? `joined ${fmtDay(d.hiredAt)}` : '' })}
    ${about ? `<div class="ap-about" id="ap-about-${esc(p.id)}"${aboutOpen ? '' : ' hidden'}>${about}</div>` : ''}
    ${failed}${hold}
    ${nowSec}
    <section class="ap-sec" data-cp-schedules>${schedulesHtml(schedules, { error: schedulesError })}</section>
    ${stats.length ? `<dl class="ap-stats">${stats.join('')}</dl>` : ''}
    ${chips.length ? section('Areas', `<div class="ap-chips">${chips.join('')}</div>`) : ''}
    <div class="ap-folds">
      ${how ? fold('how', `How ${first} is doing`, how, folds) : ''}
      ${d.context?.max ? fold('context', 'Context', meter(d.context), folds) : ''}
      ${staff ? fold('files', 'Files', rows(FILES.map(([key, label, sub]) => row({ button: `data-cp-file="${key}"`, title: label, sub }))), folds) : ''}
      ${shipRows.length ? fold('shipped', `Shipped · ${d.shipped.length}`, rows(shipRows), folds) : ''}
      ${built.length ? fold('built', `Screens they built · ${built.length}`, rows(built), folds) : ''}
    </div>
    <a class="k-btn ghost ap-more" href="/company/agents/${esc(slug(p.name))}" data-link data-jump>Everything about ${esc(first)}</a>
  </div>`;
}
export function profileSkel(p, desk, opts = {}) {
    const head = p?.name ? headHtml(p, desk, opts) : `<header class="ap-head"><span class="ap-face"><i class="k-skel-c"></i></span><div class="ap-who"><h2><i class="k-skel-t" style="--w:6em"></i></h2><p><i class="k-skel-t" style="--w:9em"></i></p></div></header>`;
    return `<div class="ap" data-loading-panel>${head}<span class="ap-skel ap-skel-now" aria-hidden="true"></span><div class="ap-stats" aria-hidden="true">${'<span class="ap-skel ap-skel-stat"></span>'.repeat(3)}</div><p class="k-sr-only" role="status">Loading</p></div>`;
}
export function profileFailHtml(p, desk, opts = {}) {
    const first = p?.name?.split(' ')[0];
    return `<div class="ap">${p?.name ? headHtml(p, desk, opts) : ''}<div class="ap-note" role="alert"><p>${first ? `${esc(first)}’s details didn’t load.` : 'This panel didn’t load.'}</p><small>${p?.name ? 'Mail and This chat still work.' : 'Company couldn’t be reached just now.'}</small><button class="k-btn soft" type="button" data-ap-retry>Try again</button></div></div>`;
}
