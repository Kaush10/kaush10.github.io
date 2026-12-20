import { api } from './api.js';
import { esc, fmtDay, fmtWhen, ICONS } from './ui.js';
import { stableHTML } from './stable-html.js';
import { liveRefresh } from './live.js';
import { autoLoad } from './auto-load.js';
import { smoothnessDoor, smoothnessHtml, smoothnessTitle } from './company-health-smoothness.js';
import { productAcceptanceHtml } from './product-acceptance.js';
const oldBy = at => { const days = Math.floor((Date.now() - Date.parse(at)) / 86400e3); return days >= 1 ? ` · ${days === 1 ? 'a day' : `${days} days`} old` : ''; };
const amount = (n, unit) => n == null ? 'Not measured' : (unit === 'ms' ? `${(n / 1000).toFixed(1)} s` : `${n.toLocaleString('en-US', { maximumFractionDigits: 1 })} ${unit}`);
const PAGE = { '/': 'Home', '/usage': 'Usage', '/inbox': 'Inbox', '/pc': 'PC', '/library': 'Library', '/me': 'You' };
const pageName = (route) => {
    if (PAGE[route])
        return PAGE[route];
    const company = /^\/(?:apps\/)?company(?:\/([^/]+))?/.exec(route);
    if (company)
        return { settings: 'Company settings', work: 'Work', people: 'People', health: 'Company health', history: 'Company history', jane: 'Working Jane', picture: 'Full picture', now: 'Company now', releases: 'Shipments' }[company[1]] || 'Company';
    return { '/jane': 'Jane', '/apps/storage': 'Storage', '/apps/music': 'Music' }[route] || 'App page';
};
export function responseName(id) {
    const [, method, path] = /^request:(\w+) ([^ ?]+)/.exec(id) || [];
    if (!path)
        return 'App response';
    if (!path.startsWith('/api/'))
        return /\.css$/.test(path) ? 'App styles' : /\.js$/.test(path) ? 'App scripts' : 'Opening an app';
    if (path === '/api/jane/in-use')
        return 'Telling Jane you are here';
    if (/^\/api\/inbox\/return-visit(?:\/|$)/.test(path))
        return method === 'GET' ? 'Catching up in Inbox' : 'Saving your Inbox reply';
    if (/^\/api\/company\/people\/[^/]+\/chat(?:\/|$)/.test(path))
        return method === 'GET' ? 'Reading a team conversation' : 'Sending a message to the team';
    if (path === '/api/company/people')
        return method === 'GET' ? 'Opening People' : 'Updating People';
    if (/^\/api\/company\/people\/[^/]+$/.test(path))
        return method === 'GET' ? 'Opening a person' : 'Updating a person';
    if (path === '/api/company/scheduler')
        return method === 'GET' ? 'Checking who can work' : 'Updating work schedules';
    if (path === '/api/company/ships')
        return method === 'GET' ? 'Checking shipments' : 'Updating shipments';
    if (path === '/api/company')
        return method === 'GET' ? 'Opening Company' : 'Updating Company';
    if (path === '/api/readings/resume')
        return 'Refreshing your open pages';
    if (/^\/api\/company\/controls(?:\/|$)/.test(path))
        return 'Company settings';
    if (/^\/api\/company\/work(?:\/|$)/.test(path))
        return method === 'GET' ? 'Opening Work' : 'Updating work';
    if (/^\/api\/company\/conversations(?:\/|$)/.test(path))
        return 'Team conversations';
    if (/^\/api\/chat(?:\/|$)/.test(path))
        return 'Talking with Jane';
    const area = path.split('/')[2];
    return `${{ company: 'Company', pc: 'PC', usage: 'Usage', inbox: 'Inbox', library: 'Library', games: 'Games', zzz: 'ZZZ', nikke: 'NIKKE', genshin: 'Genshin', jane: 'Jane', storage: 'Storage', readings: 'Page refresh', me: 'Your account' }[area] || 'App'} responses`;
}
export function healthName(c) {
    const id = String(c.id || '');
    if (id.startsWith('page:'))
        return `${pageName(id.slice(5))} on a phone`;
    if (id.startsWith('frontend-page:'))
        return `${pageName(c.route || id.slice(14).split(':')[0])} code`;
    if (id.startsWith('request:'))
        return responseName(id);
    if (id === 'tests' && /full test suite/.test(c.label || ''))
        return 'The test suite';
    return { stall: 'Server freezes', tests: 'Ordinary tests', 'tests:browser': 'Browser tests', frontend: 'Total frontend size' }[id] || c.label;
}
export function healthSource(c) {
    const id = String(c.id || '');
    if (id.startsWith('page:'))
        return `Phone check: ${id.slice(5)}`;
    if (id.startsWith('request:'))
        return id.slice(8);
    if (id === 'stall')
        return 'Time the app stopped responding';
    if (id === 'frontend')
        return 'All shipped scripts and styles · uncompressed trend';
    const n = id.startsWith('tests') && /for (\d+) tests/.exec(c.detail || '')?.[1];
    const failing = /(\d+) failing/.exec(c.detail || '')?.[1];
    if (n)
        return `${Number(n).toLocaleString('en-US')} tests${failing ? `, ${failing} failing` : ''}`;
    const detail = String(c.detail || '').replace(/ on \d{4}-\d{2}-\d{2}/g, '');
    return id.startsWith('frontend-page:') ? `${c.route || id.slice(14).split(':')[0]} · ${detail}` : detail;
}
const BASE = '/apps/company/health';
const GROUPS = {
    responses: 'Responses', files: 'App files', phone: 'Phone pages', code: 'Page downloads', system: 'Server & build', hygiene: 'Weekly hygiene',
};
const checkCount = (n) => `${n}\u00a0${n === 1 ? 'check' : 'checks'}`;
const ticketWords = t => t.open ? (t.source === 'group' ? 'shared ticket open' : 'ticket open')
    : ({ done: 'ticket done', cancelled: 'ticket dropped', parked: 'ticket set aside', missing: 'ticket not found', unavailable: 'ticket not found' })[t.status] || 'ticket filed';
