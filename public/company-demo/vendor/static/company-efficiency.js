import { esc, avatar } from './ui.js';
const usd = n => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const percent = n => `${Math.round(n * 100)}%`;
const price = row => row.usd != null ? usd(row.usd) : row.knownUsd > 0 ? `at least ${usd(row.knownUsd)}` : 'Usage unavailable';
const date = at => new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const stat = (value, label) => `<div class="k-stat"><div class="k-stat-value">${esc(value)}</div><div class="k-stat-label">${esc(label)}</div></div>`;
export function efficiencyHtml(d, { folds = new Set(), stale = false } = {}) {
    if (!d)
        return '<p class="k-muted">Weekly efficiency is unavailable. Run history is still below.</p>';
    const b = d.breakdown, release = d.releases;
    const cost = d.perShippedTicket != null ? usd(d.perShippedTicket) : '—';
    const overhead = b.company.share != null ? percent(b.company.share) : '—';
    const failures = release.failureRate != null ? percent(release.failureRate) : '—';
    const open = key => folds.has(key) ? ' open' : '';
    const row = (key, title, body, value = '') => `<details class="rn-fold" data-fold="${key}"${open(key)}><summary><span>${title}</span>${value ? `<small>${esc(value)}</small>` : ''}<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></summary><div class="rn-fold-body">${body}</div></details>`;
    const threads = d.topThreads.map(t => `<details class="k-fold" data-key="${esc(t.threadId)}" data-eff-thread data-fold="${esc(`eff-thread:${t.threadId}`)}"${open(`eff-thread:${t.threadId}`)}>
    <summary>${avatar({ id: t.staff, name: t.name, picture: t.picture })}<span>${esc(t.name)} · ${esc(price(t))}</span></summary>
    <p class="k-faint">${t.shipped.length} shipped ticket${t.shipped.length === 1 ? '' : 's'} · ${t.records} recorded replies</p>
    <a class="k-row wrap" href="${esc(t.href)}" data-link><span class="k-row-title">Open this thread</span></a>
    ${t.shipped.length ? `<ul class="k-list">${t.shipped.map(s => `<li><a class="k-row wrap" href="${esc(s.href)}" data-link><span class="k-row-main"><span class="k-row-title">${esc(s.title)}</span></span></a></li>`).join('')}</ul>` : '<p class="k-muted">No ticket delivery is recorded for this thread in these seven days. Its work may still be in progress.</p>'}
  </details>`).join('');
    const pairs = d.handovers.pairs;
    const releaseBasis = `${release.attempts == null ? 'Release outcomes are temporarily unavailable.' : release.attempts ? `${release.failed} of ${release.attempts} completed release attempts failed checks or rolled back (${failures}).` : 'No completed release attempt is recorded in this window.'}${release.since && Date.parse(release.since) > Date.parse(d.since) ? ` Retained release records begin ${date(release.since)}.` : ''}${release.malformed ? ` ${release.malformed} unreadable release records are excluded.` : ''}`;
    const priceBasis = `Your plans are flat; this is a usage comparison, not an extra bill.${d.spending.unpriced ? ` ${d.spending.unpriced} ${d.spending.unpriced === 1 ? 'reply has' : 'replies have'} no recorded price, so cost per ticket and spending shares remain unavailable.` : !d.spending.records ? ' No mapped usage is recorded for this window.' : ''}`;
    return `<header><p class="k-eyebrow">${esc(date(d.since))} – ${esc(date(d.until))} · last seven days</p><h2 class="k-card-title">What the company got done</h2></header>
    ${stale ? '<p class="k-notice" role="status">The latest refresh is unavailable. These are the last recorded figures.</p>' : ''}
    <div class="k-stat-row">${stat(cost, 'per shipped ticket')}${stat(overhead, 'running Company')}</div>
    <p class="k-card-foot">${d.shippedTickets} shipped ticket${d.shippedTickets === 1 ? '' : 's'} · ${esc(price(d.spending))} API equivalent${d.spending.unpriced ? ' · partial pricing' : ''}</p>
    <div class="rn-folds">
    ${row('eff-breakdown', 'Where the work went', `
      <ul class="k-ledger dense">${[['company', 'Running Company'], ['building', 'Building products'], ['unknown', 'Unclassified work']].map(([key, name]) => `<li><span class="k-ledger-label">${name}</span><span class="k-ledger-value">${esc(price(b[key]))}${b[key].share != null ? ` · ${percent(b[key].share)}` : ''}</span></li>`).join('')}</ul>
      <p class="k-faint">Company tickets (including its screens), control roles and short wake-ups count as running Company. Other named product tickets count as building. Overlapping or unattributed work stays separate.</p>
    `)}
    ${row('eff-releases', 'Release failures', `<p class="k-faint">${esc(releaseBasis)}</p>`, release.attempts == null ? 'Unavailable' : release.attempts ? failures : 'No attempts')}
    ${row('eff-threads', `The ${d.topThreads.length} priciest threads`, `<p class="k-faint">By priced usage; unpriced replies can change the order. Open a thread to see what it shipped.</p>${threads || '<p class="k-muted">No mapped Company usage is recorded.</p>'}`)}
    ${row('eff-handovers', 'Fresh handovers', `
      <p class="k-faint">${pairs.length ? `${pairs.length} measured comparison${pairs.length === 1 ? '' : 's'}` : 'Waiting for comparable usage.'}</p>
      <p>Saved work moves to a fresh thread after 500 messages or a ticket closes, when another ticket is ready. The same agent, memory, ticket owners and old chats remain. Running turns and questions wait.</p>
      ${pairs.map(p => `<p><a href="/company/agents/${encodeURIComponent(p.afterThread)}" data-link>${esc(p.name)}</a>: ${p.beforeInput.toLocaleString()} → ${p.afterInput.toLocaleString()} input tokens per recorded reply${p.reduction != null ? ` (${percent(Math.abs(p.reduction))} ${p.reduction >= 0 ? 'lower' : 'higher'})` : ''}.</p>`).join('')}
      <p class="k-faint">${esc(d.handovers.basis)}${d.handovers.waiting ? ` ${d.handovers.waiting} handover${d.handovers.waiting === 1 ? ' needs' : 's need'} comparable samples.` : ''}</p>
    `)}
    ${row('eff-basis', 'How to read these figures', `<p class="k-faint">${esc(priceBasis)}</p><p class="k-faint">${esc(d.basis)} Release attempts waiting for the lane are excluded. Runs is the current source. The old daily audit stopped on Oct 14 and is retained as history.</p>`)}
    </div>`;
}
