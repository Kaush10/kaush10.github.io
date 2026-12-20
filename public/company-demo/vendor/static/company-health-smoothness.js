import { esc, fmtWhen } from './ui.js';
import { listEnd } from './auto-load.js';
const BASE = '/apps/company/health';
const VIEWS = { phone: 'Phone', ipad: 'iPad', desktop: 'Desktop' };
const METRICS = { loadMs: 'Content ready', frameP95Ms: 'Frame interval · 95th percentile', longTaskMs: 'Main-thread work over 50 ms' };
const ms = n => Number.isFinite(n) ? `${n.toLocaleString('en-US', { maximumFractionDigits: 1 })} ms` : 'Not measured';
const back = (label = 'Health', href = BASE) => `<nav class="ceh-crumbs" aria-label="Health groups"><a class="k-btn soft" href="${href}" data-link>${esc(label)}</a></nav>`;
const latestLine = h => h?.latest ? `Measured ${fmtWhen(h.latest.at)}${h.stale ? ' · update due' : ''}` : 'Not measured yet';
const routeLink = r => `${BASE}/motion/${encodeURIComponent(r.key)}`;
export function smoothnessTitle(h, [group, id]) {
    if (group === 'motion')
        return motionRow(h, id)?.route || 'Reading unavailable';
    return VIEWS[id] ? `${VIEWS[id]} smoothness` : 'Daily smoothness';
}
function motionRow(h, id) { try {
    return h?.latest?.rows?.find(r => r.key === decodeURIComponent(id));
}
catch {
    return null;
} }
export function smoothnessDoor(h) { return `<div class="k-ledger"><a href="${BASE}/smoothness" data-link><span class="k-ledger-label">Daily smoothness<small>${esc(latestLine(h))}${h?.latest?.regressions?.length ? ' · slower readings found' : ''}</small></span></a></div>`; }
export function smoothnessHtml(h, path, limit = 12) {
    if (path[0] === 'motion')
        return motionHtml(h, path[1]);
    const latest = h?.latest, view = path[1], rows = (latest?.rows || []).filter(r => !view || r.viewport === view);
    const slower = new Set((latest?.regressions || []).map(f => `${f.route}|${f.viewport}`));
    const job = h?.job;
    const progress = job ? `<p class="k-notice"><span>${esc(({ running: 'Measuring', paused: 'Paused', incomplete: 'Incomplete' })[job.status] || 'Waiting')} · ${job.completed} of ${job.total || 'unknown'} routes saved.${job.status === 'running' ? '' : ' The next quiet-hour heartbeat will resume.'}${job.reason ? ` ${esc(job.reason)}` : ''}</span></p>` : '';
    const introduction = `${back(view ? 'Daily smoothness' : 'Health', view ? `${BASE}/smoothness` : BASE)}${progress}<div class="k-statusline ceh-line"><p>${latest ? `${latest.rows.length} complete route readings.${slower.size ? ` ${slower.size} slower than baseline.` : ' No measured regressions.'}` : 'Waiting for the first complete daily scan.'}</p><small class="k-faint">${esc(latestLine(h))}</small></div>`;
    if (!latest)
        return `${introduction}<p class="k-muted">Measurements start between 1 and 6 AM. Games pause the scan; saved routes resume when work is allowed. Later shipments do not cancel it.</p>`;
    const context = `<p class="k-muted">Release ${esc(latest.release)} · ${esc(h.limitation)} Baselines use the first complete daily sample. A ticket is filed above a 25% increase, with minimum increases of 100 ms for content and main-thread work, or 8 ms for frames.</p>`;
    if (!view)
        return `${introduction}<div class="k-ledger">${Object.entries(VIEWS).map(([id, label]) => {
            const count = rows.filter(r => r.viewport === id).length, over = rows.filter(r => r.viewport === id && slower.has(`${r.route}|${id}`)).length;
            return `<a class="k-row wrap ceh-check" href="${BASE}/smoothness/${id}" data-link><span class="k-row-main"><span class="k-row-title">${label}</span><span class="k-row-sub">${count} routes · readings and history</span></span><span class="k-pill sm ${over ? 'bad' : 'plain'}">${over ? `${over} slower` : 'Measured'}</span></a>`;
        }).join('')}</div>${context}`;
    if (!VIEWS[view])
        return `${back('Daily smoothness', `${BASE}/smoothness`)}<p class="k-muted">This viewport is unavailable.</p>`;
    const ordered = [...rows].sort((a, b) => Number(slower.has(`${b.route}|${view}`)) - Number(slower.has(`${a.route}|${view}`)) || a.route.localeCompare(b.route));
    return `${introduction}<p class="k-faint">Frame interval, 95th percentile · open a route for content timing, main-thread work and history.</p><div class="k-ledger">${ordered.slice(0, limit).map(r => `<a class="k-row wrap ceh-check" href="${routeLink(r)}" data-link><span class="k-row-main"><span class="k-row-title">${esc(r.route)}</span><span class="k-row-sub">${slower.has(`${r.route}|${view}`) ? 'Slower than baseline' : 'Measured'} · ${esc(VIEWS[view])}</span></span><span class="k-rowwhen ceh-reading"><b>${esc(ms(r.frameP95Ms))}</b></span></a>`).join('')}</div>${ordered.length > limit ? listEnd('data-smoothness-more', 'More routes') : ''}${context}`;
}
function motionHtml(h, id) {
    const r = motionRow(h, id);
    if (!r)
        return `${back('Daily smoothness', `${BASE}/smoothness`)}<p class="k-muted">This route is no longer in the latest scan. Its earlier evidence remains in the saved reports.</p>`;
    const baseline = h.baselines?.[r.key], history = h.history?.[r.key] || [], regressions = (h.latest.regressions || []).filter(f => f.route === r.route && f.viewport === r.viewport);
    const area = regressions[0]?.area, ticket = area && h.filed?.[area];
    return `${back(`${VIEWS[r.viewport]} smoothness`, `${BASE}/smoothness/${r.viewport}`)}<p class="k-muted">${esc(r.route)} · ${esc(VIEWS[r.viewport])} · measured ${esc(fmtWhen(r.at))}${h.stale ? ' · update due' : ''}</p>
<div class="k-ledger">${Object.entries(METRICS).map(([key, label]) => `<li class="k-row wrap ceh-check"><span class="k-row-main"><span class="k-row-title">${esc(label)}</span><span class="k-row-sub">${baseline ? `Baseline ${esc(ms(baseline[key]))} · ${esc(fmtWhen(baseline.at))}` : 'Baseline pending'}</span></span><span class="k-rowwhen ceh-reading">${regressions.some(f => f.key === `${r.key}|${key}`) ? '<span class="k-pill sm bad">Slower</span>' : ''}<b>${esc(ms(r[key]))}</b></span></li>`).join('')}</div>
${ticket ? `<p><a class="k-btn outline" href="/apps/company/work/${encodeURIComponent(ticket)}" data-link>View recorded repair ticket</a></p>` : ''}
<section class="k-group"><h2 class="k-eyebrow">Daily history · last ${history.length} samples</h2><ol class="k-ledger">${[...history].reverse().map(s => `<li class="k-row wrap"><span class="k-row-main"><span class="k-row-title">${esc(s.day)}</span><span class="k-row-sub">Content ${esc(ms(s.loadMs))} · frames ${esc(ms(s.frameP95Ms))} · main-thread work ${esc(ms(s.longTaskMs))}</span></span></li>`).join('')}</ol></section><p class="k-muted">${esc(h.limitation)} Frame intervals are sampled while idle; content timing runs from navigation to settled content. These are PC browser measurements at each screen size.</p>`;
}
