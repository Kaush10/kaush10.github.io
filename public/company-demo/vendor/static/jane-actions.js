import { api } from './api.js';
import { sheet, toast, esc } from './ui.js';
import { navigate } from './router.js';
import { pcIntent } from './jane-pc-intents.js';
import { reminderIntent } from './jane-reminder-intents.js';
import { eventIntent } from './jane-event-intents.js';
import { homeLightIntent } from './home-light-intents.js';
import { changesLetterIntent } from './jane-changes-intents.js';
export const actionCandidate = text => changesLetterIntent(text) || !!homeLightIntent(text) || !!pcIntent(text) || !!reminderIntent(text) || !!eventIntent(text) || /^(?:please\s+)?(?:open\s|go to\s|take me to\s|unpin\s|pin\s|mark\s.+\s(?:as\s+)?done[.!]?$|research\s|start research\s|(?:file|start|create)\s+(?:a\s+)?design request|(?:run|start)\s+.+\s+dail(?:y|ies)(?:\s+now)?[.!]?$)/i.test(String(text).trim());
export async function undoJaneAction(action) {
    const result = await api('POST', '/api/jane/actions/undo', { id: action.id });
    if (action.name === 'open')
        navigate(result.result.href);
    toast(result.result.summary);
    return result;
}
export async function handleJaneAction(question, { source = 'ask', conversation = null, onMatched = () => { }, present = null } = {}) {
    if (!actionCandidate(question))
        return { handled: false };
    const plan = await api('GET', '/api/jane/actions/plan?' + new URLSearchParams({ question, source,
        from: globalThis.companyDemoLocation.pathname + globalThis.companyDemoLocation.search, ...(conversation ? { conversation } : {}) }));
    if (!plan.handled)
        return plan;
    onMatched();
    if (source === 'jane' && plan.action?.name === 'pc_control' && plan.action.turnId && present) {
        present(plan.action);
        return { handled: true, accepted: true };
    }
    const undo = undoJaneAction;
    if (plan.action?.confirm === 'request') {
        try {
            const action = await api('POST', '/api/jane/actions/execute', { id: plan.action.id });
            navigate(action.result.href);
            toast(action.result.summary, action.result.undoable === false ? undefined : { label: 'Undo', run: () => undo(action).catch(e => toast(e.message, { tone: 'bad' })) });
            return { handled: true, done: true };
        }
        catch (error) {
            toast(error.message, { tone: 'bad' });
            return { handled: true, done: false };
        }
    }
    return new Promise(resolve => {
        let done = false;
        const a = plan.action;
        const modal = sheet(a?.label || 'Jane', a ? `<p${a.name === 'pc_control' ? ' class="pc-control-plan"' : ''}>${esc(a.detail)}</p><p class="k-muted">${esc(a.undoLabel)}</p>
      <button type="button" class="k-btn ${['pc_control', 'home_lights_control'].includes(a.name) ? 'soft' : 'primary'}" data-confirm>${esc(a.name === 'pc_control' ? 'Apply these changes' : a.name === 'home_lights_control' ? 'Send to Google' : a.label)}</button><p role="status" aria-live="polite" data-status></p>` :
            `<p>${esc(plan.reason)}</p>${(plan.choices || []).map(c => `<p><a class="k-btn ghost" href="${esc(c.href)}" data-link>${esc(c.label)}</a></p>`).join('')}`, { onClose: () => resolve({ handled: true, done }) });
        modal.body.addEventListener('click', async (e) => {
            const button = e.target.closest('[data-confirm], [data-undo]');
            if (!button)
                return;
            button.disabled = true;
            const status = modal.body.querySelector('[data-status]');
            status.textContent = button.hasAttribute('data-undo') ? 'Undoing…' : 'Working…';
            try {
                const result = button.hasAttribute('data-undo') ? await undo(a) : await api('POST', '/api/jane/actions/execute', { id: a.id, confirm: true });
                done = true;
                modal.body.innerHTML = `<p role="status">${esc(result.result.summary)}</p>
          ${result.state === 'done' && result.result.undoable !== false ? `<button type="button" class="k-btn" data-undo>Undo</button>` : ''}
          <a class="k-btn ghost" href="${esc(result.result.href)}" data-link>Open it</a><p role="status" aria-live="polite" data-status></p>`;
            }
            catch (error) {
                status.textContent = error.message;
                button.disabled = false;
            }
        });
    });
}