const ticketLine = t => { const w = ticketWords(t); return `${w[0].toUpperCase()}${w.slice(1)}${!t.open && ['done', 'cancelled', 'parked'].includes(t.status) ? ' since this reading' : ''}.`; };
const filedDay = d => { const day = /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? fmtDay(`${d}T12:00`) : d; return day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : day; };
const AREAS = {
    company: 'Company', jane: 'Jane & conversations', pc: 'PC', usage: 'Usage', inbox: 'Inbox',
    home: 'Home', games: 'Games', me: 'Account', 'brown-dust-2': 'Brown Dust 2',
    storage: 'Storage', library: 'Library', nikke: 'NIKKE', zzz: 'ZZZ', genshin: 'Genshin',
    kaushos: 'KaushOS', scripts: 'Shared scripts', phone: 'Phone scripts', styles: 'Style sheets',
    design: 'Design assets', pages: 'Pages & other files',
};
const requestPath = (c) => String(c.id).slice(8).split(' ')[1] || '/';
const groupOf = (c) => String(c.id).startsWith('frontend-page:') ? 'code' : String(c.id).startsWith('page:') ? 'phone' : String(c.id).startsWith('request:')
    ? (requestPath(c).startsWith('/api/') ? 'responses' : 'files') : 'system';
const areaOf = (c, group) => {
    if (group === 'code') {
        const route = c.route || String(c.id).slice(14).split(':')[0];
        if (/^\/(?:apps\/)?company(?:\/|$)/.test(route))
            return 'company';
        if (route === '/')
            return 'home';
        const area = route.replace(/^\/apps\//, '/').split('/')[1];
        return AREAS[area] ? area : 'kaushos';
    }
    const path = requestPath(c);
    if (group === 'responses') {
        const area = path.split('/')[2];
        if (area === ':id')
            return 'jane';
        return ['company', ':id', 'pc', 'usage', 'inbox', 'storage', 'library', 'nikke', 'zzz', 'genshin'].includes(area) ? area : 'kaushos';
    }
    return path.startsWith('/ds/') ? 'design' : /\.css$/.test(path) ? 'styles'
        : path.startsWith('/static/phone/') ? 'phone' : /\.js$/.test(path) ? 'scripts' : 'pages';
};
const rank = c => c.ok === false ? 0 : c.ok == null ? 1 : 2;
const severity = (a, b) => rank(a) - rank(b) || (b.budget ? b.value / b.budget : 0) - (a.budget ? a.value / a.budget : 0);
export function healthGroups(checks, group) {
    const buckets = new Map();
    for (const c of checks) {
        if (group && groupOf(c) !== group)
            continue;
        const id = group ? areaOf(c, group) : groupOf(c);
        if (!buckets.has(id))
            buckets.set(id, { id, label: (group ? AREAS : GROUPS)[id], checks: [] });
        buckets.get(id).checks.push(c);
    }
    return [...buckets.values()].map(g => ({ ...g, checks: g.checks.sort(severity), over: g.checks.filter(c => c.ok === false).length, waiting: g.checks.filter(c => c.ok == null).length }))
        .sort((a, b) => severity(a.checks[0], b.checks[0]) || a.label.localeCompare(b.label));
}
export function healthView(d, [group, area] = []) {
    const all = d?.checks || [];
    if (['smoothness', 'motion'].includes(group))
        return { title: smoothnessTitle(d?.smoothness, [group, area]), checks: [], groups: null, over: 0 };
    if (group === 'check')
        return { title: healthCheck(d, area) ? healthName(healthCheck(d, area)) : 'Check unavailable', checks: [], groups: null, over: 0 };
    const checks = all.filter(c => (!group || groupOf(c) === group) && (!area || areaOf(c, group) === area)).sort(severity);
    const grouped = !group || !area && ['responses', 'files', 'code'].includes(group);
    return { title: area ? AREAS[area] || 'Health' : GROUPS[group] || 'Health', checks,
        groups: grouped ? healthGroups(all, group) : null, over: checks.filter(c => c.ok === false).length, waiting: checks.filter(c => c.ok == null).length };
}
function healthCheck(d, id) {
    try {
        return d?.checks?.find(c => String(c.id) === decodeURIComponent(id));
    }
    catch {
        return null;
    }
}
const checkHref = c => `${BASE}/check/${encodeURIComponent(c.id)}`;
const signal = (ok, trend = false) => `<span class="k-pill sm ${trend || ok == null ? 'plain' : ok ? 'ok' : 'bad'}">${trend ? 'Trend' : ok == null ? 'Waiting' : ok ? 'Within' : 'Over'}</span>`;
function checkHtml(d, id) {
    const c = healthCheck(d, id), back = `<nav class="ceh-crumbs" aria-label="Health groups"><a class="k-btn ghost" href="${BASE}" data-link>Health</a></nav>`;
    if (!c)
        return `${back}<p class="k-muted">This check is no longer in the current scan. Open Health for the current checks.</p>`;
    const group = groupOf(c), area = areaOf(c, group), ticket = d.ticketLinks?.[c.id] || (d.filed?.[c.id] ? { id: d.filed[c.id], open: false } : null);
    const parent = ['responses', 'files', 'code'].includes(group) ? `${group}/${area}` : group;
    return `${back}<div class="k-reader-head"><p>${signal(c.ok, c.trend)} <span class="k-faint">Measured ${esc(fmtWhen(d.at))}</span></p></div>
<div class="k-stat-row"><div class="k-stat"><div class="k-stat-value">${esc(c.id === 'stall' && !c.value ? 'None' : amount(c.value, c.unit))}</div><div class="k-stat-label">Measured</div></div>
${c.budget == null ? '' : `<div class="k-stat"><div class="k-stat-value">${esc(amount(c.budget, c.unit))}</div><div class="k-stat-label">Budget</div></div>`}</div>
<section class="k-group k-prose k-reader"><h2>Where this reading comes from</h2>${String(c.id).startsWith('request:') ? `<p><code>${esc(String(c.id).slice(8))}</code></p>` : ''}<p>${esc(c.detail || healthSource(c))}</p>
${c.trend ? '<p>This total tracks the uncompressed frontend over time. Each page download has its own budget.</p>' : ''}
${ticket ? `<p>${esc(ticketLine(ticket))}</p>` : ''}</section>
<div class="ceh-actions">${ticket?.id ? `<a class="k-btn primary" href="/apps/company/work/${esc(ticket.id)}" data-link>${ticket.open ? 'Open repair ticket' : 'View recorded ticket'}</a>` : ''}<a class="k-btn outline" href="${BASE}/${parent}" data-link>${esc(GROUPS[group])}</a></div>`;
}
export function healthHtml(d, path = [], limit = 12) {
    if (['smoothness', 'motion'].includes(path[0]))
        return smoothnessHtml(d?.smoothness, path, limit);
    if (path[0] === 'check')
        return checkHtml(d, path[1]);
    if (path[0] === 'hygiene')
        return hygieneHtml(d?.hygiene);
    const weekly = `<div class="k-ledger"><a href="${BASE}/hygiene" data-link><span class="k-ledger-label">Weekly hygiene<small>${d?.hygiene ? `Measured ${esc(fmtWhen(d.hygiene.at))}${d.hygiene.stale ? ' · update due' : ''}` : 'First measurement pending'}</small></span></a></div>`;
    if (!d?.checks?.length)
        return (!path.length ? productAcceptanceHtml(d?.acceptance?.products?.mail) : '') + '<p class="k-muted">Not measured yet: the health check runs each night.</p>' + (!path.length ? smoothnessDoor(d?.smoothness) + weekly : '');
    const [group, area] = path;
    const view = healthView(d, path);
    const links = d.ticketLinks || Object.fromEntries(Object.entries(d.filed || {}).map(([id, ticket]) => [id, { id: ticket, open: false }]));
    const names = new Map();
    for (const c of d.checks) {
        const name = healthName(c);
        names.set(name, (names.get(name) || 0) + 1);
    }
    const row = (c) => {
        const ticket = !c.ok && links[c.id];
        const inner = `<span class="k-row-main"><span class="k-row-title">${esc(healthName(c))}</span>
      <span class="k-row-sub">${esc(String(c.id).startsWith('request:') && names.get(healthName(c)) === 1 ? 'Response time' : healthSource(c))}${ticket ? ` · ${esc(ticketWords(ticket))}` : ''}</span></span>
      <span class="k-rowwhen ceh-reading">${signal(c.ok, c.trend)}<b>${esc(c.id === 'stall' && !c.value ? 'None' : amount(c.value, c.unit))}</b><small>${c.trend ? 'trend' : `budget ${esc(amount(c.budget, c.unit))}`}</small></span>`;
        return `<a class="k-row wrap ceh-check" href="${checkHref(c)}" data-link>${inner}</a>`;
    };
    const door = (g) => `<a class="k-row wrap ceh-check" href="${BASE}/${group ? `${esc(group)}/` : ''}${encodeURIComponent(g.id)}" data-link>
    <span class="k-row-main"><span class="k-row-title">${esc(g.label)}</span><span class="k-row-sub">${checkCount(g.checks.length)}</span></span>
    <span class="k-pill sm ${g.over ? 'bad' : g.waiting ? 'plain' : 'ok'}">${g.over ? `${g.over} over` : g.waiting ? 'Waiting' : 'On target'}</span></a>`;
    const crumb = group ? `<nav class="ceh-crumbs" aria-label="Health groups"><a class="k-btn soft" href="${BASE}" data-link>Health</a>${area ? `${ICONS.chevron}<a class="k-btn soft" href="${BASE}/${esc(group)}" data-link>${esc(GROUPS[group])}</a>` : ''}</nav>` : '';
    const tickets = view.checks.filter(c => !c.ok && links[c.id]?.open).length;
    return `${crumb}<div class="k-statusline ceh-line"><p>${view.over ? view.over === 1 ? 'One check is off target.' : 'Some checks are off target.' : view.waiting ? 'Waiting for measurements.' : 'Everything is on target.'}${view.over && view.waiting ? ' Some are still waiting.' : ''}
      ${tickets ? `<span class="k-muted">${tickets >= view.over ? view.over === 1 ? 'It already has a ticket.' : 'All already have tickets.' : tickets * 2 > view.over ? 'Most already have tickets.' : 'Some already have tickets.'}</span>` : ''}</p><small class="k-faint">Measured ${esc(fmtWhen(d.at))}${oldBy(d.at)}</small></div>
    ${!view.checks.length ? '<p class="k-muted">This group is no longer in this scan. Open Health for the current groups.</p>'
        : `${view.groups && view.over ? `<details class="k-fold" data-health-attention><summary>Needs attention · ${view.over} of ${view.checks.length}</summary><div class="k-ledger">${view.checks.filter(c => c.ok === false).map(row).join('')}</div></details>` : ''}
<section class="${view.groups && view.over ? 'k-group' : ''}" aria-label="${view.groups ? 'Check groups' : 'Checks'}">${view.groups ? '<h2 class="k-eyebrow">All checks</h2>' : ''}<div class="k-ledger">${view.groups ? view.groups.map(door).join('') : view.checks.map(row).join('')}</div></section>`}
    ${!group ? productAcceptanceHtml(d?.acceptance?.products?.mail) + `<section class="k-group" aria-label="Daily smoothness"><h2 class="k-eyebrow">Daily measurement</h2>${smoothnessDoor(d.smoothness)}</section><section class="k-group" aria-label="Weekly upkeep"><h2 class="k-eyebrow">Weekly upkeep</h2>${d.sweep ? `<div class="k-ledger"><${d.sweep.id === null ? 'li' : 'a'}${d.sweep.id === null ? '' : ` href="/apps/company/work/${esc(d.sweep.id || d.sweep.ticket)}" data-link`}><span class="k-ledger-label">This week's cleanup sweep<small>Filed ${esc(filedDay(d.sweep.day))} for Zoe 65${d.sweep.status ? ` · ${esc(ticketWords(d.sweep))}` : ''}</small></span></${d.sweep.id === null ? 'li' : 'a'}></div>` : ''}${weekly}</section>` : ''}`;
}
const bytes = n => n == null ? 'Waiting' : n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(2)} GB` : n >= 1024 ** 2 ? `${(n / 1024 ** 2).toFixed(1)} MB` : `${Math.round(n / 1024).toLocaleString('en-US')} KB`;
export function hygieneHtml(h) {
    const crumb = `<nav class="ceh-crumbs" aria-label="Health groups"><a class="k-btn soft" href="${BASE}" data-link>Health</a></nav>`;
    if (!h)
        return `${crumb}<p class="k-muted">The first weekly hygiene measurement is pending. The Company heartbeat will collect it when the work setting allows scans.</p>`;
    const t = h.targets, missing = n => n == null, idleFresh = h.idle && Date.parse(h.at) - Date.parse(h.idle.at) < 7 * 86400e3;
    const row = (name, value, target, source, format = n => n.toLocaleString('en-US'), partial = false) => `<li class="k-row wrap ceh-check"><span class="k-row-main"><span class="k-row-title">${esc(name)}</span><span class="k-row-sub">${esc(source)}</span></span><span class="k-rowwhen ceh-reading">${missing(value) ? '<span class="k-pill sm">Waiting</span>' : signal(value <= target)}<b>${partial ? 'At least ' : ''}${esc(missing(value) ? 'Waiting' : format(value))}</b><small>target ≤ ${esc(format(target))}</small></span></li>`;
    const listing = (title, list, field) => `<section class="k-group"><details><summary class="k-row"><span class="k-row-title">${esc(title)}</span></summary><ul class="k-ledger">${list.map(f => `<li class="k-row wrap ceh-check"><span class="k-row-main"><span class="k-row-title">${esc(f.path)}</span></span><span class="k-rowwhen"><b>${esc(bytes(f[field]))}</b></span></li>`).join('')}</ul></details></section>`;
    const readings = [[h.disk.bytes, t.diskBytes], [h.growth.weeklyBytes, t.weeklyGrowthBytes], [h.guards.duplicateHelpers, t.duplicateHelpers],
        [h.resources.available ? h.resources.stray.length : null, t.strayProcesses], [idleFresh ? h.idle.cpuPercent : null, t.idleCpuPercent], [idleFresh ? h.idle.ramBytes : null, t.idleRamBytes]];
    const over = readings.filter(([v, limit]) => !missing(v) && v > limit).length;
    const waiting = !h.disk.complete || readings.some(([value]) => missing(value));
    return `${crumb}<div class="k-statusline ceh-line"><p>${h.stale ? 'Weekly update due.' : over ? `${over} over target` : waiting ? 'Waiting for readings' : 'Within targets'}</p><small class="k-faint">Measured ${esc(fmtWhen(h.at))} · ${h.stale ? 'Last saved measurement shown' : `Next ${esc(fmtWhen(h.nextAt))}`}</small></div>
