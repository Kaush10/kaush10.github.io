import { preview } from '../../previews.js';
import { liveRefresh } from './live.js';
import { api } from './api.js';
import { live } from './live.js';
import { esc, avatar, providerMark, fmtDuration } from './ui.js';
import { openViewer } from './image-viewer.js';
import { autoLoad, listEnd } from './auto-load.js';
import { enterPane } from './motion.js';
import { stableHTML } from './stable-html.js';
import { glassSidebar } from './glass-sidebar.js';
import { companyListControls, showRunDates } from './company-list-controls.js';
import { openAskJane } from './ask-jane.js';
import { spendChart, lanesChart, sparkSvg, crosshair } from './run-charts.js';
import { efficiencyHtml } from './company-efficiency.js';
export const HISTORY = '/apps/company/history';
const LONG_RUNS = '/apps/company/long-runs';
const WEEK = `${HISTORY}/week`;
const EFFICIENCY_OPENING = '<section class="rn-efficiency k-card k-glass" data-efficiency aria-label="Weekly company efficiency"><header aria-hidden="true"><p class="k-eyebrow"><i class="k-skel-t" style="--w:12em"></i></p><h2 class="k-card-title"><i class="k-skel-t" style="--w:14em"></i></h2></header><div class="k-stat-row" aria-hidden="true">' + Array(2).fill('<div class="k-stat"><div class="k-stat-value"><i class="k-skel-t" style="--w:3em"></i></div><div class="k-stat-label"><i class="k-skel-t" style="--w:8em"></i></div></div>').join('') + '</div><p class="k-card-foot" data-loading role="status">Reading weekly efficiency…</p><div class="rn-folds" aria-hidden="true">' + Array(5).fill('<div class="rn-fold"><div class="rn-fold-opening"><i class="k-skel-t" style="--w:12em"></i></div></div>').join('') + '</div></section>';
const DETAIL_OPENING = `<div data-loading role="status" aria-label="Reading run"><header class="rn-hero" aria-hidden="true"><p><i class="k-skel-t" style="--w:7em"></i></p><h2><i class="k-skel-t" style="--w:10em"></i></h2></header><div class="rn-stats k-stat-row" aria-hidden="true">${'<div class="k-stat"><div class="k-stat-value"><i class="k-skel-t" style="--w:4em"></i></div><div class="k-stat-label"><i class="k-skel-t" style="--w:3em"></i></div></div>'.repeat(5)}</div>${[240, 160].map(height => `<span class="k-skel-card rn-skel" aria-hidden="true" style="--h:${height}px"></span>`).join('')}</div>`;
const memory = { query: '', index: null, details: new Map(), scroll: 0, peopleOpen: new Set(), shownRuns: 6, longRuns: null, mode: 'rate', folds: new Set() };
const FIRST_RUNS = 6;
export const clock = (duration) => {
    const s = Math.max(0, Math.floor(duration / 1000));
    return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
};
const hm = (ms) => { const m = Math.round(ms / 60e3); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`; };
const date = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const time = (iso) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const dayOf = (iso) => { const d = new Date(iso), now = new Date(), y = new Date(Date.now() - 864e5), same = (a, b) => a.toDateString() === b.toDateString(); return same(d, now) ? 'Today' : same(d, y) ? 'Yesterday' : d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }); };
const shortModel = (m) => ({ 'gpt-6.1-sol': 'Sol', 'gpt-6-sol': 'Sol', 'gpt-6-astra': 'Astra', 'gpt-6-luna': 'Luna' }[m] || m?.replace(/^claude-(opus|sonnet|haiku)-([\d-]+)$/, (_, name, version) => `${name[0].toUpperCase()}${name.slice(1)} ${version.replaceAll('-', '.')}`));
const mark = (m) => /^(gpt-|o\d|claude|gemini)/.test(m || '') ? providerMark(m) : '';
const usd = (n) => `$${n < 0.01 && n > 0 ? '<0.01' : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const short$ = (n) => (n >= 10 ? `$${Math.round(n)}` : `$${n.toFixed(2)}`);
const spentOf = (r) => (r.costs || []).filter((x) => x.value != null).reduce((a, x) => a + x.value, 0);
const liveNow = (r) => r.state === 'live' && memory.index && !memory.index.stale && Date.now() - Date.parse(memory.index.at) < 90000;
const runClock = (r) => (liveNow(r) ? globalThis.companyDemoLocation.now - Date.parse(r.start) : r.duration);
function spend(r) {
    const pieces = [];
    if (r.usage?.value != null)
        pieces.push(`<span>Account week <b>${esc(r.usage.value)} pp</b><small>Sampled portion · includes other activity</small></span>`);
    if (r.usage?.reset)
        pieces.push('<span>Account week<small>Reset during sampled portion</small></span>');
    for (const c of r.costs || [])
        pieces.push(`<span>${c.provider === 'claude' ? 'Claude' : 'ChatGPT'} <b>${Number(c.messages || 0).toLocaleString()} recorded replies</b><small>${c.value != null ? `$${c.value.toLocaleString('en-US', { maximumFractionDigits: 2 })} API equivalent · not an extra bill` : 'Cost unavailable for these records'}</small></span>`);
    const helpers = new Map();
    for (const w of r.workers || [])
        for (const h of w.helpers || [])
            helpers.set(h.model, (helpers.get(h.model) ?? 0) + (h.usd ?? 0));
    if (helpers.size)
        pieces.push(`<span>Helper calls <b>${[...helpers].map(([m, v]) => `${esc(shortModel(m))} $${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}`).join(' · ')}</b><small>Small calls inside their sessions (reading pages, quick lookups). Their turns ran on the model by their name.</small></span>`);
    return pieces.length ? `<div class="ch-spend">${pieces.join('')}</div>` : '<p class="k-faint ch-usage-missing">Usage unavailable for this run.</p>';
}
export function peopleHtml(r) {
    const person = (w) => {
        const active = r.state === 'live' && w.active;
        const models = [...new Set([...(w.models || []), ...(active && w.model ? [w.model] : [])])];
        const helpers = (w.helpers || []).filter((h) => !models?.includes(h.model));
        return `<span class="ch-person" data-active="${!!active}"${w.id ? ` data-key="${esc(w.id)}"` : ''}>${avatar(w)}<span><b>${esc(w.name)}<span class="k-sr-only"> · ${active ? 'Working now' : 'Worked in this run'}</span></b>${models?.length ? `<small>${models.map((m) => `${mark(m)} ${esc(shortModel(m))}`).join(' · ')}${helpers.map((h) => ` <span class="ch-helper">· ${esc(shortModel(h.model))} helper</span>`).join('')}</small>` : ''}</span></span>`;
    };
    return `<div class="ch-people">${(r.workers || []).map(person).join('')}</div>`;
}
export function rowHtml(r) {
    const live = r.state === 'live', [clock, period] = time(r.start).split(/\s+/);
    return `<a class="rn-row k-side-row" href="${HISTORY}/${esc(r.id)}" data-link data-id="${esc(r.id)}" data-key="${esc(r.id)}"${live ? ' data-live' : ''} aria-label="Run from ${esc(dayOf(r.start))}, ${esc(time(r.start))}">
    <span class="rn-badge" aria-hidden="true"><span><b>${esc(clock)}</b>${esc(period)}</span></span>
    <span class="rn-main"><span class="rn-top">${live ? '<b>Live now</b>' : r.state === 'idle' ? '<b>Idle · short gap</b>' : ''}<time data-clock="${esc(r.id)}">${hm(runClock(r))}</time></span>
      ${sparkSvg(r.spark || [], live)}
      <span class="rn-sub">${r.counts.shipped || !r.counts.commits ? `${r.counts.shipped} shipped` : `${r.counts.commits} commit${r.counts.commits === 1 ? '' : 's'}`}<i>·</i>${short$(spentOf(r))}<span class="rn-faces">${(r.workers || []).slice(0, 4).map((w) => avatar(w)).join('')}</span></span></span></a>`;
}
function weekHtml(d) {
    if (!d)
        return '';
    const cost = d.perShippedTicket != null ? usd(d.perShippedTicket) : null, share = d.breakdown?.company?.share;
    const sub = [cost && `${cost} per shipped ticket`, share != null && `${Math.round(share * 100)}% running`].filter(Boolean).join(' · ') || 'The last seven days';
    return `<a class="rn-row rn-records rn-week k-side-row" href="${WEEK}" data-link data-id="week" data-key="week"><span class="rn-badge" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M21 20H3"/></svg></span><span><b>This week</b><small>${esc(sub)}</small></span></a>`;
}
export function recordsHtml(d) {
    const top = d?.boards?.longest?.[0];
    if (!top)
        return '';
    return `<a class="rn-records k-side-row" href="${LONG_RUNS}" data-link><span class="rn-badge" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="5"/><path d="m9 13.5-1.5 7 4.5-2.5 4.5 2.5-1.5-7"/></svg></span><span><b>Records</b><small>Longest: ${esc(top.name)} · ${esc(new Date(top.start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}</small></span><b class="rn-records-n">${esc(fmtDuration((top.ms || 0) / 1000))}</b></a>`;
}
const dayWords = (d) => [dayOf(d.toISOString()), d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`].join(' ').toLowerCase();
export function runMatches(r, query) {
    const d = new Date(r.start), days = dayWords(d), all = `${days} ${time(r.start).toLowerCase()}`;
    return String(query || '').toLowerCase().split(/[\s,]+/).filter(Boolean).every((w) => /^\d+$/.test(w) ? new RegExp(`(^|\\D)0*${w}(\\D|$)`).test(days.replace(/\d{4}/g, '')) : all.includes(w));
}
function listHtml(index, query = '') {
    const q = query.trim(), runs = q ? index.runs.filter((r) => runMatches(r, q)) : index.runs;
    const shown = q ? runs : runs.slice(0, memory.shownRuns), earlier = runs.length - shown.length;
    const groups = new Map(), keyOf = r => r.day || new Date(r.start).toLocaleDateString('en-CA');
    for (const r of shown) {
        const key = keyOf(r);
        if (!groups.has(key))
            groups.set(key, { key, at: r.start, runs: [] });
        groups.get(key).runs.push(r);
    }
    const wakeDays = (index.days || []).filter(d => d.shortWakeups?.count && (!q || runMatches({ start: d.at }, q)));
    const days = q ? wakeDays : shown.length ? wakeDays.filter(d => !earlier || d.key >= keyOf(shown.at(-1))) : wakeDays.slice(0, memory.shownRuns);
    for (const d of days) {
        if (!groups.has(d.key))
            groups.set(d.key, { key: d.key, at: d.at, runs: [] });
        groups.get(d.key).total = d;
    }
    const price = d => d.usd != null ? usd(d.usd) : d.knownUsd > 0 ? `at least ${usd(d.knownUsd)} (some unpriced)` : d.messages ? 'cost unavailable' : 'cost not recorded';
    const rows = [...groups.values()].sort((a, b) => b.key.localeCompare(a.key)).map(d => `<div class="rn-day" data-key="day:${esc(d.key)}">${esc(dayOf(d.at))}</div>${d.runs.map(rowHtml).join('')}${d.total ? `<p class="k-faint" data-key="wakes:${esc(d.key)}" data-short-wakeups>Plus ${d.total.shortWakeups.count} short wake-up${d.total.shortWakeups.count === 1 ? '' : 's'} · ${esc(price(d.total.shortWakeups))}. Included in the day's ${esc(price(d.total))} API equivalent.</p>` : ''}`).join('');
    if (q)
        return rows || `<p class="k-muted rn-none">No runs on “${esc(q)}”. Try a day or a date, like “yesterday” or “Oct 12”.</p>`;
    return `<div class="rn-leads">${recordsHtml(memory.longRuns)}${weekHtml(index.efficiency)}</div>${rows ? rows + (earlier || !shown.length && wakeDays.length > days.length ? listEnd('data-earlier-runs', 'Earlier runs') : '') : '<p class="k-muted">No recorded company run yet.</p>'}<p class="k-faint rn-source" data-source-line>${index.stale ? 'Source refresh unavailable · ' : index.coverage?.turns === 'unavailable' ? 'Work source unavailable · ' : ''}Updated ${time(index.at)} · recorded company activity</p>`;
}
const fold = (key, title, sub, body) => `<details class="rn-fold" data-fold="${key}"${memory.folds.has(key) ? ' open' : ''}><summary><span>${title}</span><small>${sub}</small><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></summary><div class="rn-fold-body">${body}</div></details>`;
export function detailHtml(r, { phone = false } = {}) {
    const live = r.state === 'live', claude = (r.costs || []).find((c) => c.provider === 'claude')?.value, gpt = (r.costs || []).find((c) => c.provider === 'chatgpt')?.value;
    const pictures = r.shipped.filter((s) => s.shots?.length), plain = r.shipped.filter((s) => !s.shots?.length);
    const people = new Set((r.lanes || []).map((t) => t.staff)).size || (r.workers || []).length;
    return `${phone ? `<a class="k-back rn-back" data-link href="${HISTORY}">← Runs</a>` : ''}
    <header class="rn-hero"><span class="k-eyebrow">${r.shortWakeup ? 'Short wake-up' : live ? '<i class="rn-live-dot"></i>Live run' : r.state === 'idle' ? 'Idle · waiting for more work' : 'Run'} · ${esc(dayOf(r.start))}</span><h2>${esc(time(r.start))}${r.end ? ` – ${esc(time(r.end))}` : ''}</h2></header>
    ${r.shortWakeup ? `<p class="k-faint">This short wake-up is included in the day and week totals.${r.foldedInto ? ` <a href="${HISTORY}/${esc(r.foldedInto)}" data-link>Open the company run</a>.` : ''}</p>` : ''}
    <div class="rn-stats k-stat-row">
      <div class="rn-stat k-stat"><div class="k-stat-value" data-clock="${esc(r.id)}" data-clock-long>${live ? clock(runClock(r)) : hm(r.duration)}</div><div class="k-stat-label">${live ? 'Running' : 'Lasted'}</div></div>
      <div class="rn-stat k-stat"><div class="k-stat-value">${r.counts.shipped}</div><div class="k-stat-label">Shipped</div></div>
      <div class="rn-stat k-stat"><div class="k-stat-value">${short$(spentOf(r))}</div><div class="k-stat-label">Spent</div>${claude != null || gpt != null ? `<span class="rn-split">${claude != null ? `<span><i class="rn-sw c"></i>${short$(claude)}</span>` : ''}${gpt != null ? `<span><i class="rn-sw g"></i>${short$(gpt)}</span>` : ''}</span>` : ''}</div>
      <div class="rn-stat k-stat"><div class="k-stat-value">${people}</div><div class="k-stat-label">Agents</div></div>
      <div class="rn-stat k-stat"><div class="k-stat-value">${r.counts.mail.toLocaleString()}</div><div class="k-stat-label">Messages</div></div>
    </div>
    <section class="rn-card k-card k-glass" aria-label="Spend"><div class="rn-card-head k-card-head"><h3 class="k-card-title">Spend</h3><span class="rn-legend"><span><i class="rn-sw c"></i>Claude</span><span><i class="rn-sw g"></i>ChatGPT</span><span><i class="rn-pin"></i>Shipped</span></span>
      <span class="k-seg well deep rn-mode" role="group" aria-label="Show">${[['rate', 'Per hour'], ['total', 'Running total']].map(([v, l]) => `<button type="button" data-mode="${v}" aria-pressed="${memory.mode === v}">${l}</button>`).join('')}</span></div>
      <div data-spend class="rn-plot">${r.series?.claude?.length ? '' : '<p class="k-muted">No spend recorded for this run.</p>'}</div>
      <p class="k-faint rn-note">At API prices, not a bill.</p></section>
    ${r.lanes?.length ? `<section class="rn-card k-card k-glass" aria-label="Who worked when"><div class="rn-card-head k-card-head"><h3 class="k-card-title">Who worked when</h3><span class="rn-legend"><span><i class="rn-sw c"></i>Claude turn</span><span><i class="rn-sw g"></i>ChatGPT turn</span></span></div><div data-lanes class="rn-plot"></div></section>` : ''}
    <section class="rn-card k-card k-glass" aria-label="Shipped"><div class="rn-card-head k-card-head"><h3 class="k-card-title">Shipped</h3><span class="rn-legend">${r.shipped.length ? `${r.shipped.length} in this run` : 'Nothing shipped in this run'}</span></div>
      ${pictures.length ? `<div class="rn-tiles" data-view-group>${pictures.map((s, i) => `<button type="button" class="rn-tile" data-shot="${i}" aria-label="View ${esc(s.label)}"><img src="${preview(s.shots[0])}" alt="" loading="lazy"><span>${esc(s.label)}<small>${esc(time(s.at))}</small></span></button>`).join('')}</div>` : ''}
      ${plain.length ? `<ul class="k-list rn-shipped">${plain.map((s) => `<li><a class="k-row" data-link href="${esc(s.href)}"><span class="k-row-main"><span class="k-row-title">${esc(s.label)}</span><span class="k-row-sub">Shipped ${esc(time(s.at))}</span></span></a></li>`).join('')}</ul>` : ''}</section>
    <div class="rn-folds">
      ${fold('people', 'Agents and models', `${(r.workers || []).length} in this run`, peopleHtml(r))}
      ${fold('usage', 'Usage', 'Account week, recorded replies, helper calls', spend(r))}
      ${fold('moved', 'Requests moved', r.moved?.length ? `${r.moved.length} changes` : 'None recorded', r.moved?.length ? `<ul class="k-list">${r.moved.map((e) => `<li><a class="k-row" data-link href="${esc(e.href)}"><span class="k-row-main"><span class="k-row-title">${esc(e.label)}</span><span class="k-row-sub">${time(e.at)}</span></span></a></li>`).join('')}</ul>` : '<p class="k-muted">No dated request changes recorded.</p>')}
      ${fold('incidents', 'Interruptions', r.incidents?.length ? `${r.incidents.length} turns stopped with an error` : 'None', r.incidents?.length ? `<p class="k-muted">These records don't say whether each issue was later resolved.</p><ol class="ch-timeline">${r.incidents.map(eventHtml).join('')}</ol>` : '<p class="k-muted">No interrupted turns recorded.</p>')}
      ${fold('timeline', 'Timeline', `${r.events.length.toLocaleString()} recorded events`, `<p class="k-faint">Newest first</p><ol class="ch-timeline" data-events>${r.events.slice(-8).reverse().map(eventHtml).join('')}</ol>${r.events.length > 8 ? listEnd('data-more-events', 'Earlier events') : ''}`)}
      ${fold('next', 'Next up', r.next.length ? `${r.next.length} waiting` : 'Nothing unfinished', r.next.length ? `<p class="k-muted">The company picks these up by itself, in priority order. This is current work, not a snapshot.</p><ul class="k-list">${r.next.map((n) => `<li><a class="k-row" href="${esc(n.href)}" data-link><span class="k-row-main"><span class="k-row-title">${esc(n.title)}</span><span class="k-row-sub">${esc(n.owner)} · ${esc(n.waiting || n.next)}</span></span></a></li>`).join('')}</ul>` : '<p class="k-muted">No unfinished work is recorded.</p>')}
    </div>`;
}
const eventHtml = (e) => `<li><time>${time(e.at)}</time><div><span class="ch-event-kind">${esc(e.kind)}</span>${e.href ? `<a data-link href="${esc(e.href)}">${esc(e.label)}</a>` : `<span>${esc(e.label)}</span>`}${e.model ? `<small>${mark(e.model)} ${esc(shortModel(e.model))}</small>` : ''}</div></li>`;
const css = () => { if (!document.getElementById('ch-css'))
    document.head.append(Object.assign(document.createElement('link'), { id: 'ch-css', rel: 'stylesheet', href: '/company-demo/vendor/ds/company-history.css' })); };
let docked = null;
export function mountRunsList(box) {
    if (docked?.box === box)
        return docked;
    docked?.destroy();
    css();
    const side = glassSidebar(box, { item: '.rn-row[data-id]:not(.k-lens-copy)', itemKey: (a) => a.dataset.id, row: '.rn-row[data-id]', parts: ['.rn-badge', '.rn-main'] });
    let query = '', selected = null, gone = false, failed = null;
    const subs = new Set();
    const tick = () => { for (const node of box.querySelectorAll('[data-clock]')) {
        const r = memory.index?.runs.find((x) => x.id === node.dataset.clock);
        if (r && r.state === 'live')
            node.textContent = hm(runClock(r));
    } };
    const paint = () => {
        if (!memory.index)
            return;
        if (selected && !query)
            memory.shownRuns = Math.max(memory.shownRuns, memory.index.runs.findIndex((r) => r.id === selected) + 1);
        side.change(() => stableHTML(box, listHtml(memory.index, query), { rows: true }));
        side.select(selected);
        tick();
    };
    const load = async () => {
        try {
            const [index, boards] = await Promise.all([api('GET', '/api/company/runs'), api('GET', '/api/company/long-runs').catch(() => memory.longRuns)]);
            if (gone)
                return;
            memory.longRuns = boards;
            memory.index = index;
            failed = null;
            paint();
        }
        catch (e) {
            if (gone)
                return;
            failed = e;
            if (!memory.index)
                stableHTML(box, `<p class="k-notice bad" role="alert"><span>Runs couldn’t load. ${esc(e.message)}</span></p>`);
        }
        for (const f of subs)
            f(memory.index, failed);
    };
    const stopMore = autoLoad(box, '[data-earlier-runs]', () => { memory.shownRuns += FIRST_RUNS; paint(); });
    const timer = setInterval(tick, 1000);
    const refresh = liveRefresh(() => document.visibilityState === 'visible' && load(), ['/api/company/runs', '/api/company/long-runs']);
    const offOpen = live.on('open', load);
    if (memory.index)
        paint();
    load();
    const self = { box,
        select(id) { selected = id || null; paint(); },
        current: () => selected,
        setQuery(q) { q = String(q || ''); if (q === query)
            return; query = q; paint(); box.scrollTop = 0; },
        onIndex(f) { subs.add(f); if (memory.index)
            f(memory.index, null); return () => subs.delete(f); },
        destroy() { gone = true; stopMore(); clearInterval(timer); refresh?.(); offOpen(); side.destroy(); subs.clear(); box.innerHTML = ''; box._viewHTML = null; if (docked === self)
            docked = null; } };
    docked = self;
    return self;
}
export function mountHistory(root, [id] = []) {
    css();
    let gone = false;
    const phone = document.body.classList.contains('ph');
    const box = phone ? null : root.closest?.('.ca-app')?.querySelector('[data-runs-list]') || null;
    const dock = box ? mountRunsList(box) : null;
    const week = id === 'week';
    let selected = id || null;
    let requestVersion = 0;
    let shownEvents = 8;
    let listRestored = false;
    let charts = null;
    root.innerHTML = `<div class="rn-page${phone && !id ? ' rn-list-page ca-listpane' : ''}${id ? ' rn-pushed' : ''}${box ? ' rn-docked' : ''}">${phone && !id ? companyListControls({ runs: true, query: memory.query, filtered: !!memory.query.trim() }) : ''}<div class="rn-layout"><section class="rn-run-list" aria-label="Recorded runs"${box || (phone && id) ? ' hidden' : ''}><div class="rn-list" data-runs>${phone && !id ? '<p class="k-faint" data-loading role="status">Reading runs…</p>' : ''}</div></section><div class="rn-reader" data-detail${phone && !id ? ' hidden' : ''}>${week ? EFFICIENCY_OPENING : ''}</div></div><p class="k-notice bad" data-source role="alert" hidden></p></div>`;
    const list = box || root.querySelector('[data-runs]');
    if (!box)
        list.classList.add('k-side-list');
    const detail = root.querySelector('[data-detail]');
    const source = root.querySelector('[data-source]');
    const efficiencyError = () => { const el = root.querySelector('[data-efficiency]'); if (el && (!el.querySelector('h2') || el.querySelector('[data-loading]')))
        stableHTML(el, '<p class="k-notice bad" role="alert">Weekly efficiency could not load. Reopen Runs to try again.</p>'); };
    const scroller = root.closest('.ca-context') || root.closest('.ph-scroll') || root.closest('.desk-outlet') || document.scrollingElement;
    const readScroll = root.closest('.ca-context') || root.closest('.ph-scroll') || root.closest('.desk-outlet') || document.scrollingElement;
    const tick = () => {
        for (const node of [...(list?.querySelectorAll?.('[data-clock]') || []), ...(detail?.querySelectorAll?.('[data-clock]') || [])]) {
            const r = memory.index?.runs.find((x) => x.id === node.dataset.clock);
            if (r && r.state === 'live')
                node.textContent = node.dataset.clockLong !== undefined ? clock(runClock(r)) : hm(runClock(r));
        }
    };
    const dropCharts = () => { charts?.nodes.forEach((n) => n.destroy?.()); charts = null; };
    function drawCharts(r, force = false) {
        const key = `${r.id}:${memory.mode}:${r.series?.claude?.length}:${spentOf(r).toFixed(4)}:${r.lanes?.length}:${r.shipped.length}`;
        const spot = detail.querySelector('[data-spend]'), lanes = detail.querySelector('[data-lanes]');
        if (!force && charts?.key === key && spot?.querySelector('.rn-chart'))
            return;
        dropCharts();
        if (!spot || !r.series?.claude?.length)
            return;
        const cross = crosshair(), nodes = [];
        const a = spendChart(r, { mode: memory.mode, height: phone ? 180 : 220, cross, width: spot.clientWidth || 600 });
        spot.replaceChildren(a);
        nodes.push(a);
        if (lanes) {
            const b = lanesChart(r, { cross, width: lanes.clientWidth || 600 });
            lanes.replaceChildren(b.wrap);
            nodes.push(b.wrap);
        }
        charts = { key, cross, nodes };
    }
    async function select(runId) {
        const version = ++requestVersion;
        const cached = memory.details.get(runId);
        if (!detail.querySelector('.rn-stats') || detail.dataset.run !== runId) {
            stableHTML(detail, cached ? detailHtml(cached, { phone }) : DETAIL_OPENING);
            if (cached) {
                detail.dataset.run = runId;
                drawCharts(cached, true);
            }
        }
        try {
            const r = await api('GET', `/api/company/runs/${encodeURIComponent(runId)}`);
            if (gone || version !== requestVersion)
                return;
            memory.details.set(runId, r);
            const top = readScroll.scrollTop;
            const other = detail.dataset.run && detail.dataset.run !== runId;
            stableHTML(detail, detailHtml(r, { phone }));
            if (other)
                enterPane(detail);
            detail.dataset.run = runId;
            drawCharts(r, other);
            if (shownEvents > 8) {
                detail.querySelector('[data-events]').innerHTML = r.events.slice(-shownEvents).reverse().map(eventHtml).join('');
                if (shownEvents >= r.events.length)
                    detail.querySelector('[data-more-events]')?.remove();
            }
            readScroll.scrollTop = top;
        }
        catch (e) {
            if (!gone && version === requestVersion)
                detail._viewHTML = null, detail.innerHTML = `<p class="k-notice bad" role="alert"><span>${esc(e.message)}</span><a class="k-btn" data-link href="${HISTORY}">Back to Runs</a></p>`;
        }
    }
    function draw(index) {
        const efficiency = root.querySelector('[data-efficiency]');
        if (week)
            stableHTML(detail, `<section class="rn-efficiency k-card k-glass" data-efficiency aria-label="Weekly company efficiency">${efficiencyHtml(index.efficiency, { folds: memory.folds, stale: index.stale })}</section>`);
        else if (efficiency)
            efficiency.remove();
        if (source)
            source.hidden = true;
        if (!id && selected === 'week')
            selected = null;
        if (!selected && !phone) {
            selected = dock?.current();
            if (selected === 'week')
                selected = null;
            selected ||= index.runs[0]?.id;
        }
        if (dock)
            dock.select(selected);
        else {
            memory.shownRuns = Math.max(memory.shownRuns, index.runs.findIndex((r) => r.id === selected) + 1);
            if (!phone || !id)
                stableHTML(list, listHtml(index, phone ? memory.query : ''), { rows: true });
            if (!id && !listRestored) {
                listRestored = true;
                if (memory.scroll)
                    scroller.scrollTo?.(0, memory.scroll);
            }
        }
        if (selected && !week && (!phone || id))
            select(selected);
        tick();
    }
    async function load() {
        try {
            const [index, boards] = await Promise.all([api('GET', '/api/company/runs'), api('GET', '/api/company/long-runs').catch(() => memory.longRuns)]);
            if (gone)
                return;
            memory.longRuns = boards;
            memory.index = index;
            draw(index);
        }
        catch (e) {
            if (!gone && source) {
                source.hidden = false;
                source.textContent = `Activity unavailable: ${e.message}`;
                efficiencyError();
                if (!memory.index && list)
                    list.innerHTML = '';
            }
        }
    }
    const stopRuns = dock ? () => { } : autoLoad(list, '[data-earlier-runs]', () => { memory.shownRuns += FIRST_RUNS; draw(memory.index); }, { root: scroller });
    const stopEvents = autoLoad(detail, '[data-more-events]', () => {
        const events = memory.details.get(selected)?.events || [];
        shownEvents += 30;
        detail.querySelector('[data-events]').innerHTML = events.slice(-shownEvents).reverse().map(eventHtml).join('');
        if (shownEvents >= events.length)
            detail.querySelector('[data-more-events]')?.remove();
    });
    const offIndex = dock?.onIndex((index, err) => { if (gone)
        return; if (index)
        draw(index);
    else if (err) {
        efficiencyError();
        if (!detail.querySelector('.rn-stats'))
            detail._viewHTML = null, detail.innerHTML = `<p class="k-notice bad" role="alert"><span>Runs couldn’t load. ${esc(err.message)}</span></p>`;
    } });
    if (!dock && memory.index)
        draw(memory.index);
    if (!dock)
        load();
    const timer = setInterval(tick, 1000);
    const refresh = dock ? null : liveRefresh(() => document.visibilityState === 'visible' && load(), ['/api/company/runs', '/api/company/long-runs']);
    const offOpen = dock ? () => { } : live.on('open', load);
    root.addEventListener('click', onClick);
    const runsQ = root.querySelector('[data-q]'), filter = root.querySelector('[data-filter]'), ask = root.querySelector('[data-ask-company]');
    const onQuery = () => { memory.query = runsQ.value; filter?.classList.toggle('narrowed', !!memory.query.trim()); if (memory.index)
        draw(memory.index); };
    filter?.addEventListener('click', () => showRunDates(filter, runsQ));
    ask?.addEventListener('click', () => openAskJane(ask));
    if (ask)
        ask.dataset.keys = 'ask';
    runsQ?.addEventListener('input', onQuery);
    const onToggle = (e) => { const k = e.target.dataset?.fold; if (!k)
        return; if (e.target.open)
        memory.folds.add(k);
    else
        memory.folds.delete(k); };
    root.addEventListener('toggle', onToggle, true);
    let resized = 0;
    const onResize = () => { cancelAnimationFrame(resized); resized = requestAnimationFrame(() => { const r = memory.details.get(selected); if (r && detail.dataset.run === r.id)
        drawCharts(r, true); }); };
    globalThis.addEventListener?.('resize', onResize);
    function onClick(e) {
        const m = e.target.closest('[data-mode]');
        if (m) {
            memory.mode = m.dataset.mode;
            for (const b of m.parentElement.children)
                b.setAttribute('aria-pressed', String(b === m));
            const r = memory.details.get(selected);
            if (r)
                drawCharts(r, true);
            return;
        }
        const shot = e.target.closest('[data-shot]');
        if (shot) {
            const r = memory.details.get(selected);
            const images = r?.shipped.filter((s) => s.shots?.length).map((s) => ({ src: preview(s.shots[0]), alt: s.label })) || [];
            openViewer(images, Number(shot.dataset.shot));
        }
    }
    return () => { offOpen(); offIndex?.(); if (!id && !dock)
        memory.scroll = scroller.scrollTop; gone = true; stopRuns(); stopEvents(); requestVersion++; clearInterval(timer); refresh?.(); dropCharts(); globalThis.removeEventListener?.('resize', onResize); globalThis.cancelAnimationFrame?.(resized); root.removeEventListener('click', onClick); root.removeEventListener('toggle', onToggle, true); };
}
