import { nowDashHtml } from './company-now-dash.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function nowPulse(state) {
    if (!state)
        return { tone: 'wait', text: 'Checking…' };
    const event = state.event;
    if (event?.action) {
        const words = { scheduled: 'Scheduled', winding: 'Winding down', ready: 'Starting', running: 'Running', restoring: 'Restoring' };
        if (words[event.status])
            return { tone: event.status === 'scheduled' ? 'wait' : 'work', text: `${words[event.status]} ${event.title}${['running', 'restoring'].includes(event.status) ? ' · work paused' : ''}` };
    }
    if (event && !event.action)
        return { tone: 'wait', text: `${event.status === 'scheduled' ? 'Scheduled' : event.status === 'ready' ? 'Ready' : 'Winding down'} for ${event.title}` };
    const working = (state.seats || []).length;
    return { tone: state.seats?.some(seat => seat.stall) ? 'bad' : working ? 'work' : 'done', text: `${working} of ${state.crew} seats working` };
}
export function eventActionsHtml(event, { canSave = false, canStop = canSave, saving = false, now = Date.now() } = {}) {
    if (event?.action) {
        const stop = event.status === 'running' && !event.stopRequestedAt;
        if (!stop && !['scheduled', 'winding', 'ready'].includes(event.status))
            return ['restoring', 'running'].includes(event.status) ? '' : `<div class="cn-event-actions"><a class="k-btn ghost tap" href="${esc(event.result?.href || event.action.href)}" data-link>${event.action.kind === 'clean' ? 'Storage' : 'Open run'}</a><button class="k-btn ghost tap" data-schedule-kind="${esc(event.action.kind)}"${event.action.game ? ` data-schedule-game="${esc(event.action.game)}"` : ''}${!canSave || saving ? ' disabled' : ''}>Schedule again</button></div>`;
        return `<div class="cn-event-actions"><button type="button" class="k-btn ghost tap" data-now-event="${esc(event.id)}" data-now-action="${stop ? 'stop' : 'cancel'}"${saving || !(stop ? canStop : canSave) ? ' disabled' : ''}>${stop ? 'Stop' : 'Cancel'}</button><a class="k-btn ghost tap" href="${esc(event.result?.href || event.action.href)}" data-link>${event.action.kind === 'clean' ? 'Storage' : 'Open run'}</a></div>`;
    }
    if (!event || (Number.isFinite(event.expires) && event.expires <= now))
        return '';
    const disabled = !canSave || saving ? ' disabled' : '';
    const button = (action, label, extra = '') => `<button type="button" class="k-btn ${extra || 'ghost'} tap" data-now-event="${esc(event.id)}" data-now-action="${action}"${disabled}>${label}</button>`;
    const go = !event.automatic && (event.status === 'winding' || event.status === 'ready' && event.owner?.id !== 'kaush' && !event.ownerStarted);
    return `<div class="cn-event-actions">${event.status === 'winding' ? button('extend', 'Wait 30 min') : ''}${button('cancel', 'Cancel')}<span class="k-spacer"></span>${go ? button('go', 'Go now', event.owner?.id === 'kaush' ? 'glass lit cn-your-event' : 'glass') : ''}</div>`;
}
export function nowBoardHtml(state, { now = Date.now(), speed = null, release = '', health = null, improvement = null, canEvents = false, canStop = canEvents, saving = false, mark = () => '', open = '', quietAction = '' } = {}) {
    return nowDashHtml(state, { now, speed, release, health, improvement, saving, mark, open, quietAction, eventActions: state ? eventActionsHtml(state.event, { canSave: canEvents, canStop, saving, now }) : '' });
}
export const localDateTime = ms => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export const QUIET_TITLES = { play: 'Kaush plays', update: 'T3 update', quiet: 'Quiet time' };
export function quietInput({ kind, title, when, startAt }, now = Date.now()) {
    if (!Object.hasOwn(QUIET_TITLES, kind))
        throw new Error('Choose Play, Update or Pause.');
    const text = String(title || '').trim();
    if (!text || text.length > 160)
        throw new Error('Give this quiet time a name, up to 160 characters.');
    const result = { kind, title: text };
    if (when === 'later') {
        const at = new Date(startAt).getTime();
        if (!Number.isFinite(at) || at <= now)
            throw new Error('Choose a future time.');
        result.startAt = new Date(at).toISOString();
    }
    return result;
}