<section><ul class="k-ledger">${[
        row('State on disk', h.disk.bytes, t.diskBytes, h.disk.complete ? 'Public KaushOS and Company state' : 'Partial scan; total is a lower bound', bytes, !h.disk.complete),
        row('Growth per week', h.growth.weeklyBytes, t.weeklyGrowthBytes, h.growth.since ? `Compared with ${fmtWhen(h.growth.since)}` : 'A second weekly measurement is needed', bytes),
        row('Shared helper copies', h.guards.duplicateHelpers, t.duplicateHelpers, 'Existing source occurrences; new copies fail the suite'),
        row('Stray process candidates', h.resources.available ? h.resources.stray.length : null, t.strayProcesses, 'Orphaned test browsers older than 30 minutes'),
        row('Idle stack CPU', idleFresh ? h.idle.cpuPercent : null, t.idleCpuPercent, idleFresh ? `Quiet sample ${fmtWhen(h.idle.at)}` : h.resources.basis || h.resources.reason, n => `${n.toFixed(1)}%`),
        row('Idle stack memory', idleFresh ? h.idle.ramBytes : null, t.idleRamBytes, 'Working set of Company tools, T3 and local voice/model processes', bytes)
    ].join('')}</ul></section>
<p class="k-muted">${esc(h.disk.excluded)} Measurements are read-only; only this saved snapshot is updated.</p>
<p class="k-muted">${h.guards.violations ? `${h.guards.violations} source guard findings need attention.` : 'No new source drift found.'} ${h.guards.exceptions} reasoned exceptions cover existing code.</p>
${h.growth.largest.length ? listing('Largest growing files', h.growth.largest, 'growthBytes') : '<p class="k-muted">File growth will appear after the next weekly measurement.</p>'}
${listing('Largest state files', h.growth.largestFiles, 'bytes')}`;
}
export function mountHealth(root, path = []) {
    let gone = false, shown = 12, current, generation = 0;
    let motionKey = '';
    try {
        if (path[0] === 'motion')
            motionKey = decodeURIComponent(path[1]);
    }
    catch { }
    root.innerHTML = '<div class="cr cm ceh"><h1 class="k-sr-only">Health</h1><div data-body><p class="k-muted" role="status" aria-busy="true">Reading health…</p></div></div>';
    const body = root.querySelector('[data-body]');
    const paint = d => {
        root.querySelector('h1').textContent = healthView(d, path).title;
        const attentionOpen = body.querySelector('[data-health-attention]')?.open;
        stableHTML(body, healthHtml(d, path, shown));
        if (attentionOpen)
            body.querySelector('[data-health-attention]')?.setAttribute('open', '');
    };
    const load = () => {
        const version = ++generation;
        return api('GET', `/api/company/health${path[0] === 'motion' ? `?motion=${encodeURIComponent(motionKey)}` : ''}`).then((d) => { if (!gone && version === generation) {
            current = d;
            paint(d);
        } }, (err) => { if (!gone && version === generation)
            stableHTML(body, `<p class="k-notice bad" role="alert"><span>Health couldn’t load. ${esc(err.message)}</span></p>`); });
    };
    load();
    const stop = liveRefresh(load, '/api/company/health'), stopMore = autoLoad(body, '[data-smoothness-more]', () => { shown += 12; if (current)
        paint(current); });
    return () => { gone = true; stop(); stopMore(); };
}
