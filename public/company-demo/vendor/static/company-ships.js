import { api, companyTap } from './api.js';
import { releaseSummary } from './release-summary.js';
import { ago, avatar, esc, fmtTime, ICONS, toast } from './ui.js';
import { stableHTML } from './stable-html.js';
import { pickMenu } from './pick-menu.js';
import { liveCardHtml, mountPops, ringHtml, railHtml } from './company-release-live.js';
import { liveModel } from './company-release-model.js';
import { waitsHtml } from './company-release-waits.js';
import { statsHtml } from './company-release-stats.js';
import { shipmentModelTag, shipmentModelName, shipmentModelChoices, shipmentModelOrder } from './shipment-model.js';
import { ReleaseIncidentDetails, ReleaseTicketDetails } from './release-incident-details.js';
import { RECENT, activeRequest, clock, clockHTML, who, what, tone, outcomeText, waitText, recentFailure, watch } from './company-release-status.js';
const mins = (ms) => (ms < 90000 ? `${Math.max(1, Math.round(ms / 1000))} s` : `${Math.round(ms / 60000)} min`);
const span = ms => { const s = Math.round(ms / 1000); return s < 60 ? `${Math.max(1, s)}s` : s < 3600 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` : `${Math.round(s / 60)}m`; };
const short = ms => ms < 3600e3 ? `${Math.max(1, Math.round(ms / 60000))}m` : `${Math.round(ms / 3600e3)}h`;
const ticketLink = (t) => `<a href="/apps/company/work/${encodeURIComponent(t.id)}" data-link>${esc(t.title)}</a>`;
const ticketCount = row => row?.ticketPage?.counts.tickets ?? row?.tickets?.length ?? 0;
const ticketAttrs = row => row?.ticketPage && ticketCount(row) > 5 ? ` data-release-tickets="${esc(row.ticketPage.id)}"` : '';
const ticketMore = row => {
    const state = row?.ticketDetailState, total = ticketCount(row), loaded = row?.tickets?.length || 0;
    if (state?.pending)
        return '<p class="k-faint" role="status">Loading changes…</p>';
    if (!row?.ticketPage || !state?.error && loaded >= total)
        return '';
    return `${state?.error ? '<p class="k-faint" role="status">Changes could not load.</p>' : ''}<button type="button" class="k-btn ghost tap" data-release-tickets-more="${esc(row.ticketPage.id)}">${state?.error ? 'Try changes again' : `More changes (${total - loaded})`}</button>`;
};
const iso = (ms) => new Date(ms).toISOString();
const people = row => { const seen = new Map(); for (const t of row?.tickets || [])
    if (t.owner?.id && !seen.has(t.owner.id))
        seen.set(t.owner.id, t.owner); if (!seen.size && row?.from?.id)
    seen.set(row.from.id, row.from); return [...seen.values()]; };
const faces = (row, size = 'sm') => { const p = people(row).slice(0, 3); return p.length ? `<span class="rl-faces">${p.map(x => avatar(x, { size })).join('')}</span>` : ''; };
const changesHtml = (tickets, { label = 'Changes' } = {}) => tickets.length ? `<ul class="rl-changes" aria-label="${esc(label)}">${tickets.map(t => `<li>${t.owner ? avatar(t.owner, { size: 'xs' }) : '<span class="rl-noface" aria-hidden="true"></span>'}${ticketLink(t)}${t.owner?.name ? `<span class="rl-owner">${esc(t.owner.name)}</span>` : ''}</li>`).join('')}</ul>` : '';
const mark = state => ({ ok: ringHtml({ value: 1, tone: 'done', size: 'sm' }), run: ringHtml({ value: null, tone: 'run', size: 'sm' }), skip: ringHtml({ value: 0, tone: 'idle', size: 'sm' }), bad: ICONS.close })[state] || '';
const proof = (items, extra = '') => { const list = items.filter(Boolean); return list.length || extra ? `<ul class="k-proof" aria-label="Checks">${list.map(([state, text, kind]) => `<li${state ? ` data-state="${state}"` : ''}${kind === 'commit' ? ' class="commit"' : ''}>${state ? mark(state) : ''}${kind === 'commit' ? `<code>${esc(text)}</code>` : esc(text)}</li>`).join('')}${extra}</ul>` : ''; };
const laneName = c => c?.lane === 'full' ? 'Full checks' : c?.lane === 'affected' ? 'Affected checks' : c?.lane === 'static' ? 'Static checks' : '';
const checksProof = (c, after, live) => {
    if (!laneName(c))
        return null;
    const count = c.testCount ?? c.tests?.length;
    if (c.status === 'skipped')
        return after?.status === 'passed' && live?.commit && after.commit?.startsWith(live.commit) ? ['ok', after.night === false ? 'Tests passed' : 'Passed last night'] : ['skip', 'Not tested yet'];
    const state = c.status === 'passed' || c.status === 'known-failures' || c.status === 'quarantined-failures' ? 'ok' : ['failed'].includes(c.status) ? 'bad' : c.status === 'running' || c.status === 'comparing' ? 'run' : '';
    return [state, `${laneName(c)}${count ? ` · ${count}` : ''}`];
};
const failedTestsHtml = h => !h.checks?.failures?.length && Array.isArray(h.failedTests) && h.failedTests.length ? `<details class="k-fold"><summary>${h.failedTests.length} failing test${h.failedTests.length === 1 ? '' : 's'}</summary><ul class="rl-why">${h.failedTests.map(test => `<li><code>${esc(test.file || 'Test')}${test.line ? `:${esc(test.line)}` : ''}</code> · ${esc(test.name)}</li>`).join('')}</ul></details>` : '';
const laneHtml = r => {
    const c = r.checks;
    if (!['full', 'static', 'affected'].includes(c?.lane))
        return '';
    const count = c.testCount ?? c.tests?.length;
    const known = c.existingFailures?.length || 0, fresh = c.status === 'failed' && c.scope !== 'live' ? (c.newFailures?.length || 0) : 0;
    const failures = ['known-failures', 'quarantined-failures'].includes(c.status) ? c.existingFailures : c.status === 'passed' ? [] : c.failures;
    const names = failures?.length ? `<details class="k-fold" data-release-fold="failures"><summary>${known ? `${known} existing failure${known === 1 ? '' : 's'}` : c.status === 'comparing' ? 'Comparing failing tests with live' : 'Failing tests'}${fresh ? ` · ${fresh} new` : ''}</summary><ul>${failures.map(f => `<li>${esc(f.file)}: ${esc(f.name)}</li>`).join('')}</ul></details>` : '';
    const flaky = c.flakyFailures?.length ? `<details class="k-fold" data-release-fold="flaky"><summary>${c.flakyFailures.length} flaky test${c.flakyFailures.length === 1 ? '' : 's'} · passed serial replay</summary><ul>${c.flakyFailures.map(f => `<li>${esc(f.file)}: ${esc(f.name)}</li>`).join('')}</ul></details>` : '';
    const quarantined = c.quarantinedFailures?.length ? `<details class="k-fold" data-release-fold="quarantined"><summary>${c.quarantinedFailures.length} quarantined check${c.quarantinedFailures.length === 1 ? '' : 's'} · repair pending</summary><ul>${c.quarantinedFailures.map(f => `<li>${esc(f.file)}: ${esc(f.name)} · <a class="k-btn ghost tap" href="/apps/company/work/${encodeURIComponent(f.ticket)}" data-link>Open repair ticket</a></li>`).join('')}</ul><p class="k-faint">These checks still run. Their named failures do not hold releases while the test and shared fixtures are unchanged.</p></details>` : '';
    return `<p class="k-faint">${laneName(c)}${c.scope === 'live' ? ' · live release' : ''}${count ? ` · ${count} test files` : ''}</p>${names}${flaky}${quarantined}`;
};
const PRIORITY = { urgent: 'Urgent', low: 'Low priority', normal: 'Normal priority' };
const priorityLabel = p => PRIORITY[p || 'normal'];
const liveSaid = (st) => ({ live: '', 'rolled-back': 'after a rollback', rolledback: 'after a rollback' }[st] ?? String(st || '').replace(/[-_]/g, ' '));
const STEP_NAMES = { 'tests': 'Tests', 'test capacity': 'Waiting for tests', 'going live': 'Health check', 'live': 'Live' };
const historySteps = h => {
    const steps = (h.steps || []).filter(s => typeof s.step === 'string' && s.step.trim());
    if (!steps.length)
        return laneHtml(h);
    const failed = h.failedStep ? steps.findLastIndex(s => s.step === h.failedStep) : -1;
    const timed = steps.filter(s => Number.isFinite(s.ms) && s.ms > 0), total = timed.reduce((sum, s) => sum + s.ms, 0);
    const bar = timed.length > 1 && total ? `<div class="rl-stepbar" aria-hidden="true">${timed.map(s => `<span style="--k-step:${(s.ms / total).toFixed(4)}"></span>`).join('')}</div>` : '';
    return `${laneHtml(h)}${bar}<ol class="rl-steps" aria-label="Recorded release steps">${steps.map((s, i) => `<li${i === failed ? ' data-failed' : ''}><span>${esc(STEP_NAMES[s.step] || s.step)}</span>${Number.isFinite(s.ms) && s.ms >= 0 ? `<time datetime="PT${s.ms / 1000}S">${clock(s.ms)}</time>` : ''}${i === failed ? `<span>${h.outcome === 'phone check failed' ? 'Check failed' : 'Failed'}</span>` : ''}</li>`).join('')}</ol>`;
};
const releaseView = { model: '', sort: 'recent', models: [], shown: null, queued: null, folds: new Map(), stretches: new Map(), liveChanges: new Map(), issues: false };
export function releaseStretches(history) {
    const groups = [];
    for (const row of history) {
        const previous = groups.at(-1);
        if (row.outcome === 'failed' && row.kind !== 'daily-check') {
            if (previous?.attempts)
                previous.attempts.push(row);
            else
                groups.push({ attempts: [row] });
        }
        else
            groups.push({ row });
    }
    return groups;
}
const ISSUE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 4.2 2.6 17.6A2 2 0 0 0 4.3 20.6h15.4a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 9.5v4.2M12 17h.01" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
const clockOf = ms => fmtTime(iso(ms)).replace(/^.*?(\d{1,2}:\d{2}\s?[AP]M)$/i, '$1');
const helpWords = (tests, after, plan) => {
    if (tests)
        return ['Tests before release are on', 'A failing test stops a release from going live.'];
    const scheduled = plan?.on === false ? 'the full tests run when you press Run' : 'the full tests run on your schedule', unfinished = after?.status === 'could-not-run' ? ' The last run didn’t finish.' : '';
    return ['Tests before release are off', `Releases don’t wait for tests. The health check and rollback still run, and ${scheduled}.${unfinished}`];
};
const count = n => Number(n || 0).toLocaleString('en-US');
const TEST_TIMES = ['23:00', '01:00', '03:00', '05:00'];
const nightClock = at => { const [h, m] = String(at).split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const dayName = ms => new Date(ms).toLocaleDateString('en-US', { weekday: 'short' });
const when = ms => new Date(ms).toDateString() === new Date().toDateString() ? clockOf(ms) : `${dayName(ms)} ${clockOf(ms)}`;
const testsCardHtml = (a, gates) => {
    const plan = gates?.testSchedule, can = gates?.canSave === true, running = a?.status === 'running', asked = !!a?.askedAt, game = a?.waiting === 'game';
    const of = a?.total ? `, ${count(a.completed)} of ${count(a.total)}` : '';
    const tickets = a?.tickets || [], see = tickets.length ? ` <a href="/apps/company/work${tickets.length === 1 ? `/${encodeURIComponent(tickets[0].id)}` : ''}" data-link>See ${tickets.length === 1 ? 'the ticket' : `${tickets.length} tickets`}</a>` : '';
    const finished = a?.finishedAt ? when(a.finishedAt) : '';
    let state = 'idle', say = a?.lastFinishedAt ? 'Waiting for tonight' : 'Not run yet', note = a?.lastFinishedAt ? `Last finished ${when(a.lastFinishedAt)}` : '', go = ['run', 'Run tests now'];
    if (running) {
        state = a.waiting === 'agents' ? 'wait' : 'run';
        say = a.stopAsked ? 'Stopping after this batch' : `${a.waiting === 'agents' ? 'Giving way' : 'Running'}${of}`;
        note = a.startedAt ? `Started ${clockOf(a.startedAt)}` : '';
        go = ['stop', 'Stop'];
    }
    else if (asked) {
        state = game ? 'wait' : 'run';
        say = game ? 'Waiting for your game' : 'Running';
        note = '';
        go = ['stop', game ? 'Cancel' : 'Stop'];
    }
    else if (a?.status === 'passed') {
        state = 'pass';
        say = `All ${count(a.total)} passed`;
        note = finished;
    }
    else if (a?.status === 'failed') {
        state = 'fail';
        say = `${a.failures} failed${a.reason ? ', stopped early' : ''}.`;
        note = finished;
    }
    else if (a?.status === 'could-not-run') {
        state = 'cant';
        say = a.completed && a.total ? `Stopped at ${count(a.completed)} of ${count(a.total)}` : 'Last run didn’t finish';
        note = a.lastPassedAt ? `Last passed ${dayName(a.lastPassedAt)}` : finished;
    }
    else if (game) {
        state = 'wait';
        say = 'Waiting for your game';
    }
    else if (a?.waiting === 'idle') {
        say = 'Waiting for the PC to be free';
    }
    const value = (running || asked) && a?.total ? `<progress class="rl-run-bar" max="${Number(a.total)}" value="${Number(a.completed || 0)}" aria-label="Tests finished"></progress>` : '';
    const next = plan ? (plan.on ? `Next tonight at ${nightClock(plan.at)}` : 'No schedule') : 'Schedule';
    return `<div class="rl-run" data-state="${state}"${plan?.on === false ? ' data-schedule="off"' : ''}><div class="rl-run-top"><i aria-hidden="true"></i><b>Tests</b><span class="rl-run-say" role="status">${esc(say)}${a?.status === 'failed' && !running && !asked ? see : ''}</span>${note ? `<small>${esc(note)}</small>` : ''}</div>${value}<div class="rl-run-keys"><button type="button" class="rl-when" data-release-schedule aria-haspopup="menu" aria-expanded="false"${can && plan ? '' : ' disabled'}>${esc(next)}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button><button type="button" class="rl-run-go" data-release-run="${go[0]}"${can && !a?.stopAsked ? '' : ' disabled'}>${go[1]}</button></div></div>`;
};
const FLOOD_AT = 3;
const floodCount = d => (d?.waiting || []).filter(w => w.requestId && w.kind !== 'daily-check' && !w.testFirst?.enabled).length;
const flooding = (done, total) => `<button type="button" class="rl-run-go" disabled><span role="status">Flooding, ${count(done)} of ${count(total)}</span></button>`;
const floodHtml = d => {
    const run = d?.running?.flood;
    if (run)
        return flooding(run.done || 0, run.total);
    const n = floodCount(d);
    if (d?.floodAsked)
        return flooding(0, n);
    if (n < FLOOD_AT)
        return '';
    return `<button type="button" class="rl-run-go" data-release-flood data-tip="Everything in line goes out as one release, without tests. Open or Batch stays as it is."${d?.gates?.canSave === true ? '' : ' disabled'}>Flood ${count(n)}</button>`;
};
const leftHtml = d => { const rows = (d?.running?.flood || d?.history?.[0]?.flood)?.left || []; return rows.length ? `<ul class="rl-leftout" aria-label="Left out">${rows.map(row => `<li>${row.owner ? avatar(row.owner, { size: 'xs' }) : ''}<span class="rl-leftout-text"><b>${esc(row.title)}</b><small>${esc(row.owner?.name || '')}${row.owner?.name ? ' · ' : ''}${esc(row.why)}</small></span><span class="k-state-tag" data-tone="wait"><i aria-hidden="true"></i><span>Left out</span></span></li>`).join('')}</ul>` : ''; };
const gatesHtml = (settings, { saving = false, feedback = '' } = {}, issues = { open: 0, total: 0 }, after = null) => {
    const known = typeof settings?.releaseBatching === 'boolean', disabled = !known || settings.canSave !== true;
    const on_ = known ? (settings.releaseMode === 'flood' ? 'open' : settings.releaseMode) || (settings.releaseBatching ? 'batch' : 'open') : '';
    const mode = known ? ({ open: 'Gates open', batch: 'Batching while you use KaushOS' })[on_] : 'Checking release gates';
    const tests = typeof settings?.releaseTests === 'boolean' ? settings.releaseTests : null, testsOff = settings?.canSave !== true || tests === null, on = tests === null ? '' : tests ? 'on' : 'off';
    const testsKey = `<button type="button" class="rl-tests" data-release-tests aria-label="Tests before release: ${tests === null ? 'checking' : tests ? 'on' : 'off'}" aria-pressed="${tests === true}" data-on="${on}"${testsOff ? ' disabled' : ''}>${saving === 'tests' ? '<i class="rl-turning" aria-hidden="true"></i>' : '<i class="rl-tests-dot" aria-hidden="true"></i>'}<span>Tests</span><b>${tests === null ? '–' : tests ? 'On' : 'Off'}</b></button>`;
    const helpKey = known && tests !== null ? `<button type="button" class="rl-help-key" data-release-help aria-expanded="${releaseView.help === true}" aria-label="What this means">?</button>` : '';
    const words = known && tests !== null ? helpWords(tests, after, settings?.testSchedule) : null;
    const help = words ? `<div class="k-popout rl-help" role="dialog" aria-label="${esc(words[0])}" data-release-help-panel${releaseView.help ? '' : ' hidden'}><div class="k-popout-head"><b>${esc(words[0])}</b></div><p class="k-popout-say">${esc(words[1])}</p></div>` : '';
    const key = issues.total ? `<button type="button" class="k-icon-btn rl-issues-key" data-release-issues aria-haspopup="dialog" aria-expanded="${releaseView.issues}" aria-label="Release issues: ${issues.open ? `${issues.open} open` : 'none open'}, ${issues.total} in the last days">${ISSUE_ICON}${issues.open ? `<span class="k-count">${issues.open}</span>` : ''}</button>` : '';
    return `<section class="rl-gates" aria-label="Release gates"><h2 class="k-sr-only">Release gates</h2><p class="k-sr-only" data-release-mode role="status">${mode}</p>${key}<span class="k-seg well rl-seg" role="group" aria-label="Release gates mode" aria-busy="${!!saving}">${[['open', 'Open', 'Each release goes out as soon as it’s ready.'], ['batch', 'Batch', 'Holds releases while you use KaushOS, then sends them together.']].map(([value, label, tip]) => `<button type="button" data-release-gates="${value}" data-tip="${tip}" aria-pressed="${value === on_}"${disabled ? ' disabled' : ''}>${saving === value ? '<i class="rl-turning" aria-hidden="true"></i>' : ''}${label}</button>`).join('')}</span><span class="rl-tests-box">${testsKey}${helpKey}</span>${help}</section><p class="k-faint rl-gates-feedback" role="status" aria-live="polite">${saving ? 'Saving…' : esc(feedback)}</p>`;
};
const outcomeMark = h => ({ ok: 'ok', idle: 'stop', live: 'live', bad: 'bad' })[tone(h)];
const failureCause = row => {
    const failure = row.checks?.newFailures?.[0] || row.failedTests?.[0] || row.checks?.failures?.[0];
    return failure?.file ? `Tests · ${failure.file.replace(/^test\//, '').replace(/\.test\.[cm]?js$/, '')}` : row.failedStep ? `Stopped at ${STEP_NAMES[row.failedStep]?.toLowerCase() || row.failedStep}` : String(row.message || 'Cause not recorded').split(/\r?\n/)[0];
};
const historyRow = (h, { shared = false } = {}) => {
    const tickets = h.tickets || [], total = ticketCount(h), key = `history-${h.releaseId || h.commit}-${h.at}`, mark = shared ? 'stop' : outcomeMark(h);
    const title = tickets[0]?.title || outcomeText(h);
    const sub = mark === 'ok' ? (total > 1 ? `+${total - 1}` : '') : mark === 'stop' ? (shared ? 'Stopped by the shared issue' : outcomeText(h)) : mark === 'live' ? outcomeText(h) : failureCause(h);
    const owner = h.from?.name ? `${avatar(h.from, { size: 'xs' })}<span>${esc(h.from.name)}</span>` : `<span>${esc(who(h))}</span>`;
    const length = ['ok', 'live'].includes(mark) && h.ms ? span(h.ms) : '–';
    const evidence = `${changesHtml(tickets)}${ticketMore(h)}${historySteps(h)}${failedTestsHtml(h)}${h.message && tone(h) !== 'ok' ? `<p class="rl-why">${esc(h.message)}</p>` : ''}${proof([[mark === 'ok' ? 'ok' : mark === 'stop' ? 'skip' : 'bad', mark === 'ok' ? 'Live' : mark === 'live' ? 'Live, a check failed' : mark === 'stop' ? outcomeText(h) : 'Didn’t ship'], h.speed?.status === 'not-measured' ? ['skip', 'Speed not measured'] : null, h.commit ? ['', h.commit, 'commit'] : null], h.model ? `<li class="rl-model">${shipmentModelTag(h)}</li>` : '')}`;
    return `<li class="rl-row" data-key="release-${esc(h.releaseId || h.commit)}-${h.at}" data-tone="${shared ? 'idle' : tone(h)}" data-mark="${mark}"><details class="k-fold rl-entry" data-release-fold="${esc(key)}"${ticketAttrs(h)}><summary><i class="rl-dot" aria-hidden="true"></i><span class="rl-t"><b>${esc(title)}</b>${sub ? `<em>${esc(sub)}</em>` : ''}</span><span class="rl-by">${owner}</span><span class="rl-len">${length}</span><time datetime="${iso(h.at)}">${esc(fmtTime(iso(h.at)).replace(/^.*?(\d{1,2}:\d{2}\s?[AP]M)$/i, '$1'))}</time><span class="k-sr-only">Release details${total > 1 ? ` · ${total - 1} more ${total === 2 ? 'change' : 'changes'}` : ''}</span></summary><div class="rl-detail-body">${evidence}</div></details></li>`;
};
const stretchKey = attempts => { const oldest = attempts.at(-1); return `stretch-${oldest.releaseId || oldest.requestId || oldest.commit}-${oldest.at}`; };
const stretchHtml = ({ row, attempts }) => {
    if (row)
        return historyRow(row);
    const key = stretchKey(attempts), causes = [...new Set(attempts.map(failureCause))], owners = [...new Set(attempts.map(who))];
    const visible = attempts.slice(0, releaseView.stretches.get(key) || 20);
    return `<li class="rl-row rl-stretch" data-key="${esc(key)}" data-mark="bad"><details class="k-fold rl-entry" data-release-fold="${esc(key)}"><summary><i class="rl-dot" aria-hidden="true"></i><span class="rl-t"><b>${attempts.length} ${attempts.length === 1 ? 'try' : 'tries'} didn’t ship</b><em>${esc(causes[0])}${causes.length > 1 ? ` · +${causes.length - 1} ${causes.length === 2 ? 'cause' : 'causes'}` : ''}</em></span><span class="rl-by"><span>${esc(owners.slice(0, 2).join(', '))}${owners.length > 2 ? ` · +${owners.length - 2}` : ''}</span></span><span class="rl-len">–</span><time datetime="${iso(attempts[0].at)}">${esc(fmtTime(iso(attempts[0].at)).replace(/^.*?(\d{1,2}:\d{2}\s?[AP]M)$/i, '$1'))}</time></summary><div class="rl-detail-body"><p class="k-faint">${esc(fmtTime(iso(attempts.at(-1).at)))}–${esc(fmtTime(iso(attempts[0].at)))} · Original results and changes</p><ol class="rl-list">${visible.map(h => historyRow(h)).join('')}</ol>${visible.length < attempts.length ? `<button type="button" class="k-btn ghost" data-release-stretch-more="${esc(key)}">Earlier tries (${attempts.length - visible.length})</button>` : ''}</div></details></li>`;
};
const dayLabel = at => { const d = new Date(at), today = new Date(); const start = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); const diff = Math.round((start(today) - start(d)) / 864e5); return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }); };
const ledgerHtml = groups => { let html = '', day = ''; for (const group of groups) {
    const at = group.row?.at ?? group.attempts[0].at, label = dayLabel(at);
    if (label !== day) {
        day = label;
        html += `<li class="rl-day" data-key="day-${esc(label)}">${esc(label)}</li>`;
    }
    html += stretchHtml(group);
} return html; };
const incidentMore = (incident, kind) => {
    const state = incident.detailState?.[kind];
    if (!state)
        return '';
    if (state.pending)
        return `<p class="k-faint" role="status">Loading ${kind}…</p>`;
    if (state.error)
        return `<p class="k-faint" role="status">${kind === 'changes' ? 'Changes' : 'Attempts'} could not load.</p><button type="button" class="k-btn ghost tap" data-release-incident-more="${esc(incident.id)}" data-release-incident-kind="${kind}">Try ${kind} again</button>`;
    return state.next ? `<button type="button" class="k-btn ghost tap" data-release-incident-more="${esc(incident.id)}" data-release-incident-kind="${kind}">More ${kind} (${Math.max(0, state.total - state.rows.length)})</button>` : '';
};
const incidentHtml = incident => {
    if (incident.paged && incident.modelFilter !== releaseView.model)
        return '';
    const attempts = incident.attempts.filter(row => !releaseView.model || row.model === releaseView.model);
    const attemptCount = incident.counts?.attempts ?? attempts.length;
    if (!attemptCount)
        return '';
    const changes = incident.changes.filter(change => !releaseView.model || change.models?.includes(releaseView.model));
    const changeCount = incident.counts?.changes ?? changes.length;
    const queued = incident.counts?.queued ?? changes.filter(change => change.state === 'queued').length;
    const owner = incident.repair?.owner;
    const state = incident.resolvedAt ? `Fixed in ${short(incident.resolvedAt - incident.since)}` : owner ? 'Repair in progress' : 'Repair needed';
    const statuses = { queued: 'In line · retries automatically', checking: 'In checks', shipped: 'Shipped', returned: 'Returned to its owner' };
    return `<li class="rl-issue" data-key="incident-${esc(incident.id)}" data-state="${incident.resolvedAt ? 'ok' : 'open'}"><header><b>${esc(incident.title)}</b><span class="rl-issue-state">${incident.resolvedAt ? ICONS.check : ''}${state}</span></header><p class="rl-why">${esc(incident.detail)}</p>${incident.repair ? `<p class="rl-repair">${owner ? `${avatar(owner, { size: 'xs' })}<b>${esc(owner.name)}</b>` : ''}${ticketLink(incident.repair)}<span>${esc(fmtTime(iso(incident.since)))}</span></p>` : '<p class="k-faint">Repair owner is being identified.</p>'}${queued ? `<p class="rl-why">${queued} ${queued === 1 ? 'change is' : 'changes are'} in line and will retry automatically.</p>` : ''}<details class="k-fold" data-release-fold="incident-${esc(incident.id)}" data-incident-id="${esc(incident.id)}" data-incident-kind="changes"><summary>${changeCount} ${changeCount === 1 ? 'change' : 'changes'} · ${attemptCount} ${attemptCount === 1 ? 'attempt' : 'attempts'}</summary><div class="rl-detail-body">${changes.map(change => `<p class="rl-change">${change.id ? ticketLink(change) : esc(change.title)}<span class="k-faint">${esc(statuses[change.state])}</span></p>`).join('')}${incidentMore(incident, 'changes')}<details class="k-fold" data-release-fold="attempts-${esc(incident.id)}" data-incident-id="${esc(incident.id)}" data-incident-kind="attempts"><summary>Original attempts</summary><ol class="rl-list">${attempts.map(row => historyRow(row, { shared: true })).join('')}</ol>${incidentMore(incident, 'attempts')}</details></div></details></li>`;
};
const dailyReport = d => {
    const report = d?.report;
    return `<section class="rl-sec rl-report" aria-label="Daily release report"><details class="k-fold" data-release-fold="daily-report"><summary>Daily report · ${d?.status === 'running' ? 'Running' : !report ? 'Not run yet' : d.status === 'passed' ? 'Passed' : 'Findings'}</summary>${report ? `<p class="k-faint">${esc(fmtTime(report.completedAt || report.startedAt))} · <code>${esc(report.commit?.slice(0, 9) || '')}</code></p><ol class="rl-steps">${Object.entries(report.sections || {}).map(([name, section]) => `<li><span>${esc(({ tests: 'Full suite', screens: 'Screens', phone: 'Phone', jank: 'Jank' })[name] || name)}</span><span>${esc(section.status || 'Waiting')}</span></li>${section.reason ? `<li class="k-faint">${esc(section.reason)}</li>` : ''}`).join('')}</ol>${failedTestsHtml({ failedTests: report.sections?.tests?.failures })}${report.reason ? `<p class="k-faint">${esc(report.reason)}</p>` : ''}` : '<p class="k-faint">Screens, phone, jank and the full suite are reported together each day.</p>'}</details></section>`;
};
const GRIP = '<svg viewBox="0 0 12 16" aria-hidden="true"><circle cx="3" cy="3" r="1.4"/><circle cx="9" cy="3" r="1.4"/><circle cx="3" cy="8" r="1.4"/><circle cx="9" cy="8" r="1.4"/><circle cx="3" cy="13" r="1.4"/><circle cx="9" cy="13" r="1.4"/></svg>';
export function firstChoiceHtml(w, gates, choice = {}) {
    const enabled = w.testFirst?.enabled === true, eligible = w.canTestFirst === true;
    if (!enabled && w.directDelivery?.enabled !== true && gates?.releaseTests === true)
        return '';
    if (!eligible)
        return `<span class="rl-first-say">${enabled ? 'Tests first · choice locked' : 'Already started · too late to change'}</span>`;
    const disabled = gates?.canSave !== true || choice.saving;
    return `<span class="rl-first-line"><button type="button" class="rl-first" data-release-first="${esc(w.requestId)}" aria-pressed="${enabled}"${disabled ? ' disabled' : ''}${choice.saving ? ' aria-busy="true"' : ''}><i class="rl-first-box" aria-hidden="true"></i>Test this one first</button>${w.testFirstHint ? `<span class="rl-hint">${esc(w.testFirstHint)}</span>` : ''}<span class="rl-first-say" role="status">${choice.saving ? 'Saving…' : choice.error ? `Couldn’t save. <button type="button" data-release-first="${esc(w.requestId)}">Try again</button>` : enabled ? 'About 10 to 25 min longer · runs alone' : gates?.canSave !== true ? 'Only Kaush can change this' : ''}</span></span>`;
}
export function scorecardHtml(score) {
    if (!score)
        return '';
    return `<p class="rl-score" aria-label="Tests after release scorecard">${score.collecting ? 'Collecting a week of test results' : 'Tests after this week'}: ${score.stops} findings, ${score.real} real bugs, ${score.noise} noise${score.unreviewed ? `, ${score.unreviewed} unreviewed` : ''} · ${score.runs} completed runs</p>`;
}
const lineHtml = (d, queued, gates = '', issues = '', firstChoices = new Map()) => {
    const rows = queued.map((w, i) => {
        const key = w.requestId || w.from?.id || w.commit, first = w.tickets?.[0], count = ticketCount(w);
        const grip = w.requestId && d.waiting.length > 1 ? `<button type="button" class="k-reorder-grip" data-release-grip="${esc(w.requestId)}" aria-label="Move ${esc(first?.title || who(w))}, place ${i + 1} of ${d.waiting.length}. Drag, or use the arrow keys.">${GRIP}</button>` : '<span class="k-reorder-grip" aria-hidden="true"></span>';
        const menu = w.requestId ? `<button type="button" class="k-icon-btn sm muted" data-release-priority="${esc(w.requestId)}" aria-label="${priorityLabel(w.priority)} · change release priority for ${esc(who(w))}" aria-haspopup="menu">${w.priority === 'urgent' ? '<i class="rl-urgent" aria-hidden="true"></i>' : ICONS.flag || ''}</button>` : '';
        return `<li data-key="queue-${esc(key)}" data-request="${esc(w.requestId || '')}"${i === 0 ? ' data-head' : ''}${w.held && w.held !== 'lock' ? ' data-said' : ''}>${grip}<span class="k-reorder-pos">${i + 1}</span><span class="k-reorder-body"><b>${first ? ticketLink(first) : esc(what(w) || who(w))}${count > 1 ? `<span class="rl-more">+${count - 1}</span>` : ''}</b><span>${w.from?.id ? avatar(w.from, { size: 'xs' }) : ''}${esc(who(w))} · ${esc(ago(iso(w.at)).replace(/ ago$/, ''))}</span><span class="rl-wait">${esc(waitText(w))}</span>${w.requestId ? firstChoiceHtml(w, d.gates, firstChoices.get(w.requestId)) : ''}</span>${menu}</li>`;
    }).join('');
    return `<section class="rl-sec rl-line" aria-label="In line"><div class="rl-line-head" data-side="left">${gates}<h2 class="rl-head">In line<span>${d.waiting.length || ''}</span></h2>${floodHtml(d)}</div>${issues}${d.waiting.length ? `<ol class="k-reorder" data-release-line aria-label="Release line, drag to reorder">${rows}</ol>${queued.length < d.waiting.length ? `<button class="k-btn ghost" type="button" data-release-queue-more>More waiting releases (${d.waiting.length - queued.length})</button>` : ''}` : '<p class="rl-empty">Nothing in line. <a href="/apps/company/picture" data-link>See everything running</a></p>'}</section>`;
};
const goingLiveNote = rows => {
    const ms = rows.filter(h => h.outcome === 'shipped').map(h => (h.steps || []).findLast(s => s.step === 'going live')?.ms).filter(Number.isFinite);
    if (ms.length < 6)
        return '';
    const usual = [...ms.slice(2, 14)].sort((a, b) => a - b)[Math.floor(Math.min(ms.length - 2, 12) / 2)], worst = Math.min(ms[0], ms[1]);
    return worst > usual * 5 && worst > 5 * 60e3 ? `took over ${Math.floor(worst / 60e3)} min on the last two releases. It usually takes about ${Math.max(1, Math.round(usual / 60e3))}.` : '';
};
let pcNow = null, waitsNow = null;
const PC_NONE = { cpu: null, mem: null, disk: null, top: [], spark: [] };
const roomModel = d => { const m = liveModel({ ...d, waits: waitsNow }, { pc: pcNow, esc, people, tickets: row => row.tickets || [], modelName: row => row.model ? shipmentModelName(row.model) : '' }); return { ...m, liveTickets: d.liveReceipt?.tickets || [], href: m.changes[0]?.id ? `/apps/company/work/${encodeURIComponent(m.changes[0].id)}` : '#' }; };
export function roomHtml(d, options = {}) {
    const issueRows = d ? (d.incidents || []).map(incidentHtml).filter(Boolean) : [];
    const open = (d?.incidents || []).filter(incident => !incident.resolvedAt).length;
    const gates = gatesHtml(d?.gates, options, { open, total: issueRows.length }, d?.afterTests);
    if (!d)
        return `<div class="rl-grid" data-loading role="status" aria-label="Reading releases"><section class="rl-now k-card k-glass-clear" aria-hidden="true" inert><header class="rl-now-head"><div class="rl-now-who"><b><i class="k-skel-t" style="--w:9em"></i></b><small><i class="k-skel-t" style="--w:13em"></i></small></div></header>${railHtml(['In line', 'Build', 'Tests', 'Verify', 'Restart', 'Health', 'Live'].map((name, i) => ({ id: `wait${i}`, name, time: '', state: 'todo', say: name })))}</section><section class="rl-sec" aria-hidden="true"><ol class="rl-list">${Array.from({ length: 8 }, () => '<li class="rl-row"><i class="k-skel-t" style="--w:60%"></i></li>').join('')}</ol></section><aside class="rl-side" aria-hidden="true">${gates}</aside></div>`;
    const r = activeRequest(d);
    const queued = d.waiting.slice(0, releaseView.queued ?? d.waiting.length);
    const history = d.history.filter(h => !releaseView.model || h.model === releaseView.model).sort((a, b) => (releaseView.sort === 'model' ? shipmentModelOrder(a, b) : 0) || b.at - a.at);
    const separate = history.filter(row => !row.incidentId);
    const stretches = releaseStretches(separate), visible = stretches.slice(0, releaseView.shown ?? 20);
    const issues = releaseView.issues && issueRows.length ? `<div class="rl-issues" role="dialog" aria-label="Release issues" data-release-issues-panel><h2>Release issues</h2><p class="k-faint">${open ? `${open} open` : 'None open'} · ${issueRows.length} recent</p><ol class="rl-list">${issueRows.join('')}</ol></div>` : '';
    const filters = `<div class="rl-filters" role="group" aria-label="Filter releases"><button type="button" class="k-btn ghost sm" data-release-model aria-label="Filter release model" aria-haspopup="menu" aria-expanded="false">${releaseView.model ? esc(shipmentModelName(releaseView.model)) : 'All models'}${ICONS.chevronDown}</button><button type="button" class="k-btn ghost sm" data-release-sort aria-label="Sort releases" aria-haspopup="menu" aria-expanded="false">${releaseView.sort === 'model' ? 'By model' : 'Newest first'}${ICONS.chevronDown}</button></div>`;
    const fail = recentFailure(d);
    const model = roomModel(d);
    const now = `<div data-live-card>${liveCardHtml(model, options.popped || '')}${leftHtml(d)}</div>`;
    const past = `<section class="rl-sec rl-history" aria-label="Release history"><div class="rl-history-head"><h2 class="rl-head">History<span>${d.total ?? separate.length}</span></h2>${filters}</div>${visible.length ? `<ol class="rl-list rl-ledger">${ledgerHtml(visible)}</ol>` : `<p class="k-muted">${releaseView.model ? 'No releases match this model.' : 'The next release shows here.'}</p>`}${visible.length < stretches.length || d.more ? '<button class="k-btn ghost" type="button" data-release-more>Earlier releases</button>' : ''}</section>`;
    const went = d.liveReceipt || (d.live && d.history.find(h => ['shipped', 'phone check failed'].includes(h.outcome) && h.commit && (h.commit === d.live.commit || h.commit.length >= 9 && d.live.commit.length >= 9 && (h.commit.startsWith(d.live.commit) || d.live.commit.startsWith(h.commit)))));
    const liveTickets = went?.tickets || [];
    const liveAt = went?.liveAt ? iso(went.liveAt) : d.live?.at;
    const shownLive = liveTickets.slice(0, 2);
    const liveMore = (went?.ticketPage ? ticketCount(went) : liveTickets.length) - shownLive.length;
    const live = `<section class="rl-live k-card k-glass" data-state="${d.live?.pending ? 'run' : d.live ? 'ok' : 'idle'}"><header class="rl-live-head"><h2 class="k-eyebrow">${d.live?.pending ? 'Selected version' : 'Live now'}</h2>${went ? faces(went) : ''}</header>${d.live ? `<p class="rl-commit"><i class="rl-dot" aria-hidden="true"></i><code>${esc(d.live.commit)}</code></p><p class="k-faint">Since ${esc(fmtTime(liveAt))}${d.live.pending ? ' · health unconfirmed' : went?.outcome === 'phone check failed' ? ' · a check failed' : ' · healthy'}${liveSaid(d.live.state) && liveSaid(d.live.state) !== 'healthy' ? ` · ${esc(liveSaid(d.live.state))}` : ''}</p>${proof([d.live.pending ? ['run', 'Health unconfirmed'] : null, went?.ms ? ['ok', `Released in ${span(went.ms)}`] : null, checksProof(went?.checks, d.afterTests, d.live)])}${shownLive.length ? changesHtml(shownLive, { label: 'What went live' }) : ''}${liveMore > 0 ? `<button type="button" class="rl-key rl-live-more" data-pop="live-changes" aria-haspopup="dialog">${liveMore} more</button>` : ''}` : '<p class="k-muted">Nothing has gone live yet.</p>'}</section>`;
    const summary = d.summary || releaseSummary(history);
    const releaseMs = summary.releaseMs === undefined ? releaseSummary(history).releaseMs : summary.releaseMs;
    const sum = (d.modelFilter === undefined || d.modelFilter === releaseView.model) && (d.summary || history.some(h => h.kind !== 'daily-check')) ? statsHtml({ ...summary, releaseMs }, { sinceMs: summary.lastLiveAt ? Date.now() - summary.lastLiveAt : 0, scope: releaseView.model ? 'matching model' : '', note: goingLiveNote(history) }) : '';
    const views = globalThis.document?.body?.classList.contains('ph') ? `<nav class="k-seg well rl-views" role="group" aria-label="Show">${[['history', 'History'], ['line', 'In line'], ['tests', 'Tests'], ['week', '7 days']].map(([v, l]) => `<button type="button" data-rl-view="${v}" aria-pressed="${(releaseView.phone || 'history') === v}">${l}</button>`).join('')}</nav>` : '';
    return `<div class="rl-grid"${views ? ` data-phone-view="${releaseView.phone || 'history'}"` : ''}>${now}${live}${views}${past}<aside class="rl-side">${testsCardHtml(d.afterTests, d.gates)}<div data-waits>${waitsHtml(waitsNow)}</div>${lineHtml(d, queued, gates, issues, options.firstChoices)}${sum}${scorecardHtml(d.testScorecard)}${dailyReport(d.dailyChecks)}</aside></div>`;
}
export function mountReleases(root) {
    const pageSize = document.body.classList.contains('ph') ? 5 : 20;
    releaseView.shown ??= pageSize;
    releaseView.queued ??= pageSize;
    releaseView.issues = false;
    root.innerHTML = `<div class="rl" data-room><h1 class="k-sr-only">Releases</h1><div data-body>${roomHtml(null)}</div></div>`;
    const body = root.querySelector('[data-body]'), room = root.querySelector('[data-room]');
    let latest = null;
    const pops = mountPops(room, () => roomModel(latest || { history: [], waiting: [] }));
    const drawCard = () => { const card = body.querySelector?.('[data-live-card]'); if (card && latest)
        stableHTML(card, `${liveCardHtml(roomModel(latest), pops.kind)}${leftHtml(latest)}`); };
    const readWaits = async () => { try {
        waitsNow = (await api('GET', '/api/company/ships/waits', undefined, { fresh: true }))?.waits || { known: false, rows: [] };
    }
    catch {
        waitsNow = { known: false, rows: [] };
    } if (gone)
        return; const box = body.querySelector?.('[data-waits]'); if (box)
        stableHTML(box, waitsHtml(waitsNow)); drawCard(); };
    const PC_OLD = 15e3, PC_LOST = 6e3;
    let pcBusy = false, pcHeard = Date.now();
    const readPc = async () => { if (pcBusy || gone)
        return; pcBusy = true; try {
        const pc = (await api('GET', '/api/company/ships/pc', undefined, { fresh: true }))?.pc;
        if (gone)
            return;
        pcHeard = Date.now();
        pcNow = pc ? { ...pc, stale: pc.ageMs > PC_OLD } : { ...(pcNow || PC_NONE), stale: true };
    }
    catch { }
    finally {
        pcBusy = false;
    } };
    let waitTick = 0;
    const pcTimer = setInterval(() => { if (gone || document.visibilityState !== 'visible')
        return; const beat = waitTick++ % 5 === 0; if (beat)
        readWaits(); readPc().finally(() => { if (gone || document.visibilityState !== 'visible')
        return; if (Date.now() - pcHeard > PC_LOST)
        pcNow = { ...(pcNow || PC_NONE), stale: true }; drawCard(); pops.update(stableHTML); }); }, 1000);
    readWaits();
    let jumped = false;
    const jumpTo = () => { const hash = (globalThis.companyDemoLocation?.hash || '').slice(1); if (jumped || !hash)
        return; const row = [...body.querySelectorAll('.rl-row')].find(x => (x.dataset.key || '').includes(hash.slice(0, 9))); if (!row)
        return; jumped = true; const fold = row.querySelector('details'); if (fold)
        fold.open = true; row.scrollIntoView({ block: 'center' }); };
    let current = null, gone = false, saving = false, feedback = '', dragging = false;
    const firstChoices = new Map();
    const incidentDetails = new ReleaseIncidentDetails({ read: path => api('GET', path, undefined, { fresh: true }), onChange: () => draw(current) });
    const ticketDetails = new ReleaseTicketDetails({ read: path => api('GET', path, undefined, { fresh: true }), onChange: () => draw(current) });
    const loadIncident = fold => { if (fold?.open)
        incidentDetails.load(fold.dataset.incidentId, fold.dataset.incidentKind); };
    const loadTickets = fold => { if (fold?.open)
        ticketDetails.load(fold.dataset.releaseTickets, 'tickets'); };
    const draw = d => {
        current = d;
        if (dragging)
            return;
        if (d?.models)
            releaseView.models = d.models;
        incidentDetails.sync(d?.incidents || [], releaseView.model);
        const issues = (d?.incidents || []).map(incident => incidentDetails.view(incident));
        const rows = [d?.running, ...d?.waiting || [], ...d?.history || [], d?.lastFailure, d?.liveReceipt, ...issues.flatMap(issue => issue.attempts)];
        ticketDetails.sync(rows.filter(row => row?.ticketPage).map(row => ({ ...row.ticketPage, tickets: row.tickets })), '');
        const withTickets = row => { if (!row?.ticketPage)
            return row; const view = ticketDetails.view({ ...row.ticketPage, tickets: row.tickets }); return { ...row, tickets: view.tickets, ticketDetailState: view.detailState?.tickets }; };
        const kept = releaseView.folds;
        for (const fold of body.querySelectorAll?.(':is(.rl-sec,.rl-live,.rl-issues) details[data-release-fold]') || [])
            kept.set(fold.dataset.releaseFold, fold.open);
        const focused = document.activeElement?.closest?.('[data-release-grip]')?.dataset.releaseGrip;
        latest = d ? { ...d, running: withTickets(d.running), waiting: d.waiting.map(withTickets), history: d.history.map(withTickets), lastFailure: withTickets(d.lastFailure), liveReceipt: withTickets(d.liveReceipt), incidents: issues.map(issue => ({ ...issue, attempts: issue.attempts.map(withTickets) })) } : d;
        stableHTML(body, roomHtml(latest, { saving, feedback, popped: pops.kind, firstChoices }));
        jumpTo();
        for (const fold of body.querySelectorAll?.(':is(.rl-sec,.rl-live,.rl-issues) details[data-release-fold]') || [])
            if (kept.has(fold.dataset.releaseFold))
                fold.open = kept.get(fold.dataset.releaseFold);
        if (focused)
            body.querySelector?.(`[data-release-grip="${CSS.escape(focused)}"]`)?.focus();
        for (const fold of body.querySelectorAll?.('details[data-incident-id][open]') || [])
            if (!fold.parentElement?.closest('details:not([open])'))
                loadIncident(fold);
        for (const fold of body.querySelectorAll?.('details[data-release-tickets][open]') || [])
            if (!fold.parentElement?.closest('details:not([open])'))
                loadTickets(fold);
    };
    const saveTests = async () => {
        const was = current?.gates?.releaseTests;
        if (gone || saving || current?.gates?.canSave !== true || typeof was !== 'boolean')
            return;
        const before = current;
        saving = 'tests';
        feedback = '';
        stop.pause();
        current = { ...current, gates: { ...current.gates, releaseTests: !was } };
        draw(current);
        try {
            const gates = await api('POST', '/api/company/speed', { releaseTests: !was });
            if (!gone) {
                current = { ...current, gates: { ...current.gates, ...gates } };
                feedback = `New releases ${gates.releaseTests ? 'run tests' : 'skip tests'}. Ones already in line stay as they were.`;
            }
        }
        catch (error) {
            if (!gone) {
                current = before;
                feedback = error.status === 403 ? 'Only Kaush can change tests.' : 'Couldn’t save, so it’s back as it was.';
            }
        }
        finally {
            saving = false;
            if (!gone) {
                draw(current);
                stop.refresh();
            }
        }
    };
    const tapTests = async (action) => {
        if (gone || current?.gates?.canSave !== true)
            return;
        const before = current, was = current.afterTests || {};
        stop.pause();
        current = { ...current, afterTests: action === 'run' ? { ...was, status: 'waiting', waiting: 'asked', askedAt: Date.now(), total: null, completed: 0, failures: 0, tickets: [], reason: null } : was.status === 'running' ? { ...was, stopAsked: Date.now() } : { ...was, status: 'waiting', waiting: 'night', askedAt: null } };
        draw(current);
        try {
            const saved = await companyTap(`/api/company/ships/${action === 'run' ? 'run' : 'stop'}-tests`, {}, { kind: 'tests', action });
            if (!gone && saved?.afterTests)
                current = { ...current, afterTests: saved.afterTests };
        }
        catch (error) {
            if (!gone) {
                current = before;
                toast(error.status === 403 ? 'Only Kaush can run tests.' : 'Couldn’t reach the PC, so it’s back as it was.');
            }
        }
        finally {
            if (!gone) {
                draw(current);
                stop.refresh();
            }
        }
    };
    const saveSchedule = async (change) => {
        const before = current, plan = current?.gates?.testSchedule;
        if (gone || current?.gates?.canSave !== true || !plan)
            return;
        stop.pause();
        current = { ...current, gates: { ...current.gates, testSchedule: { on: change.testsNightly ?? plan.on, at: change.testsNightlyAt || plan.at } } };
        draw(current);
        try {
            const gates = await api('POST', '/api/company/speed', change);
            if (!gone)
                current = { ...current, gates: { ...current.gates, ...gates } };
        }
        catch (error) {
            if (!gone) {
                current = before;
                toast(error.status === 403 ? 'Only Kaush can change the schedule.' : 'Couldn’t save, so it’s back as it was.');
            }
        }
        finally {
            if (!gone) {
                draw(current);
                stop.refresh();
            }
        }
    };
    const saveGates = async (button) => {
        const mode = button.dataset.releaseGates;
        if (gone || saving || current?.gates?.canSave !== true || !['open', 'batch'].includes(mode))
            return;
        if ((current.gates.releaseMode || (current.gates.releaseBatching ? 'batch' : 'open')) === mode)
            return;
        const before = current;
        saving = mode;
        feedback = '';
        stop.pause();
        current = { ...current, gates: { ...current.gates, releaseMode: mode, releaseBatching: mode === 'batch' } };
        draw(current);
        try {
            const gates = await api('POST', '/api/company/speed', { releaseMode: mode });
            if (!gone)
                current = { ...current, gates: { ...current.gates, ...gates } };
        }
        catch (error) {
            if (!gone) {
                current = before;
                feedback = error.status === 403 ? 'Only Kaush can change release gates.' : 'Couldn’t save, so it’s back as it was.';
            }
        }
        finally {
            saving = false;
            if (!gone) {
                draw(current);
                stop.refresh();
            }
        }
    };
    const flood = async () => {
        if (gone || current?.gates?.canSave !== true || current?.floodAsked)
            return;
        const before = current;
        stop.pause();
        current = { ...current, floodAsked: true };
        draw(current);
        try {
            await api('POST', '/api/company/ships/flood', {});
        }
        catch (error) {
            if (!gone) {
                current = before;
                toast(error.status === 409 ? 'Flood needs 3 or more releases in line.' : error.status === 403 ? 'Only Kaush can flood the line.' : 'Couldn’t start the flood.');
            }
        }
        finally {
            if (!gone) {
                draw(current);
                stop.refresh();
            }
        }
    };
    const setIssues = open => { if (releaseView.issues === open)
        return; releaseView.issues = open; draw(current); if (!open)
        body.querySelector('[data-release-issues]')?.focus();
    else
        body.querySelector('[data-release-issues-panel]')?.focus?.(); };
    const place = async (requestId, index) => {
        const waiting = current?.waiting || [], from = waiting.findIndex(w => w.requestId === requestId);
        if (from < 0 || index === from || index < 0 || index >= waiting.length)
            return;
        const next = [...waiting];
        const [row] = next.splice(from, 1);
        next.splice(index, 0, row);
        current = { ...current, waiting: next };
        draw(current);
        try {
            await api('POST', `/api/company/ships/${encodeURIComponent(requestId)}/position`, { index });
        }
        catch (error) {
            toast(error.message || 'Could not move this release.');
        }
        stop.refresh();
    };
    const choose = event => {
        const first = event.target.closest('[data-release-first]');
        if (first) {
            const id = first.dataset.releaseFirst, row = current?.waiting.find(w => w.requestId === id), state = firstChoices.get(id);
            if (!row?.canTestFirst || current?.gates?.canSave !== true || state?.saving)
                return;
            const enabled = state?.error ? state.enabled : !row.testFirst?.enabled;
            firstChoices.set(id, { saving: true, enabled });
            draw(current);
            api('POST', `/api/company/ships/${encodeURIComponent(id)}/test-first`, { enabled }).then(saved => {
                if (gone)
                    return;
                current = { ...current, waiting: current.waiting.map(w => w.requestId === id ? { ...w, testFirst: saved.testFirst } : w) };
                firstChoices.delete(id);
            }).catch(() => { firstChoices.set(id, { error: true, enabled }); }).finally(() => { if (!gone) {
                draw(current);
                stop.refresh();
            } });
            return;
        }
        const ticketsMore = event.target.closest('[data-release-tickets-more]');
        if (ticketsMore) {
            ticketDetails.load(ticketsMore.dataset.releaseTicketsMore, 'tickets', { more: true, retry: true });
            return;
        }
        if (event.target.closest('[data-release-flood]')) {
            flood();
            return;
        }
        if (event.target.closest('[data-release-help]')) {
            releaseView.help = !releaseView.help;
            draw(current);
            return;
        }
        if (releaseView.help && !event.target.closest('[data-release-help-panel]')) {
            releaseView.help = false;
            draw(current);
        }
        if (event.target.closest('[data-release-issues]')) {
            setIssues(!releaseView.issues);
            return;
        }
        if (releaseView.issues && !event.target.closest('[data-release-issues-panel]'))
            setIssues(false);
        const incidentMore = event.target.closest('[data-release-incident-more]');
        if (incidentMore) {
            incidentDetails.load(incidentMore.dataset.releaseIncidentMore, incidentMore.dataset.releaseIncidentKind, { more: true, retry: true });
            return;
        }
        const earlier = event.target.closest('[data-release-stretch-more]');
        if (earlier) {
            const key = earlier.dataset.releaseStretchMore;
            releaseView.stretches.set(key, (releaseView.stretches.get(key) || 20) + 20);
            draw(current);
            return;
        }
        const view = event.target.closest?.('[data-rl-view]');
        if (view) {
            releaseView.phone = view.dataset.rlView;
            const grid = view.closest('.rl-grid');
            grid.dataset.phoneView = releaseView.phone;
            for (const b of view.parentElement.children)
                b.setAttribute('aria-pressed', String(b === view));
            return;
        }
        if (event.target.closest?.('[data-release-tests]')) {
            void saveTests();
            return;
        }
        const runKey = event.target.closest?.('[data-release-run]');
        if (runKey) {
            void tapTests(runKey.dataset.releaseRun);
            return;
        }
        const schedule = event.target.closest?.('[data-release-schedule]');
        if (schedule) {
            const plan = current?.gates?.testSchedule;
            if (!plan)
                return;
            return pickMenu(schedule, { label: 'Run tests', value: [plan.on ? 'on' : 'off', plan.at],
                sections: [{ label: document.body.classList.contains('ph') ? '' : 'Run tests', items: [{ value: 'on', label: 'Every night' }, { value: 'off', label: 'Off', sub: 'Only when you press Run' }] }, { label: 'At', items: TEST_TIMES.map(value => ({ value, label: nightClock(value) })) }],
                onPick: value => saveSchedule(value === 'on' || value === 'off' ? { testsNightly: value === 'on' } : { testsNightlyAt: value }) });
        }
        const gates = event.target.closest('[data-release-gates]');
        if (gates)
            return saveGates(gates);
        const priority = event.target.closest('[data-release-priority]');
        if (priority) {
            const item = current?.waiting.find(w => w.requestId === priority.dataset.releasePriority);
            return pickMenu(priority, { label: 'Release priority', value: item?.priority || 'normal',
                sections: [{ items: ['urgent', 'normal', 'low'].map(value => ({ value, label: priorityLabel(value) })) }], onPick: async (value) => { try {
                    await api('POST', `/api/company/ships/${priority.dataset.releasePriority}/priority`, { priority: value });
                    stop.refresh();
                }
                catch (error) {
                    toast(error.message || 'Could not change release priority.');
                } } });
        }
        const model = event.target.closest('[data-release-model]'), sort = event.target.closest('[data-release-sort]');
        if (model || sort)
            return pickMenu(model || sort, { label: model ? 'Release model' : 'Sort releases', value: model ? releaseView.model : releaseView.sort,
                sections: model ? shipmentModelChoices(current?.models?.map(model => ({ model })) || current?.history || []) : [{ items: [{ value: 'recent', label: 'Newest first' }, { value: 'model', label: 'Model, then newest' }] }],
                onPick: value => { releaseView[model ? 'model' : 'sort'] = value; releaseView.shown = pageSize; draw(current); stop.refresh(); } });
        if (event.target.closest('[data-release-queue-more]')) {
            releaseView.queued += 5;
            draw(current);
        }
        if (event.target.closest('[data-release-more]')) {
            releaseView.shown += 20;
            draw(current);
            if (current?.more && releaseView.shown > releaseStretches(current.history.filter(row => !row.incidentId && (!releaseView.model || row.model === releaseView.model))).length)
                stop.more().catch(() => toast('Earlier releases could not load. Try again.'));
        }
    };
    const keys = event => {
        if (event.key === 'Escape' && releaseView.help) {
            event.preventDefault();
            releaseView.help = false;
            draw(current);
            body.querySelector('[data-release-help]')?.focus();
            return;
        }
        if (event.key === 'Escape' && releaseView.issues) {
            event.preventDefault();
            setIssues(false);
            return;
        }
        const grip = event.target.closest?.('[data-release-grip]');
        if (!grip || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key))
            return;
        event.preventDefault();
        const waiting = current?.waiting || [], from = waiting.findIndex(w => w.requestId === grip.dataset.releaseGrip);
        place(grip.dataset.releaseGrip, event.key === 'Home' ? 0 : event.key === 'End' ? waiting.length - 1 : from + (event.key === 'ArrowUp' ? -1 : 1));
    };
    const drag = event => {
        const grip = event.target.closest?.('[data-release-grip]');
        if (!grip || event.button > 0)
            return;
        event.preventDefault();
        const row = grip.closest('li'), list = row.parentElement, rows = [...list.children], from = rows.indexOf(row);
        const step = rows.length > 1 ? rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().top : row.getBoundingClientRect().height;
        const y0 = event.clientY;
        let to = from;
        dragging = true;
        row.classList.add('lift');
        grip.setPointerCapture?.(event.pointerId);
        const move = e => { const dy = e.clientY - y0; row.style.setProperty('--k-reorder-y', `${dy}px`); to = Math.max(0, Math.min(rows.length - 1, from + Math.round(dy / step))); rows.forEach((r, i) => { if (r === row)
            return; const shift = from < to && i > from && i <= to ? -step : from > to && i < from && i >= to ? step : 0; if (shift)
            r.style.setProperty('--k-reorder-y', `${shift}px`);
        else
            r.style.removeProperty('--k-reorder-y'); }); };
        const end = () => {
            grip.removeEventListener('pointermove', move);
            grip.removeEventListener('pointerup', end);
            grip.removeEventListener('pointercancel', end);
            const top = row.getBoundingClientRect().top;
            row.classList.remove('lift');
            rows.forEach(r => r.style.removeProperty('--k-reorder-y'));
            dragging = false;
            if (to === from) {
                draw(current);
                return;
            }
            const id = grip.dataset.releaseGrip;
            place(id, to);
            const moved = body.querySelector(`[data-request="${CSS.escape(id)}"]`);
            if (moved) {
                const dy = top - moved.getBoundingClientRect().top;
                moved.classList.add('settle');
                moved.style.setProperty('--k-reorder-y', `${dy}px`);
                requestAnimationFrame(() => requestAnimationFrame(() => { moved.classList.remove('settle'); moved.style.removeProperty('--k-reorder-y'); }));
            }
        };
        grip.addEventListener('pointermove', move);
        grip.addEventListener('pointerup', end);
        grip.addEventListener('pointercancel', end);
    };
    root.addEventListener('click', choose);
    root.addEventListener('keydown', keys);
    root.addEventListener('pointerdown', drag);
    const toggle = event => { if (event.target.matches?.('details[data-incident-id]'))
        loadIncident(event.target); if (event.target.matches?.('details[data-release-tickets]'))
        loadTickets(event.target); };
    root.addEventListener('toggle', toggle, true);
    const stop = watch(draw, { history: true, query: () => { const query = new URLSearchParams({ view: 'history', limit: '50' }); if (releaseView.model)
            query.set('model', releaseView.model); if (releaseView.sort === 'model')
            query.set('order', releaseView.models.map(model => ({ model })).sort(shipmentModelOrder).map(row => row.model).join(',')); return '?' + query; } });
    return () => { clearInterval(pcTimer); for (const fold of body.querySelectorAll?.(':is(.rl-sec,.rl-live,.rl-issues) details[data-release-fold]') || [])
        releaseView.folds.set(fold.dataset.releaseFold, fold.open); gone = true; incidentDetails.close(); ticketDetails.close(); stop(); root.removeEventListener('click', choose); root.removeEventListener('keydown', keys); root.removeEventListener('pointerdown', drag); root.removeEventListener('toggle', toggle, true); };
}
