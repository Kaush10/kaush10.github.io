const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = value => value == null ? '—' : `$${value.toFixed(2)}`;
const hours = value => value == null ? '—' : value < 1 ? `${Math.round(value * 60)} min` : `${value.toFixed(1)} h`;
const count = value => value == null ? '—' : String(value);
const metrics = [['companyShare', 'Found by the company', value => value == null ? '—' : `${value}%`],
    ['resolveHours', 'Time to resolve', hours], ['repeats', 'Repeat incidents', count],
    ['ships', 'Recorded ships', count], ['costPerShip', 'Cost per ship', money]];
export function improvementContents(data, { lineChart, bare = false } = {}) {
    if (!data)
        return bare ? '<p class="k-popout-say">Improvement evidence is not available yet.</p>' : '<section class="ca-board-sec"><div class="k-sec"><h2>Getting better</h2></div><p class="k-muted">Improvement evidence is not available yet.</p></section>';
    const summary = data.summary || {};
    const stat = ([key, label, format]) => `<div class="k-stat"><div class="k-stat-value">${esc(format(summary[key] ?? null))}</div><div class="k-stat-label">${label}</div></div>`;
    const charts = (rows, name) => `<details class="k-fold" data-improvement-details="${name}"><summary>${name === 'daily' ? 'Day by day' : 'Week by week'}</summary><div class="cn-improvement-trends">${metrics.map(([key, label, format]) => {
        const points = rows.map(row => ({ y: row[key], label: row.label, value: `${label}: ${format(row[key])} · company ${row.company}, Kaush ${row.kaush}, source unknown ${row.unknown} · ${row.pricedShips}/${row.ships} ships priced` }));
        return `<div><h3>${label}</h3>${points.some(point => point.y != null) && lineChart ? lineChart({ points, label: `${label}, ${name}`, axis: format }) : '<p class="k-muted">No complete measurement yet.</p>'}</div>`;
    }).join('')}</div></details>`;
    const incidents = (data.open || []).map(row => `<a class="k-row wrap" href="/apps/company/work/${encodeURIComponent(row.ticket || '')}" data-link><span class="k-row-title">${esc(row.title)}</span><span class="k-row-sub">${esc(row.ownerName || row.owner || 'Finding an owner')}${row.accountabilityTicket ? ' · CEO linked' : ''}</span></a>`).join('');
    const lessons = (data.lessons || []).map(row => `<div class="k-row wrap"><span class="k-row-title">${esc(row.lesson)}</span><span class="k-row-sub">Check: ${esc(typeof row.guard === 'string' ? row.guard : row.guard?.check || 'Pending')}</span></div>`).join('');
    const d = data.design, signed = n => n > 0 ? `+${n}` : String(n);
    const design = d ? `<div class="k-sec"><h3>Design eyes</h3><small>Last 7 days</small></div><div class="k-stat-row">${[
        [d.kaushSignals ? `${d.caughtFirst}/${d.kaushSignals}` : '—', 'Caught before you'],
        [count(d.kaushOnly), 'Only you saw'],
        [d.debt == null ? '—' : `${d.debt}${d.debtWeekAgo != null && d.debtWeekAgo !== d.debt ? ` (${signed(d.debt - d.debtWeekAgo)})` : ''}`, 'Design debt'],
        [d.reviewsDue ? `${d.reviewsHeld}/${d.reviewsDue}` : '—', 'Reviews held'],
    ].map(([value, label]) => `<div class="k-stat"><div class="k-stat-value">${esc(value)}</div><div class="k-stat-label">${label}</div></div>`).join('')}</div><p class="k-muted">${d.routes} screens in the atlas · ${d.changed} changed since the last design review${d.reviewsMissed ? ` · ${d.reviewsMissed} review${d.reviewsMissed > 1 ? 's' : ''} missed` : ''}.</p>` : '';
    const audits = (data.audits || []).map(row => {
        const chunks = row.chunks || [], done = chunks.filter(chunk => ['passed', 'failed'].includes(chunk.status)).length;
        return `<div class="k-row wrap"><span class="k-row-title">Release ${esc(row.release.slice(0, 12))}</span><span class="k-row-sub">${esc(row.status)} · ${done}/${chunks.length} screen pairs checked${row.status === 'not-needed' ? ' · no screen change' : ''}</span></div>`;
    }).join('');
    return `<section class="ca-board-sec" aria-labelledby="now-improvement-title"><div class="k-sec"><h2 id="now-improvement-title">Getting better</h2><small>Last 7 days${data.stale ? ' · check overdue' : ''}</small></div><div class="k-stat-row">${metrics.map(stat).join('')}</div><p class="k-muted">${summary.company || 0} found by the company · ${summary.kaush || 0} reported by you · ${summary.unknown || 0} without a recorded source. ${summary.pricedShips || 0}/${summary.ships || 0} ships priced.</p>${design}${charts(data.daily || [], 'daily')}${charts(data.weekly || [], 'weekly')}<details class="k-fold" data-improvement-details="evidence"><summary>Incidents, checks and lessons</summary><p class="k-muted">${esc(data.basis)}${data.since ? ` Collection began ${esc(new Date(data.since).toLocaleDateString('en-US'))}.` : ''}</p><div class="k-list">${incidents || '<p class="k-muted">No open incidents in this reading.</p>'}${audits}${lessons}</div></details></section>`;
}
export function improvementHtml(data, options = {}) {
    const share = data?.summary?.companyShare;
    const score = share == null ? 'Collecting evidence' : `${share}% found by the company`;
    return `<details class="k-fold" data-improvement-details="overview"><summary>Getting better · ${esc(score)}${data?.stale ? ' · last reading' : ''}</summary>${improvementContents(data, options)}</details>`;
}
