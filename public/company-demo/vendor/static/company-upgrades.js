import { api } from './api.js';
import { esc } from './ui.js';
import { autoLoad, listEnd } from './auto-load.js';
const verdicts = { improved: 'Improved', 'no-effect': 'No effect', worse: 'Worse', insufficient: 'Needs more evidence', observing: 'Measuring', 'awaiting-release': 'Awaiting release' };
const tones = { improved: 'ok', worse: 'bad' };
const date = value => value == null ? '—' : new Date(value).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const day = value => new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
let styles;
export function howStyles() {
    return styles ??= new Promise((resolve, reject) => {
        const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('./company-how.css', import.meta.url).href });
        link.onload = resolve;
        link.onerror = () => { styles = null; link.remove(); reject(Error('Upgrade styles could not load.')); };
        document.head.append(link);
    });
}
export function metricValue(value, metric = {}) {
    if (!Number.isFinite(value))
        return '—';
    if (metric.unit === 'ratio')
        return `${Math.round(value * 100)}%`;
    if (metric.unit === 'usd')
        return `$${value.toFixed(2)}`;
    if (metric.unit === 'hours')
        return `${value.toFixed(1)}h`;
    return value.toLocaleString(undefined, { maximumFractionDigits: 1 });
}
function steps(entry) {
    const check = n => entry.checks.find(c => c.day === n);
    const live = entry.liveAt == null
        ? '<li class="next"><i class="skip today"></i>Awaiting release</li>'
        : `<li class="done"><i class="ok"></i><span>Live <time datetime="${new Date(entry.liveAt).toISOString()}" data-tip="${esc(date(entry.liveAt))}">${esc(day(entry.liveAt))}</time></span></li>`;
    return `<ol class="k-dotstrip hw-steps" aria-label="Measurement timeline">${live}${[1, 3].map(n => {
        const c = check(n);
        if (c)
            return `<li class="done"><i class="${c.verdict === 'worse' ? 'bad' : c.verdict === 'insufficient' ? 'skip' : 'ok'}"></i>Day ${n} · ${esc(verdicts[c.verdict])}</li>`;
        if (entry.liveAt == null)
            return `<li><i class="skip"></i>Day ${n}</li>`;
        const due = entry.liveAt + n * 86400000, next = due === entry.dueAt;
        return `<li${next ? ' class="next"' : ''}><i class="skip${next ? ' today' : ''}"></i><span>Day ${n} <time datetime="${new Date(due).toISOString()}" data-tip="${esc(date(due))}">${esc(day(due))}</time></span></li>`;
    }).join('')}</ol>`;
}
function effects(entry, metrics) {
    let gap = false;
    const cell = (value, metric) => { const text = metricValue(value, metric); if (text === '—')
        gap = true; return `<td${text === '—' ? ' class="gap"' : ''}>${text}</td>`; };
    const rows = entry.targets.map(key => `<tr><th scope="row">${esc(metrics[key].label)}</th>${entry.before ? cell(entry.before.values[key], metrics[key]) : '<td></td>'}${[1, 3].map(n => {
        const c = entry.checks.find(x => x.day === n);
        return c ? cell(c.after.values[key], metrics[key]) : '<td></td>';
    }).join('')}</tr>`).join('');
    const table = `<div class="hw-upgrade-table"><table><caption class="k-sr-only">${esc(entry.title)}: six-hour measurements; empty cells are not measured yet</caption>
    <thead><tr><th scope="col">Measure</th><th scope="col">Before</th><th scope="col">Day 1</th><th scope="col">Day 3</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    return table + (gap ? '<p class="k-faint">— no reading was recorded for that window.</p>' : '');
}
export function upgradesHtml(data) {
    const { entries, metrics, summary } = data;
    const reviewed = summary.improved + summary['no-effect'] + summary.worse;
    const waiting = [summary.observing && `${summary.observing} measuring`, summary['awaiting-release'] && `${summary['awaiting-release']} awaiting release`, summary.insufficient && `${summary.insufficient} need more evidence`].filter(Boolean).join(' · ');
    const verdict = reviewed
        ? `${summary.improved} helped, ${summary.worse} made things worse.${summary['no-effect'] ? ` <span class="k-muted">${summary['no-effect']} changed nothing.</span>` : ''}`
        : `Nothing compared yet.${data.nextCheckAt ? ` <span class="k-muted">First result ${esc(date(data.nextCheckAt))}.</span>` : ''}`;
    return `<header class="k-statusline hw-upgrade-head"><span class="k-eyebrow">Are the changes helping?</span><p>${verdict}</p>
    ${waiting ? `<span class="k-asof">${esc(waiting)}</span>` : ''}</header>
    ${data.stale ? '<p class="k-notice" role="status">Measurements are waiting for the next company heartbeat.</p>' : ''}
    <ol class="k-ledger hw-upgrades">${entries.map(entry => {
        const latest = entry.checks.at(-1);
        const showIntent = entry.intent && (entry.intent !== entry.title || entry.title.length > 120);
        return `<li><article><div class="hw-upgrade-meta"><span class="k-signal ${tones[entry.verdict] || ''}">${esc(verdicts[entry.verdict])}</span><time datetime="${new Date(entry.at).toISOString()}">${esc(date(entry.at))}</time><span>${esc(entry.authorName)}</span></div>
        <h3 class="k-h3">${esc(entry.title.replace(/^(?:fix|feat|docs|chore)\([^)]*\):\s*/i, ''))}</h3>
        ${steps(entry)}
        ${entry.regressionTicket ? `<a class="k-btn tap hw-repair" href="/company/requests/${encodeURIComponent(entry.regressionTicket)}" data-link>Open the repair</a>` : ''}
        <details class="k-fold"><summary>${showIntent ? 'Intent & measured effects' : 'Measured effects'}</summary><div class="hw-upgrade-detail">
          ${showIntent ? `<p class="k-sub">${esc(entry.intent)}</p>` : ''}
          ${effects(entry, metrics)}
          ${latest?.verdict === 'insufficient' ? `<p class="k-sub">Day ${latest.day} needs recorded values on both sides before it can be called.</p>` : ''}
          <p class="k-faint">${entry.liveAt == null ? 'The follow-up clock starts when this reaches a healthy release.' : entry.before ? `Before: ${esc(date(entry.before.from))}–${esc(date(entry.before.to))}.` : ''} ${entry.targetBasis === 'author' ? 'Measures chosen by the author.' : 'Measures picked from the change’s subject.'} Change ${esc(entry.commit.slice(0, 9))}.</p>
          ${entry.ticket ? `<a class="k-btn tap" href="/company/requests/${encodeURIComponent(entry.ticket)}" data-link>Original request</a>` : ''}
        </div></details></article></li>`;
    }).join('')}</ol>${data.next ? listEnd('data-upgrade-more', 'Earlier changes') : ''}
    ${!entries.length ? '<p class="k-sub">The next heartbeat will bring in the first changes.</p>' : ''}
    <details class="k-fold hw-method"><summary>How changes are measured</summary><div class="hw-upgrade-detail">
      <p class="k-faint">Every change is compared over six-hour windows: the six hours before it went live, then one day and three days after. A shift of at least 10% and the measure’s minimum counts as a change. Missing readings stay blank. Other upgrades and workload can affect the result.</p>
      <p class="k-faint">Usage is API-equivalent dollars per delivery. Restarts count replaced owner threads; floods count one issue filed more than five times. Worsening changes go back to their author; the daily outcome review goes to the CEO.</p>
      <p class="k-faint">${esc(data.schedule)} · ${data.at ? `Last measured ${esc(date(data.at))}` : 'First measurement pending'}${data.nextRunAt ? ` · Next ${esc(date(data.nextRunAt))}` : ''}.</p>
    </div></details>`;
}
export function mountUpgrades(root) {
    let gone = false, next = null;
    root.innerHTML = '<div class="k-prose" role="status" data-loading><h2 class="k-h2">Company upgrades</h2><p>Reading the changes and their effects…</p></div>';
    const stop = autoLoad(root, '[data-upgrade-more]', async () => {
        const data = await api('GET', `/api/company/upgrades?before=${encodeURIComponent(next)}`);
        if (gone)
            return;
        const template = document.createElement('template');
        template.innerHTML = upgradesHtml(data);
        const list = root.querySelector('.hw-upgrades');
        list.append(...template.content.querySelector('.hw-upgrades').children);
        next = data.next;
        if (!next)
            root.querySelector('[data-upgrade-more]')?.remove();
    });
    Promise.all([howStyles(), api('GET', '/api/company/upgrades')]).then(([, data]) => { if (!gone) {
        next = data.next;
        root.innerHTML = upgradesHtml(data);
    } }, () => {
        if (!gone)
            root.innerHTML = '<p class="k-notice bad" role="alert">The upgrade history couldn’t load. Open Upgrades again to retry.</p>';
    });
    return () => { gone = true; stop(); };
}
