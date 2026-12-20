import { avatar } from './person-avatar.js';
import { eventCardHtml } from './company-event-card.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const phases = { scheduled: ['Scheduled', 1], winding: ['Winding down', 2], ready: ['Ready', 3] };
const when = value => Number.isFinite(value) ? new Date(value).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
export const eventPending = event => ['scheduled', 'winding', 'ready', 'running', 'restoring'].includes(event?.status);
const chicago = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const chicagoTimeInput = ms => chicago.format(new Date(ms)).replace(' ', 'T');
export function chicagoStartAt(value, now = Date.now()) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value || ''))
        throw Error('Choose a date and time in Chicago.');
    const wall = Date.parse(`${value}:00Z`);
    const candidates = [5, 6].map(hours => wall + hours * 3600000).filter(at => Number.isFinite(at) && chicagoTimeInput(at) === value && at >= now + 5 * 60000).sort((a, b) => a - b);
    if (!candidates.length)
        throw Error('Choose a Chicago time at least five minutes ahead. That time may not exist when the clocks change.');
    return new Date(candidates[0]).toISOString();
}
export function eventForAction(reading, kind, game) {
    const matches = event => event?.action?.kind === kind && (kind !== 'game' || event.action.game === game);
    return [reading?.current, ...(reading?.recent || [])].find(matches) || null;
}
export function systemEventWords(event) {
    const progress = event?.progress;
    if (event?.status === 'scheduled')
        return event.startAt > event.readAt + 60000 ? `Scheduled · ${when(event.startAt)}` : 'Scheduled · when quiet';
    if (event?.status === 'winding')
        return event.waitReason || `Waiting for ${event.finishingCount || event.finishing?.length || 0} agents to finish`;
    if (event?.status === 'ready')
        return 'Starting…';
    if (event?.status === 'restoring')
        return event.waitReason || (['clean', 'screenshots'].includes(event.action?.kind) ? 'Checking the current cleanup item' : 'Putting your settings back');
    if (event?.status === 'running')
        return progress?.step ? `${progress.step}${Number.isInteger(progress.total) ? ` · ${progress.done} of ${progress.total}` : ''}` : event.action?.kind === 'screenshots' ? 'Recycling reviewed screenshots…' : event.action?.kind === 'clean' ? 'Cleaning agent items…' : 'Running your saved routine';
    return event?.result?.summary || event?.waitReason || ({ done: 'Done', failed: 'The run needs attention', stopped: 'Stopped · cleanup verified', cancelled: 'Cancelled · nothing started', expired: 'Time limit reached · nothing started' })[event?.status] || 'Checking the event';
}
export function systemEventLineHtml(event, { canSave = true, stale = false } = {}) {
    if (!event?.action)
        return '';
    const tone = event.status === 'done' ? 'ok' : event.status === 'failed' ? 'bad' : ['winding', 'ready', 'running', 'restoring'].includes(event.status) ? 'work' : 'wait';
    const button = (action, label) => `<button type="button" data-system-event="${esc(event.id)}" data-system-action="${action}"${!canSave || stale && action !== 'stop' ? ' disabled' : ''}>${label}</button>`;
    const controls = event.status === 'scheduled' ? button('cancel', 'Cancel') : event.status === 'running' && !event.stopRequestedAt ? button('stop', 'Stop') : ['cancelled', 'expired'].includes(event.status) && event.action.kind !== 'screenshots' ? `<button type="button" data-schedule-kind="${esc(event.action.kind)}"${event.action.game ? ` data-schedule-game="${esc(event.action.game)}"` : ''}${!canSave || stale ? ' disabled' : ''}>Schedule again</button>` : '';
    const ended = !eventPending(event), href = ended ? event.result?.href || event.action.href : '/apps/company/now#company-event-title';
    return `<div class="k-eventline" data-tone="${tone}" data-system-line="${esc(event.id)}"><i aria-hidden="true"></i><p role="status">${esc(systemEventWords(event))}${stale ? ' · Last reading' : ''}</p><div>${controls}<a href="${esc(href)}" data-link>${ended ? event.action.kind === 'screenshots' && ['cancelled', 'expired'].includes(event.status) ? 'Review again' : ['clean', 'screenshots'].includes(event.action.kind) ? 'Storage' : 'Open run' : 'Now'} ›</a></div></div>`;
}
function actionEventHtml(event, { face, personHref, actions, now }) {
    const people = event.finishing || [], progress = event.progress, pending = eventPending(event);
    const measured = pending && Number.isFinite(progress?.done) && Number.isFinite(progress?.total) && progress.total > 0;
    const meter = measured ? `<div class="k-meter"><div class="k-meter-head"><span>${esc(progress.step)}</span><b>${progress.done} of ${progress.total}</b></div><div class="k-bar" role="progressbar" aria-label="Completed items" aria-valuemin="0" aria-valuemax="${progress.total}" aria-valuenow="${progress.done}"><i style="width:${Math.min(100, progress.done / progress.total * 100)}%"></i></div></div>` : '';
    const faces = people.length ? `<ul class="ev-people" aria-label="Finishing their turns">${people.slice(0, 4).map(person => `<li><a href="${esc(personHref(person.id))}" data-link aria-label="${esc(person.name)} is finishing">${face(person, { size: 'sm' })}</a></li>`).join('')}${people.length > 4 ? `<li class="ev-people-more">+${people.length - 4}</li>` : ''}</ul>` : '';
    const result = event.result, hold = pending && event.expires ? ` · Hold ends ${when(event.expires)}` : '';
    const held = (result?.resumedAt ? `Work resumed ${when(Date.parse(result.resumedAt))}` : result?.stillHeldBy || (result ? 'Checking when work can resume' : 'Work resumes after the run and its cleanup finish')) + hold;
    return eventCardHtml(event, { now, words: systemEventWords(event), held, meter, people: faces, actions });
}
export function companyEventHtml(event, { now = Date.now(), face = avatar, actions = '', personHref = id => `/apps/company/${encodeURIComponent(id)}` } = {}) {
    if (event?.action)
        return actionEventHtml(event, { face, personHref, actions, now });
    const phase = phases[event?.status];
    if (!phase)
        return '';
    const finishing = Array.isArray(event.finishing) ? event.finishing : [];
    const expired = Number.isFinite(event.expires) && event.expires <= now;
    const late = event.status === 'winding' && Number.isFinite(event.deadline) && event.deadline <= now;
    const status = expired ? 'Hold expired · checking the event' : late ? 'Wind-down deadline reached' : phase[0];
    const progress = event.status === 'winding' ? `${Math.max(finishing.length, event.finishingCount || 0)} still finishing` : event.status === 'ready'
        ? event.automatic ? event.progress || 'Checking administrator access' : event.ownerStarted ? `Started with ${event.owner?.name || 'its owner'}`
            : `Ready, waiting on ${event.owner?.name || 'its owner'}${Number.isFinite(event.ready) ? ` for ${Math.max(0, Math.floor((now - event.ready) / 60000))} min` : ''}`
        : 'Starts at the scheduled time';
    const faces = finishing.length ? `<ul class="ev-people" aria-label="Finishing their turns">${finishing.slice(0, 4).map(person => `<li><a href="${esc(personHref(person.id))}" data-link aria-label="${esc(person.name)} is finishing their turn">${face(person, { size: 'sm' })}</a></li>`).join('')}${finishing.length > 4 ? `<li class="ev-people-more">+${finishing.length - 4}</li>` : ''}</ul>` : '';
    const facts = [
        expired ? 'Checking the event’s current status' : event.status === 'scheduled' ? 'Current work continues until this event starts' : 'Work resumes when this event ends',
        event.status === 'winding' && when(event.deadline) && `Wind-down deadline ${when(event.deadline)}`,
        when(event.expires) && `Hold expires ${when(event.expires)}`,
    ].filter(Boolean);
    const words = [event.owner?.name && event.status !== 'ready' ? `With ${event.owner.name}` : '', status === phase[0] ? '' : status, progress].filter(Boolean).join(' · ');
    return eventCardHtml(event, { now, words, held: facts.join(' · '), people: faces, actions, tag: phase[0] });
}
