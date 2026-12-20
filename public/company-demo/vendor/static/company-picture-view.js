import { avatar } from './person-avatar.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const known = ms => Number.isFinite(ms);
export const mins = ms => ms < 60e3 ? 'under a min' : ms < 3600e3 ? `${Math.round(ms / 60e3)} min` : `${Math.floor(ms / 3600e3)} h ${Math.round(ms % 3600e3 / 60e3)} min`;
const clock = at => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const face = who => who?.id ? avatar(who, { size: 'xs' }) : '';
const ticketHref = id => `/apps/company/work/${encodeURIComponent(id)}`;
const ticketLink = t => t?.id ? `<a href="${ticketHref(t.id)}" data-link>${esc(t.title || t.id)}</a>` : '';
const section = (title, count, body) => `<section class="rl-sec" aria-label="${esc(title)}"><h2 class="rl-head">${esc(title)}<span>${count || ''}</span></h2>${body}</section>`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const row = ({ tone, title, time = '', lines = [], who = null, extra = '', oneLine = false }) => `<li data-tone="${tone}"><i class="cp-dot" aria-hidden="true"></i><div class="cp-body"><header><b>${face(who)}<span class="cp-oneline">${title}</span></b>${time ? `<time>${esc(time)}</time>` : ''}</header>${lines.filter(Boolean).map(line => `<p${oneLine ? ' class="cp-oneline"' : ''}>${line}</p>`).join('')}${extra}</div></li>`;
const list = rows => `<ol class="cp-list">${rows.join('')}</ol>`;
export function summaryText(p) {
    if (p.clear)
        return 'Nothing running or waiting, anywhere.';
    const { working, waiting, blocked, flagged } = p.counts;
    const parts = [working && `${working} running`, waiting && `${waiting} waiting`, blocked && `${blocked} blocked`, flagged && `${flagged} to look at`].filter(Boolean);
    const information = (p.flags || []).filter(flag => flag.key?.startsWith('orphan-')).length;
    return parts.join(' · ') || (information ? `${information} worth knowing` : 'Nothing to show from what could be read.');
}
const flagRow = flag => row({ tone: flag.key?.startsWith('orphan-') ? 'idle' : 'bad', who: flag.who, title: flag.href ? `<a href="${esc(flag.href)}" data-link>${esc(flag.what)}</a>` : esc(flag.what), lines: [esc(flag.detail)] });
const holdRow = hold => row({ tone: 'hold', title: esc(hold.what), time: known(hold.untilAt) ? `until ${clock(hold.untilAt)}` : '', lines: [esc(hold.effect)] });
const carriedRow = c => `<li><code>${esc(c.commit)}</code><span>${esc(c.subject)}${c.ticket ? ` · ${ticketLink(c.ticket)}` : ''}${c.who ? ` · ${esc(c.who.name)}` : ''}${c.rides ? ' <em>rides along</em>' : ''}</span></li>`;
function carriedFold(item) {
    if (!item.carries)
        return item.tickets.length ? '' : '<p class="k-muted">Can’t read what this carries yet.</p>';
    if (!item.carries.length)
        return '';
    const riders = new Set(item.carries.filter(c => c.rides).map(c => c.who.name));
    const head = `Carries ${plural(item.carries.length, 'commit')}${riders.size ? `, with work from ${[...riders].join(', ')}` : ''}`;
    return `<details class="k-fold" data-picture-fold="${esc(item.key)}"><summary>${esc(head)}</summary><ul class="cp-commits">${item.carries.map(carriedRow).join('')}</ul></details>`;
}
function lineRow(item) {
    const name = item.who?.name || 'A release', tickets = item.tickets.map(ticketLink).filter(Boolean).join(', ');
    const when = known(item.retryAt) ? `Next try about ${clock(item.retryAt)}` : '';
    return row({ tone: item.state === 'running' ? 'run' : 'wait', who: item.who, title: esc(name), time: known(item.ms) ? mins(item.ms) : '',
        lines: [`${esc(item.state === 'running' ? item.doing : item.reason)}${item.commit ? ` · <code>${esc(item.commit)}</code>` : ''}`, tickets, esc(when)], extra: carriedFold(item) });
}
const TONE = { working: 'run', silent: 'bad', waiting: 'wait', blocked: 'hold', stopped: 'bad', done: 'idle' };
const taskRow = task => `<li data-tone="${{ working: 'run', failed: 'bad', stopped: 'idle' }[task.state] || 'wait'}"><i class="cp-dot" aria-hidden="true"></i><span>${esc(task.title)}</span><small>${esc(task.state)}${known(task.ms) ? ` · ${esc(mins(task.ms))}` : ''}</small></li>`;
function threadRow(t) {
    const tasks = [...t.tasks, ...t.children.map(child => ({ title: child.who?.name || child.title, state: child.state === 'silent' ? 'working' : child.state, ms: child.sinceMs }))];
    const until = known(t.untilAt) ? `until ${clock(t.untilAt)}` : '';
    return row({ tone: TONE[t.state], who: t.who, oneLine: true, title: t.who ? `<a href="/apps/company/${encodeURIComponent(t.who.id)}" data-link>${esc(t.who.name)}</a>` : esc(t.title), time: until || (known(t.sinceMs) ? mins(t.sinceMs) : ''),
        lines: [[esc(t.word + (t.orphanTask ? ' · its parent thread has ended' : '')), ticketLink(t.ticket)].filter(Boolean).join(' · ')], extra: tasks.length ? `<ul class="cp-tasks">${tasks.map(taskRow).join('')}</ul>` : '' });
}
const processRow = p => row({ tone: p.job ? 'run' : 'idle', title: esc(p.job || p.name), time: known(p.ms) ? mins(p.ms) : '', lines: [[p.job ? esc(p.name) : '', p.ticket ? ticketLink(p.ticket) : '', known(p.cpu) ? `${p.cpu}% CPU` : ''].filter(Boolean).join(' · ')] });
export function pictureHtml(p, { slots = '' } = {}) {
    const parts = [`<p class="cp-sum" data-clear="${p.clear}">${esc(summaryText(p))}</p>`];
    const controls = p.releaseControls;
    if (controls) {
        const after = controls.after;
        const status = !after ? 'Not run yet' : after.status === 'running' ? `Running, ${after.completed || 0} of ${after.total || 'unknown'}` : after.status === 'passed' ? 'Finished clean' : after.status === 'failed' ? `${after.failures} failures` : after.status === 'could-not-run' ? 'Could not run' : after.waiting === 'game' ? 'Waiting for your game' : 'Waiting for an idle PC';
        const mode = ({ open: 'Open', batch: 'Batch' })[controls.mode] || 'Unknown';
        parts.push(`<div class="cp-mode"><a href="/apps/company/releases" data-link>Releases <b>${esc(mode)}</b> · Tests before ${controls.testsBefore === null ? 'unknown' : controls.testsBefore ? 'On' : 'Off'}</a><a href="/apps/company/releases" data-link>Tests after <b>${esc(status)}</b>${after?.lastFinishedAt ? ` · last finished ${esc(new Date(after.lastFinishedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}` : ''}</a></div>`);
        if (controls.flood)
            parts.push(`<p class="k-muted">Flood · merged ${controls.flood.merged || 0} of ${controls.flood.total}</p>`);
        if (controls.left.length)
            parts.push(section('Left out', controls.left.length, list(controls.left.map(item => row({ tone: item.choice ? 'idle' : 'hold', title: esc(item.title), lines: [item.owner?.id ? `<a href="/apps/company/${encodeURIComponent(item.owner.id)}" data-link>${esc(item.owner.name)}</a>` : esc(typeof item.owner === 'string' ? item.owner : item.owner?.name || 'Owner unknown'), esc(item.why)] })))));
    }
    if (p.threads) {
        const rest = [p.threads.resting && `${p.threads.resting} resting`, p.threads.private && `${p.threads.private} private`].filter(Boolean).join(' · ');
        parts.push(section('T3 threads', p.threads.rows.length, `${p.threads.rows.length ? list(p.threads.rows.map(threadRow)) : ''}${rest ? `<p class="k-muted cp-rest">${esc(rest)}</p>` : ''}`));
    }
    if (p.unread.length)
        parts.push(`<p class="rl-empty" data-state="unknown">Can’t read ${esc(p.unread.join(', '))} right now, so this may not be everything.</p>`);
    const actionable = p.flags.filter(flag => !flag.key?.startsWith('orphan-')), informational = p.flags.filter(flag => flag.key?.startsWith('orphan-'));
    if (actionable.length)
        parts.push(section('Needs a look', actionable.length, list(actionable.map(flagRow))));
    if (informational.length)
        parts.push(section('Worth knowing', informational.length, list(informational.map(flagRow))));
    if (p.holds.length)
        parts.push(section('On hold', p.holds.length, list(p.holds.map(holdRow))));
    if (p.line.length)
        parts.push(section('Releases', p.line.length, list(p.line.map(lineRow))));
    if (slots)
        parts.push(slots);
    if (p.jobs.length)
        parts.push(section('Scheduled jobs', p.jobs.length, list(p.jobs.map(job => row({ tone: 'run', title: esc(job.name), time: known(job.ms) ? mins(job.ms) : '' })))));
    if (p.processes) {
        const head = `${plural(p.processes.agents, 'agent program')} open in T3`;
        const named = p.processes.work.filter(row => row.job), helpers = p.processes.work.filter(row => !row.job);
        const fold = helpers.length ? `<details class="k-fold" data-picture-fold="helpers"><summary>${esc(plural(helpers.length, 'other process', 'other processes'))}</summary>${list(helpers.map(processRow))}</details>` : '';
        parts.push(section('Processes', p.processes.work.length, `<p class="k-muted cp-rest">${esc(head)}</p>${named.length ? list(named.map(processRow)) : ''}${fold}`));
    }
    return `<div class="cp">${parts.join('')}</div>`;
}
