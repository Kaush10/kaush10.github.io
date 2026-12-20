import { api } from './api.js';
import { liveRefresh } from './live.js';
import { readStreaming } from './read-cache.js';
import { ago, esc, ICONS } from './ui.js';
import { stableHTML } from './stable-html.js';
import { countTo } from './motion.js';
export const RELEASES = '/apps/company/releases';
const STEPS = [['tests', 'Tests'], ['going live', 'Health check'], ['live', 'Live']];
export const activeRequest = d => d.running || (() => { const request = d.waiting?.find(row => row.handIn?.status === 'running'); return request ? { ...request, step: 'hand-in', startedAt: request.handIn.startedAt || request.reasonAt || request.at, stage: request.handIn.active ? `Hand-in · ${request.handIn.active}` : 'Checking hand-in', testProgress: { total: request.handIn.selected, completed: request.handIn.completed || 0 } } : null; })();
export const RECENT = 24 * 3600e3;
export const clock = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 3600 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min`; };
export const clockHTML = (ms) => clock(ms).split(/(\d+)/).map((p, i) => i % 2 ? `<span data-count>${p}</span>` : esc(p)).join('');
const setClock = (t, ms) => {
    const parts = clock(ms).split(/(\d+)/), spans = [...t.querySelectorAll(':scope > [data-count]')];
    const fixed = [...t.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join('|');
    if (spans.length !== (parts.length - 1) / 2 || fixed !== parts.filter((p, i) => !(i % 2) && p).join('|')) {
        t.innerHTML = clockHTML(ms);
        return;
    }
    parts.forEach((p, i) => { if (i % 2)
        countTo(spans[(i - 1) / 2], spans[(i - 1) / 2].textContent, p); });
};
export const who = (x) => x?.kind === 'daily-check' ? 'Daily checks' : x?.from?.name || 'Owner not recorded';
export const what = (x) => x?.tickets?.length ? x.tickets.map((t) => t.title).join(', ') : x?.commit ? 'a change' : '';
export const tone = (h) => (['shipped', 'checked'].includes(h.outcome) ? 'ok' : ['pending', 'interrupted', 'rollback pending'].includes(h.outcome) ? 'idle' : h.outcome === 'phone check failed' || /^live\b/i.test(h.message || '') ? 'live' : 'bad');
const OUTCOME = { ok: 'Shipped', idle: 'Not finished', live: 'Live, a check failed', bad: 'Didn’t ship' };
export const outcomeText = h => ({ 'checked': 'Daily checks passed', 'checked with failures': 'Daily checks found failures', 'check failed': 'Daily checks failed', 'pending': 'Activation pending', 'interrupted': 'Interrupted', 'rollback pending': 'Rollback pending', 'rolled back': 'Rolled back' })[h.outcome] || OUTCOME[tone(h)];
const heldWords = r => /^Releases are on hold (until the current one|for the current system event or release)/.test(r) ? 'Behind the current release' : r.replace(/^Releases are on hold for "(.+?)".*$/, 'On hold for $1');
const plainWait = w => w.held === 'integration' ? 'Waiting to merge into main' : w.held === 'lock' ? String(w.reason || '').replace(/^Release lock held by (.+)$/, (_, name) => /^the /.test(name) ? 'Behind the current release' : `Behind ${name}’s release`) : w.reason && heldWords(String(w.reason));
export const waitText = w => plainWait(w) || (w.held === 'game' ? 'Held for your game' : w.held === 'batch' ? 'Waiting for the next batch' : w.held === 'lock' ? 'Waiting for the current release lock' : 'Waiting for the release train');
export const recentFailure = (d) => (d?.lastFailure && !d.lastFailure.incidentId && Date.now() - d.lastFailure.at < RECENT && d.history[0]?.at === d.lastFailure.at ? d.lastFailure : null);
const stepsFor = r => r.flood ? [['merge', 'Merge'], ['build', 'Build'], ['going live', 'Going live'], ['live', 'Live']] : r.kind === 'daily-check' ? [['tests', 'Daily report']] : r.handIn ? [['hand-in', 'Hand-in'], ...STEPS] : STEPS;
const stepAt = (r) => stepsFor(r).findIndex(([k]) => k === (r.step === 'test capacity' ? 'tests' : r.step));
export const runningSaid = (r) => { const label = stepsFor(r)[stepAt(r)]?.[1] || ''; const said = r.stage || (r.kind === 'daily-check' ? 'Checking live release' : label ? '' : 'Preparing release'); return said === label ? '' : said; };
export const checks = { restart: 'Restart', health: 'Health', speed: 'Speed probe', phone: 'Phone check' };
const complete = state => ['passed', 'failed', 'not-measured'].includes(state);
const phaseProgress = r => {
    const p = ['tests', 'hand-in'].includes(r.step) ? r.testProgress : null;
    if (p && Number.isSafeInteger(p.total) && p.total > 0 && Number.isSafeInteger(p.completed) && p.completed >= 0 && p.completed <= p.total)
        return { completed: p.completed, total: p.total, text: `${p.completed} of ${p.total} files · ${p.failures || 0} ${(p.failures || 0) === 1 ? 'failure' : 'failures'}` };
    const steps = r.step === 'going live' ? r.healthProgress?.steps?.filter(s => checks[s.id]) : null;
    if (steps?.length) {
        const n = steps.filter(s => complete(s.state)).length;
        return { completed: n, total: steps.length, text: `${n} of ${steps.length} checks` };
    }
    return null;
};
const estimateText = r => {
    const p = phaseProgress(r);
    if (!p || p.completed === p.total)
        return '';
    const e = r.estimate;
    if (!e)
        return 'Time left not known yet';
    return Number.isFinite(e.remainingMs) && e.remainingMs > 0 ? `~${Math.max(1, Math.round(e.remainingMs / 60000))} min left` : 'Taking longer than recent runs';
};
export const progressDetail = r => {
    const p = phaseProgress(r);
    if (!p)
        return '';
    const estimate = estimateText(r);
    return `<p class="rl-why" role="status">${esc(p.text)}${estimate ? ` · <span${r.estimate?.basedOn ? ` data-tip="Based on ${r.estimate.basedOn} recent completed releases"` : ''}>${esc(estimate)}</span>` : ''}</p>`;
};
export const track = (r, { labels = false, timers = true } = {}) => {
    const at = stepAt(r), p = phaseProgress(r), steps = stepsFor(r);
    return `<ol class="k-release-track${labels ? ' big' : ''}" aria-label="Step ${at + 1} of ${steps.length}: ${esc(steps[at]?.[1] || '')}">${steps.map(([, label], i) => {
        const current = i === at, measured = current && p;
        return `<li class="${i < at ? 'done' : current ? 'on' : ''}"${measured ? ` data-progress style="--k-release-progress:${p.completed / p.total}"` : ''}><i${current ? ` role="progressbar" aria-label="${label}"${measured ? ` aria-valuemin="0" aria-valuemax="${p.total}" aria-valuenow="${p.completed}" aria-valuetext="${esc(p.text)}"` : ''}` : ''}></i>${labels ? `<span>${label}</span>${timers && current && r.stepAt && r.stepAt !== r.startedAt ? `<time data-ships-since="${r.stepAt}">${clockHTML(globalThis.companyDemoLocation.now - r.stepAt)}</time>` : ''}` : ''}</li>`;
    }).join('')}</ol>`;
};
const plainFail = (f) => { const m = String(f?.message || f?.outcome || ''); return /merge-tree|ticket integration/i.test(m) ? 'Couldn’t merge with the latest code' : /\bgit\b|exit \d+|[a-f0-9]{12,}/i.test(m) ? 'A step failed. See Releases' : m; };
const stripReason = value => {
    const text = String(value || '').replace(/\s+/g, ' ').trim();
    if (/(?:Oli(?:\s*\d+)?|Vera).*\bmust approve\b|\b(?:needs?|requires?|waiting for)\b.*\bdesign (?:approval|review)\b/i.test(text))
        return 'Needs design approval';
    const kept = [];
    for (const word of text.split(' ')) {
        if (/[\\/]|\b[a-f0-9]{12,}\b|\b[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\b|\b\d{4}-\d{2}-\d{2}-[\w-]+/i.test(word) || [...kept, word].join(' ').length > 40)
            break;
        kept.push(word);
    }
    const plain = kept.join(' ').replace(/[\s:;,([]+$/g, '');
    return plain ? plain + (plain.length < text.length ? '…' : '') : 'See Releases';
};
export function widgetHtml(d) {
    if (!d)
        return '<div class="k-release" data-loading role="status" aria-label="Reading releases"><span class="k-release-head">&#8203;<i class="k-skel-t" style="--w:9em"></i></span><span class="k-release-sub"><i class="k-skel-t" style="--w:5em"></i></span></div>';
    const r = activeRequest(d), fail = recentFailure(d);
    const failureReason = fail ? stripReason(plainFail(fail)) : '';
    const state = r ? 'run' : fail ? tone(fail) : d.live ? 'ok' : 'idle';
    const head = r ? `<b>${r.kind === 'daily-check' ? 'Daily report' : r.step === 'hand-in' ? 'Checking hand-in' : 'Shipping'}</b><span class="k-release-who">${esc(who(r))}</span><span class="k-release-what">${esc(what(r))}</span>`
        : fail ? `<b>${esc(outcomeText(fail))}</b><span class="k-release-what">${esc(failureReason)}</span>`
            : d.live ? `<b>Live</b><span class="k-release-what">${esc(ago(d.live.at))}</span>` : '<b>No release yet</b>';
    const tail = r ? `${track(r)}<time data-ships-since="${r.startedAt}">${clockHTML(globalThis.companyDemoLocation.now - r.startedAt)}</time>` : '';
    const sub = r ? '' : `<span class="k-release-sub">${fail ? esc(failureReason) : d.live ? esc(ago(d.live.at)) : '&nbsp;'}</span>`;
    const wait = d.waiting.length ? `<span class="k-release-wait">${d.waiting.length} waiting · ${esc(stripReason(waitText(d.waiting[0])))}</span>` : '';
    return `<a class="k-release" href="${RELEASES}" data-link data-state="${state}" aria-label="Releases: ${esc(r ? `${who(r)} is shipping` : fail ? `${outcomeText(fail)}: ${failureReason}` : 'nothing shipping')}"><i class="k-release-dot" aria-hidden="true"></i><span class="k-release-head">${head}</span>${tail}${sub}${wait}<span class="k-release-go" aria-hidden="true">${ICONS.chevron || '›'}</span></a>`;
}
export function watch(draw, { history = false, query = () => '?view=history&limit=50' } = {}) {
    let data = null, gone = false, paused = false, timer = 0, tick = 0, sequence = 0, viewKey = '', paging = false;
    const rowKey = row => row.requestId || row.releaseId || `${row.commit}:${row.at}:${row.from?.id || ''}`;
    const merge = (head, tail) => [...new Map([...tail, ...head].map(row => [rowKey(row), row])).values()];
    const readPath = () => '/api/company/ships' + (history ? query() : '');
    const paint = () => { if (gone)
        return; draw(data); clearInterval(tick); if (data && activeRequest(data))
        tick = setInterval(() => document.querySelectorAll('[data-ships-since]').forEach((t) => { setClock(t, globalThis.companyDemoLocation.now - Number(t.dataset.shipsSince)); }), 1000); };
    const read = async () => {
        clearTimeout(timer);
        if (gone || paused)
            return;
        const request = ++sequence;
        if (document.visibilityState === 'visible') {
            try {
                const path = readPath(), [next, gates] = await Promise.all([api('GET', path), history ? api('GET', '/api/company/speed?controls=1', undefined, { fresh: true }).catch(() => null) : null]);
                if (request === sequence && !gone && !paused) {
                    const keep = history && viewKey === path && data?.history.length > 50;
                    data = history ? { ...next, ...(keep ? { history: merge(next.history, data.history), more: data.more, nextCursor: data.nextCursor } : {}), gates: gates || (data?.gates ? { ...data.gates, canSave: false } : null) } : next;
                    viewKey = path;
                    paint();
                }
            }
            catch { }
        }
        if (!gone && !paused && request === sequence)
            timer = setTimeout(read, (data?.running || data?.waiting?.length) && !readStreaming() ? 3000 : 15000);
    };
    const visible = () => { if (document.visibilityState === 'visible')
        read(); };
    document.addEventListener('visibilitychange', visible);
    const stopUpdates = liveRefresh(read, '/api/company/ships');
    paint();
    read();
    const stop = () => { gone = true; sequence++; stopUpdates(); clearTimeout(timer); clearInterval(tick); document.removeEventListener('visibilitychange', visible); };
    stop.pause = () => { paused = true; sequence++; clearTimeout(timer); };
    stop.more = async () => {
        if (gone || paused || paging || !data?.nextCursor)
            return;
        const path = readPath();
        if (viewKey !== path)
            return read();
        paging = true;
        clearTimeout(timer);
        const request = ++sequence;
        try {
            const next = await api('GET', path + '&cursor=' + encodeURIComponent(data.nextCursor));
            if (request === sequence && !gone && !paused) {
                data = { ...data, ...next, history: merge(next.history, data.history) };
                paint();
            }
        }
        finally {
            paging = false;
            if (!gone && !paused) {
                clearTimeout(timer);
                timer = setTimeout(read, 15000);
            }
        }
    };
    stop.refresh = () => { paused = false; return read(); };
    return stop;
}
export function chipHtml(d) {
    if (!d)
        return `<span class="k-live-chip k-glass" data-loading aria-label="Reading releases"><i aria-hidden="true"></i><b><span class="k-skel-t" style="--w:2em"></span></b><span><span class="k-skel-t" style="--w:5em"></span></span>${ICONS.chevron}</span>`;
    const r = activeRequest(d), fail = recentFailure(d);
    const state = r ? 'run' : fail ? tone(fail) : d.live ? 'ok' : 'idle';
    const body = r ? `<b>${r.step === 'test capacity' ? 'Waiting for tests' : r.step === 'hand-in' ? 'Hand-in' : r.kind === 'daily-check' ? 'Checking' : 'Shipping'}</b><span>${esc(who(r).split(' ')[0])}</span><time data-ships-since="${r.startedAt}">${clockHTML(globalThis.companyDemoLocation.now - r.startedAt)}</time>`
        : fail ? `<b>${esc(outcomeText(fail))}</b>` : d.live ? `<b>Live</b><span>${esc(ago(d.live.at))}</span>` : '<b>No release yet</b>';
    const wait = d.waiting.length ? `<span>· ${d.waiting.some((w) => w.held === 'game') ? 'held for your game' : `${d.waiting.length} waiting`}</span>` : '';
    return `<a class="k-live-chip k-glass" href="${RELEASES}" data-link data-state="${state}" aria-label="Releases: ${esc(r ? `${who(r)} is shipping` : fail ? fail.message || fail.outcome : d.live ? `live, updated ${ago(d.live.at)}` : 'nothing shipping')}"><i aria-hidden="true"></i>${body}${wait}${ICONS.chevron}</a>`;
}
export function mountShips(el, { chip = false } = {}) { return watch((d) => stableHTML(el, chip ? chipHtml(d) : widgetHtml(d))); }
