import { api } from './api.js';
import { esc, sheet, toast } from './ui.js';
import { chicagoStartAt, chicagoTimeInput } from './company-event-view.js';
export function confirmSystemEventStop(event, { request = api, openSheet = sheet, onChange = async () => { }, onClose } = {}) {
    let busy = false, closed = false;
    const panel = openSheet(`Stop ${event.title || 'this event'}?`, `<p>${event.action?.kind === 'screenshots' ? 'The current screenshot finishes first. No further screenshots are moved.' : event.action?.kind === 'clean' ? 'The current item finishes first. No further items are cleaned.' : 'The game stops after its current step, then finishes owned cleanup and puts your settings back.'}</p><p class="k-muted">Work resumes after cleanup is verified.</p><p role="status" data-system-error></p><div class="k-actions"><button class="k-btn ghost tap" data-stop-back>Keep running</button><button class="k-btn tap" data-stop-confirm>Stop after this step</button></div>`, { onClose: () => { closed = true; onClose?.(); } });
    panel.body.querySelector('[data-stop-back]').onclick = () => panel.close();
    panel.body.querySelector('[data-stop-confirm]').onclick = async () => {
        if (busy || closed)
            return;
        busy = true;
        const button = panel.body.querySelector('[data-stop-confirm]');
        button.disabled = true;
        try {
            await request('POST', `/api/company/events/${encodeURIComponent(event.id)}/stop`, {});
            if (!closed) {
                await onChange();
                panel.close();
            }
        }
        catch (error) {
            if (!closed)
                panel.body.querySelector('[data-system-error]').textContent = error.message;
        }
        finally {
            busy = false;
            if (!closed)
                button.disabled = false;
        }
    };
    panel.body.querySelector('[data-stop-back]').focus();
    return panel;
}
export function mountSystemEvents(root, { request = api, openSheet = sheet, reading = () => null, onChange = async () => { }, selection = async () => ({}), runNow = () => null } = {}) {
    let gone = false, editor = null, generation = 0, mutating = false;
    const focusLine = id => root.querySelector(`[data-system-line="${id}"] a`)?.focus();
    function schedule(trigger) {
        editor?.close();
        const kind = trigger.dataset.scheduleKind, game = trigger.dataset.scheduleGame;
        const immediate = trigger.hasAttribute('data-game-run') ? runNow(trigger) : null;
        let closed = false, facts = null, when = 'quiet', busy = false, version = 0;
        const active = openSheet(immediate?.title || 'Schedule an event', `${immediate ? `<section class="k-section"><p>${esc(immediate.detail)}</p><button type="button" class="k-btn glass lead tap" data-event-run${immediate.can ? '' : ' disabled'}>Run now</button><p class="k-muted" role="status" aria-live="polite" data-run-status${immediate.can ? ' hidden' : ''}>${esc(immediate.can ? '' : immediate.reason || 'A run cannot start right now.')}</p></section>` : ''}<form>${immediate ? '<h3 class="k-h3">Schedule for later</h3>' : ''}<div class="k-muted" data-system-facts role="status">Reading the saved plan and current guards…</div><div class="k-seg well" role="group" aria-label="When"><button type="button" data-event-when="quiet" aria-pressed="true">When quiet</button><button type="button" data-event-when="at" aria-pressed="false">At a time</button></div><label class="k-field" data-event-time hidden><span>Date and time · Chicago</span><input class="k-input" type="datetime-local" name="startAt" value="${chicagoTimeInput(Date.now() + 30 * 60000)}"></label>${immediate ? '' : '<ol class="k-muted"><li>Running turns and checks finish first.</li><li>Your saved action runs with the PC to itself.</li><li>Cleanup finishes, then company work resumes.</li></ol>'}<p role="status" data-system-error></p><button type="button" class="k-btn ghost tap" data-event-refresh hidden>Read the plan again</button><div class="k-actions"><button type="button" class="k-btn ghost tap" data-event-back>Cancel</button><button class="k-btn glass lead tap" type="submit" data-event-save disabled>Schedule</button></div></form>`, { onClose: () => { closed = true; ++version; if (editor === active)
                editor = null; if (!gone && trigger.isConnected)
                trigger.focus(); } });
        editor = active;
        const form = active.body.querySelector('form'), save = form.querySelector('[data-event-save]'), errorLine = form.querySelector('[data-system-error]');
        form.classList.add('k-eventeditor');
        for (const button of form.querySelectorAll('[data-event-when]'))
            button.classList.add('k-btn', 'tap');
        const run = active.body.querySelector('[data-event-run]'), runStatus = active.body.querySelector('[data-run-status]');
        if (run)
            run.onclick = async () => {
                if (busy || closed || gone)
                    return;
                const current = runNow(trigger);
                if (!current?.can) {
                    run.disabled = true;
                    runStatus.hidden = false;
                    runStatus.textContent = current?.reason || 'A run cannot start right now.';
                    return;
                }
                busy = true;
                run.disabled = true;
                save.disabled = true;
                const progress = message => { if (!closed && !gone) {
                    runStatus.hidden = false;
                    runStatus.textContent = message;
                } };
                progress('Starting the saved routine…');
                try {
                    await current.start(progress);
                    if (!closed && !gone)
                        active.close();
                }
                catch (error) {
                    progress(error.message || 'The run could not start. Try again.');
                }
                finally {
                    busy = false;
                    if (!closed && !gone) {
                        run.disabled = !runNow(trigger)?.can;
                        save.disabled = !facts || !!facts.pending || facts.canSave === false;
                    }
                }
            };
        const refresh = async () => {
            const mine = ++version;
            facts = null;
            save.disabled = true;
            errorLine.textContent = '';
            try {
                const selected = await selection(trigger);
                if (closed || gone || mine !== version)
                    return;
                const query = new URLSearchParams({ kind, ...(game ? { game } : {}), ...(selected.review ? { review: selected.review } : {}) });
                const result = await request('GET', `/api/company/events/action?${query}`);
                if (closed || gone || mine !== version)
                    return;
                facts = result;
                form.querySelector('[data-system-facts]').innerHTML = `${immediate ? '' : `<b>${esc(result.action.title)}</b>`}<ul>${result.action.facts.map(fact => `<li>${esc(fact)}</li>`).join('')}</ul>${result.pending ? '<p>One event at a time for now. <a href="/apps/company/now" data-link>Open Now</a></p>' : ''}`;
                form.querySelector('[data-system-selection]')?.remove();
                if (kind === 'screenshots')
                    form.querySelector('[data-system-facts]').insertAdjacentHTML('afterend', `<details data-system-selection><summary>Review ${result.action.files.length.toLocaleString('en-US')} screenshots</summary><ul class="k-ledger dense">${result.action.files.map(row => `<li><span class="k-ledger-label">${esc(row.id)}</span><span class="k-ledger-value">${row.bytes.toLocaleString('en-US')} bytes</span></li>`).join('')}</ul></details>`);
                form.querySelector('[data-event-refresh]').hidden = true;
                save.disabled = busy || !!result.pending || result.canSave === false;
                if (result.canSave === false)
                    errorLine.textContent = 'Schedule events from your live app.';
            }
            catch (error) {
                if (!closed && mine === version) {
                    errorLine.textContent = error.message;
                    form.querySelector('[data-event-refresh]').hidden = false;
                }
            }
        };
        const choose = value => {
            when = value;
            for (const button of form.querySelectorAll('[data-event-when]'))
                button.setAttribute('aria-pressed', String(button.dataset.eventWhen === when));
            form.querySelector('[data-event-time]').hidden = when === 'quiet';
        };
        form.onclick = event => {
            const choice = event.target.closest('[data-event-when]');
            if (choice)
                choose(choice.dataset.eventWhen);
            if (event.target.closest('[data-event-back]'))
                active.close();
            if (event.target.closest('[data-event-refresh]'))
                void refresh();
        };
        form.onkeydown = event => { if (event.target.closest('[data-event-when]') && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
            event.preventDefault();
            choose(event.key === 'Home' ? 'quiet' : event.key === 'End' ? 'at' : when === 'quiet' ? 'at' : 'quiet');
            form.querySelector(`[data-event-when="${when}"]`).focus();
        } };
        form.onsubmit = async (event) => {
            event.preventDefault();
            if (closed || gone || busy || !facts || facts.pending || facts.canSave === false)
                return;
            let startAt;
            try {
                startAt = when === 'at' ? chicagoStartAt(form.elements.startAt.value) : null;
            }
            catch (error) {
                errorLine.textContent = error.message;
                return;
            }
            busy = true;
            save.disabled = true;
            if (run)
                run.disabled = true;
            errorLine.textContent = '';
            try {
                const result = await request('POST', '/api/company/events/action', { kind, ...(game ? { game } : {}), ...(facts.action.review ? { review: facts.action.review } : {}), revision: facts.action.revision, ...(startAt ? { startAt } : {}) });
                if (!closed && !gone) {
                    await onChange();
                    active.close();
                    focusLine(result.event.id);
                    toast('Event scheduled');
                }
            }
            catch (error) {
                if (!closed) {
                    errorLine.textContent = error.message;
                    form.querySelector('[data-event-refresh]').hidden = false;
                }
            }
            finally {
                busy = false;
                if (!closed && !gone) {
                    save.disabled = !facts || !!facts.pending || facts.canSave === false;
                    if (run)
                        run.disabled = !runNow(trigger)?.can;
                }
            }
        };
        (run && !run.disabled ? run : form.querySelector('[data-event-when="quiet"]')).focus();
        void refresh();
    }
    const click = async (event) => {
        const trigger = event.target.closest('[data-schedule-kind]');
        if (trigger && !trigger.disabled)
            return schedule(trigger);
        const control = event.target.closest('[data-system-event]');
        if (!control || control.disabled || mutating)
            return;
        const state = reading(), current = [state?.current, ...(state?.recent || [])].find(row => row?.id === control.dataset.systemEvent);
        if (!current)
            return;
        if (control.dataset.systemAction === 'stop') {
            editor?.close();
            editor = confirmSystemEventStop(current, { request, openSheet, onChange, onClose: () => { editor = null; if (!gone)
                    focusLine(current.id); } });
            return;
        }
        if (control.dataset.systemAction !== 'cancel')
            return;
        mutating = true;
        control.disabled = true;
        const mine = ++generation;
        try {
            await request('POST', `/api/company/events/${encodeURIComponent(current.id)}/cancel`, {});
            if (!gone && mine === generation)
                await onChange();
        }
        catch (error) {
            if (!gone)
                toast(error.message, { tone: 'bad' });
        }
        finally {
            mutating = false;
            if (!gone) {
                control.disabled = false;
                focusLine(current.id);
            }
        }
    };
    root.addEventListener('click', click);
    return () => { gone = true; ++generation; editor?.close(); root.removeEventListener('click', click); };
}
