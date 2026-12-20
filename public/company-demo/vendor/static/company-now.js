import { api } from './api.js';
import { live, liveRefresh } from './live.js';
import { tickBoard } from './company-board.js';
import { widgetHtml } from './company-release-status.js';
import { nowPop, nowSkeleton } from './company-now-dash.js';
import { mountNowPops, mountPulse } from './company-now-mount.js';
import { ICONS, esc, sheet } from './ui.js';
import { stableHTML } from './stable-html.js';
import { setSeats } from './seats.js';
import { avatar } from './person-avatar.js';
import { priorityRowsHtml, raisePriority } from './company-priorities.js';
import { nowBoardHtml, nowPulse, quietInput, QUIET_TITLES, localDateTime } from './company-now-view.js';
import { claimRoomHeader } from './room-header.js';
import { confirmSystemEventStop, mountSystemEvents } from './system-events.js';
import { chartReader, keepChartReading, lineChart } from '/company-demo/vendor/ds/chart.js';
const mark = (p) => (p === 'chatgpt' ? ICONS.openai : ICONS.claude);
const REFRESH_MS = 30000;
export function mountNow(root, { request = api, openSheet = sheet } = {}) {
    const styles = ['/company-demo/vendor/static/company-now.css', '/company-demo/vendor/ds/company-speed.css'].map(href => {
        const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href });
        document.head.append(link);
        return link;
    });
    const screen = root.closest?.('.ph-screen');
    const dropStyles = (tries = 20) => { if (screen?.isConnected && tries)
        setTimeout(dropStyles, 100, tries - 1);
    else
        styles.forEach(style => style.remove()); };
    const pause = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg>';
    const row = claimRoomHeader(globalThis.companyDemoLocation.pathname);
    root.innerHTML = `<div class="cn"><h1 class="k-sr-only">Now</h1><p class="cn-feedback k-muted" role="status" aria-live="polite" data-now-feedback></p><div data-board>${nowSkeleton()}</div></div>`;
    const body = root.querySelector('[data-board]'), feedback = root.querySelector('[data-now-feedback]');
    let gone = false, timer = 0, version = 0, saving = false, state = null, speed = null, ships = null, health = null, improvement = null, events = null, editor = null, boardHash = '', canStop = false;
    const revealBoardTarget = () => {
        const hash = globalThis.companyDemoLocation.hash || '';
        if (!hash) {
            boardHash = '';
            return;
        }
        if (!hash.startsWith('#board-') || hash === boardHash)
            return;
        const target = document.getElementById(hash.slice(1));
        if (!target || !body.contains(target))
            return;
        boardHash = hash;
        for (let fold = target.closest('details'); fold; fold = fold.parentElement?.closest('details'))
            fold.open = true;
        target.scrollIntoView({ block: 'nearest' });
    };
    const host = root.querySelector('.cn');
    const pops = mountNowPops(host, key => nowPop(key, { state, health, improvement, lineChart, hb: pulseStrip.history }));
    const pulseStrip = mountPulse(body, { pops, chartReader, readOlder: before => request('GET', `/api/company/heartbeat?before=${before}&days=7`) });
    const render = () => {
        if (gone)
            return;
        const shown = state && { ...state, crew: speed?.crew ?? state.crew };
        const pulse = nowPulse(shown), quiet = !(state?.event && ['scheduled', 'winding', 'ready', 'running', 'restoring'].includes(state.event.status));
        const phone = document.body?.classList.contains('ph');
        const working = (state?.seats || []).length, idle = shown && pulse.text === `${working} of ${shown.crew} seats working`;
        const words = quiet && idle && phone ? `${working} working` : pulse.text;
        const quietAction = !quiet ? '' : `<button type="button" class="${phone ? 'k-icon-btn' : 'k-btn glass tap'}" data-now-quiet data-tip="Quiet the company" aria-haspopup="dialog" aria-label="Quiet"${saving || events?.canSave !== true ? ' disabled' : ''}>${pause}${phone ? '' : '<span>Quiet</span>'}</button>`;
        row.update({ subtitleHtml: `<span class="k-stateline" data-tone="${pulse.tone}"><span>${esc(words)}</span></span>`, actionsHtml: '' });
        if (!state)
            return;
        const healthOpen = host.querySelector('[data-health-details]')?.open;
        const details = [...host.querySelectorAll('[data-improvement-details][open]')].map(element => element.dataset.improvementDetails);
        keepChartReading(body, () => stableHTML(body, nowBoardHtml(shown, { now: state.at, speed, health, improvement, saving, canStop, canEvents: events?.canSave === true,
            mark, release: ships ? widgetHtml(ships) : '', open: pops.kind, quietAction })));
        pulseStrip.update(state.heartbeat, { crew: shown.crew, now: state.at });
        pops.update();
        if (healthOpen)
            host.querySelector('[data-health-details]')?.setAttribute('open', '');
        for (const key of details)
            host.querySelector(`[data-improvement-details="${key}"]`)?.setAttribute('open', '');
        revealBoardTarget();
        const seats = body.querySelector('[data-now-seats]');
        if (seats && speed)
            setSeats(seats, { compact: true, max: speed.crewMax, min: speed.crewMin, n: speed.crew,
                disabled: saving || speed.canSave !== true,
                people: (state.seats || []).map(seat => ({ ...seat.person, ring: `var(--k-${seat.provider === 'chatgpt' ? 'codex' : 'claude'})` })),
                onChange: crew => saveSettings({ crew }) });
    };
    const read = async () => {
        clearTimeout(timer);
        if (gone || saving)
            return;
        const current = ++version;
        if (document.visibilityState === 'visible') {
            try {
                const [next, release, settings, checks, progress] = await Promise.all([
                    request('GET', '/api/company/scheduler'), request('GET', '/api/company/ships?limit=1').catch(() => null),
                    request('GET', '/api/company/speed?controls=1').catch(() => null),
                    request('GET', '/api/company/recovery-health').catch(() => null),
                    request('GET', '/api/company/improvement').catch(() => null),
                ]);
                if (gone || current !== version)
                    return;
                state = next;
                ships = release;
                speed = settings;
                health = checks;
                improvement = progress;
                if (settings)
                    canStop = settings.canSave === true;
                events = { canSave: !!next.windDown && settings?.canSave === true, ...next.windDown };
                render();
                feedback.textContent = !settings ? 'Company settings could not be read. Try again shortly.' : settings.canSave !== true ? 'View only · Kaush can change settings.' : !next.windDown ? 'Quiet controls are not available yet.' : '';
            }
            catch (error) {
                if (!gone && current === version) {
                    if (speed && [401, 403].includes(error.status))
                        speed = { ...speed, canSave: false };
                    if (events)
                        events = { ...events, canSave: false };
                    render();
                    feedback.textContent = 'The scheduler could not be refreshed. Showing the last reading.';
                }
            }
        }
        if (!gone && current === version)
            timer = setTimeout(read, REFRESH_MS);
    };
    const mutate = async (path, change) => {
        if (gone || saving)
            return false;
        const previousSpeed = speed, optimisticCrew = path === '/api/company/speed' && Number.isInteger(change.crew);
        if (optimisticCrew)
            speed = { ...speed, crew: change.crew };
        saving = true;
        ++version;
        clearTimeout(timer);
        render();
        try {
            const result = await request('POST', path, change);
            if (!gone && path === '/api/company/speed')
                speed = result;
            if (!gone && result.scheduler) {
                state = result.scheduler;
                events = { ...state.windDown, canSave: !!state.windDown && speed?.canSave === true };
            }
            if (!gone)
                feedback.textContent = '';
            return true;
        }
        catch (error) {
            if (!gone && optimisticCrew)
                speed = previousSpeed;
            if (!gone && speed && [401, 403].includes(error.status))
                speed = { ...speed, canSave: false };
            if (!gone)
                feedback.textContent = error.status === 403 ? 'View only · Kaush can change settings.' : error.message || 'The change could not be saved.';
            return false;
        }
        finally {
            saving = false;
            render();
            if (!gone)
                timer = setTimeout(read, REFRESH_MS);
        }
    };
    const saveSettings = async (change) => {
        if (speed?.canSave !== true)
            return false;
        const ok = await mutate('/api/company/speed', change);
        if (ok)
            await read();
        return ok;
    };
    const showOrder = () => {
        if (editor || speed?.canSave !== true)
            return;
        let priorities = [...(speed.priorities || [])];
        editor = openSheet('Order of work', '<div class="cn-order"><p class="k-muted">Waiting work starts in this order.</p><ol class="cs-prio" aria-label="Area priorities" data-order-list></ol><button type="button" class="k-btn ghost tap" data-order-reset>Newest asks first instead</button><p class="k-muted" role="status" data-order-status></p><div class="cn-sheet-actions"><button type="button" class="k-btn ghost tap" data-order-cancel>Cancel</button><button type="button" class="k-btn glass tap" data-order-save>Save order</button></div></div>', { onClose: () => { editor = null; root.querySelector('[data-now-order]')?.focus(); } });
        const active = editor;
        const draw = () => {
            const list = active.body.querySelector('[data-order-list]');
            list.classList.toggle('flat', !priorities.length);
            stableHTML(list, priorityRowsHtml({ ...speed, priorities }, { disabled: saving }));
            active.body.querySelector('[data-order-reset]').hidden = !priorities.length;
        };
        active.body.addEventListener('click', async (event) => {
            if (saving)
                return;
            const up = event.target.closest('[data-up]');
            if (up) {
                priorities = raisePriority({ ...speed, priorities }, up.dataset.up);
                draw();
            }
            if (event.target.closest('[data-order-reset]')) {
                priorities = [];
                draw();
            }
            if (event.target.closest('[data-order-cancel]'))
                active.close();
            if (event.target.closest('[data-order-save]')) {
                const buttons = active.body.querySelectorAll('button');
                buttons.forEach(button => { button.disabled = true; });
                const ok = await saveSettings({ priorities });
                if (ok)
                    active.close();
                else {
                    buttons.forEach(button => { button.disabled = false; });
                    active.body.querySelector('[data-order-status]').textContent = feedback.textContent;
                }
            }
        });
        draw();
    };
    const showQuiet = () => {
        if (editor || events?.canSave !== true || state?.event)
            return;
        let kind = 'play', when = 'now';
        editor = openSheet('Quiet the company', `<form class="cn-quiet"><div class="cn-kinds" role="group" aria-label="For">${[['play', 'Play', 'About to play'], ['update', 'Update', 'T3 or a restart'], ['quiet', 'Pause', 'A quiet moment']].map(([value, label, sub]) => `<button type="button" class="k-btn choice tap" data-quiet-kind="${value}" aria-pressed="${value === kind}"><span><b>${label}</b><br><small>${sub}</small></span></button>`).join('')}</div><label class="k-field"><span>What for</span><input class="k-input" name="title" value="${QUIET_TITLES[kind]}" maxlength="160" required></label><div class="k-seg well" role="group" aria-label="When"><button type="button" data-quiet-when="now" aria-pressed="true">Now</button><button type="button" data-quiet-when="later" aria-pressed="false">At a time</button></div><label class="k-field" data-quiet-time hidden><span>Start time</span><input class="k-input" type="datetime-local" name="startAt" value="${localDateTime(Date.now() + 30 * 60000)}"></label><div data-quiet-finishing></div><p class="k-muted">Running turns finish first. They are never interrupted.</p><p class="k-muted" role="status" data-quiet-status></p><button class="k-btn glass lead wide" type="submit" data-quiet-submit>Wind down now</button></form>`, { onClose: () => { editor = null; document.querySelector('[data-now-quiet]')?.focus(); } });
        const active = editor, form = active.body.querySelector('form');
        const finishing = state.event?.finishing || (state.seats || []).map(seat => seat.person);
        active.body.querySelector('[data-quiet-finishing]').innerHTML = `<div class="cn-finishing">${finishing.map(person => avatar(person, { size: 'sm' })).join('')}</div><p class="k-muted">${Number.isFinite(events.runningTurns) ? `${events.runningTurns} running ${events.runningTurns === 1 ? 'turn finishes' : 'turns finish'} first.` : 'Checking who finishes first.'} ${Number.isFinite(events.estimateMs) ? `About ${Math.ceil(events.estimateMs / 60000)} min, from recorded turn durations.` : 'Finish time is not known.'}</p>`;
        form.addEventListener('click', event => {
            const choice = event.target.closest('[data-quiet-kind]');
            if (choice) {
                if (form.elements.title.value === QUIET_TITLES[kind])
                    form.elements.title.value = QUIET_TITLES[choice.dataset.quietKind];
                kind = choice.dataset.quietKind;
                form.querySelectorAll('[data-quiet-kind]').forEach(button => button.setAttribute('aria-pressed', String(button === choice)));
            }
            const timing = event.target.closest('[data-quiet-when]');
            if (timing) {
                when = timing.dataset.quietWhen;
                form.querySelectorAll('[data-quiet-when]').forEach(button => button.setAttribute('aria-pressed', String(button === timing)));
                form.querySelector('[data-quiet-time]').hidden = when === 'now';
                form.elements.startAt.required = when === 'later';
                form.querySelector('[data-quiet-submit]').textContent = when === 'now' ? 'Wind down now' : 'Schedule';
            }
        });
        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (saving || !form.reportValidity())
                return;
            const status = form.querySelector('[data-quiet-status]');
            let input;
            try {
                input = quietInput({ kind, when, title: form.elements.title.value, startAt: form.elements.startAt.value });
            }
            catch (error) {
                status.textContent = error.message;
                return;
            }
            const controls = form.querySelectorAll('button,input');
            controls.forEach(control => { control.disabled = true; });
            const ok = await mutate('/api/company/events', input);
            if (ok) {
                active.close();
                await read();
            }
            else {
                controls.forEach(control => { control.disabled = false; });
                status.textContent = feedback.textContent;
            }
        });
    };
    const click = async (event) => {
        if (event.target.closest('[data-now-order]'))
            return showOrder();
        if (event.target.closest('[data-now-quiet]'))
            return showQuiet();
        const gates = event.target.closest('[data-now-gates]');
        if (gates && speed?.canSave === true) {
            const value = gates.dataset.nowGates;
            if ((speed.releaseMode || (speed.releaseBatching ? 'batch' : 'open')) !== value)
                await saveSettings({ releaseMode: value });
        }
        const action = event.target.closest('[data-now-event]');
        if (action?.dataset.nowAction === 'stop' && !action.disabled && canStop && state?.event?.id === action.dataset.nowEvent) {
            editor?.close();
            editor = confirmSystemEventStop(state.event, { request, openSheet, onChange: read, onClose: () => { editor = null; root.querySelector('[data-now-event]')?.focus(); } });
            return;
        }
        if (action && events?.canSave === true) {
            const ok = await mutate(`/api/company/events/${encodeURIComponent(action.dataset.nowEvent)}/${action.dataset.nowAction}`, action.dataset.nowAction === 'extend' ? { minutes: 30 } : {});
            if (ok)
                await read();
        }
    };
    root.addEventListener('click', click);
    const offEvents = mountSystemEvents(root, { request, openSheet, onChange: read, reading: () => ({ current: state?.event }) });
    globalThis.addEventListener?.('hashchange', revealBoardTarget);
    const clock = setInterval(() => { if (document.visibilityState === 'visible')
        tickBoard(root, state?.at); }, 1000);
    const seen = () => { if (document.visibilityState === 'visible')
        read(); };
    document.addEventListener('visibilitychange', seen);
    let settle = 0;
    const changed = () => { if (!settle)
        settle = setTimeout(() => { settle = 0; if (!gone)
            read(); }, 1500); };
    const offReadings = liveRefresh(read, ['/api/company/ships', '/api/company/speed']), offOpen = live.on('open', read);
    const offChanges = ['turn', 'requests', 'company'].map(type => live.on(type, changed));
    render();
    read();
    return () => { gone = true; ++version; pops.off(); clearTimeout(timer); clearTimeout(settle); clearInterval(clock); offReadings(); offOpen(); offChanges.forEach(off => off()); editor?.close(); offEvents(); row.release(); dropStyles(); root.removeEventListener('click', click); globalThis.removeEventListener?.('hashchange', revealBoardTarget); document.removeEventListener('visibilitychange', seen); };
}
