import { stableHTML } from './stable-html.js';
import { fold, pop } from './motion.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export function taskPlanHtml(plan, { open = false, unavailable = false, icons = {} } = {}) {
    if (!plan?.active || !plan.steps?.length || plan.currentIndex < 0)
        return '';
    const summary = `${unavailable ? 'Last copy · ' : ''}${plan.steps[plan.currentIndex].text}`;
    const labels = { completed: 'Complete', pending: 'Pending', running: 'Current step', unknown: 'Status unknown' };
    return `<div class="k-task-plan-head"><button type="button" data-plan-toggle aria-expanded="${open}" aria-label="${open ? 'Hide' : 'Show'} task plan">
    ${icons.plan || ''}<b>Tasks</b><span class="k-task-plan-summary">${esc(summary)}</span>
    <span class="k-task-plan-count k-num">${plan.completed}/${plan.total}</span>${plan.total > 1 && plan.total <= 10 ? `<span class="k-task-plan-meter" aria-hidden="true">${plan.steps.map(step => `<i data-state="${step.status}"></i>`).join('')}</span>` : ''}</button><button type="button" class="k-icon-btn sm k-plan-fold" data-plan-toggle aria-expanded="${open}" aria-label="${open ? 'Hide' : 'Show'} task plan">${icons.chevronDown || ''}</button></div>
    <div class="k-task-plan-body"${open ? '' : ' hidden'}>
      <ol aria-label="Reported task steps">${plan.steps.map((step, index) => `<li data-plan-step="${esc(step.id)}" data-state="${step.status}"${plan.currentIndex === index ? ' aria-current="step"' : ''}><span class="k-task-plan-state" aria-label="${labels[step.status]}">${step.status === 'completed' ? icons.check || '' : '<i></i>'}</span><span>${esc(step.text)}</span></li>`).join('')}</ol>
    </div>`;
}
export function mountTaskPlan(root, { personId, icons = {} } = {}) {
    const key = `company.plan.open:${personId}`;
    let open = false, gone = false, last = null, settings = {}, thread = null, drawn = false, leaving = false;
    try {
        open = localStorage.getItem(key) === 'yes';
    }
    catch { }
    const clear = () => { root.replaceChildren(); root._viewHTML = null; };
    function draw(plan, options = {}) {
        if (gone)
            return;
        if (options.threadId !== thread) {
            last = null;
            thread = options.threadId;
            drawn = false;
        }
        settings = options;
        if (!options.unavailable)
            last = plan;
        const empty = options.supported === false || !last?.active || !last.steps?.length || last.currentIndex < 0;
        if (empty) {
            last = null;
            const out = !root.hidden && drawn ? fold(root, false) : null;
            leaving = !!out;
            if (out)
                out.finished.then(() => { if (!last) {
                    leaving = false;
                    clear();
                } }, () => { });
            else {
                root.hidden = true;
                clear();
            }
            drawn = true;
            return;
        }
        const states = new Map([...root.querySelectorAll?.('[data-plan-step]') || []].map(li => [li.dataset.planStep, li.dataset.state]));
        const summary = root.querySelector('.k-task-plan-summary')?.textContent;
        const body = root.querySelector('.k-task-plan-body'), scroll = body?.scrollTop || 0;
        const arriving = root.hidden || leaving;
        leaving = false;
        stableHTML(root, taskPlanHtml(last, { ...options, open, icons }));
        const nextBody = root.querySelector('.k-task-plan-body');
        if (nextBody)
            nextBody.scrollTop = scroll;
        if (arriving) {
            if (drawn)
                fold(root, true);
            else
                root.hidden = false;
        }
        else if (drawn) {
            for (const li of root.querySelectorAll?.('[data-plan-step]') || []) {
                const was = states.get(li.dataset.planStep);
                if (was && was !== li.dataset.state)
                    pop(li.querySelector('.k-task-plan-state'));
            }
            const now = root.querySelector('.k-task-plan-summary');
            if (summary != null && now && now.textContent !== summary)
                pop(now, { scale: 1, rise: 6 });
        }
        drawn = true;
    }
    const setOpen = next => {
        open = next;
        try {
            localStorage.setItem(key, open ? 'yes' : 'no');
        }
        catch { }
        const body = root.querySelector('.k-task-plan-body');
        root.querySelectorAll('[data-plan-toggle]').forEach(button => button.setAttribute('aria-expanded', String(open)));
        if (open) {
            fold(body, true);
            draw(last, settings);
            return;
        }
        const closing = fold(body, false);
        if (closing)
            closing.finished.then(() => { if (!open)
                draw(last, settings); }, () => { });
        else
            draw(last, settings);
    };
    const toggle = event => {
        if (!event.target.closest('[data-plan-toggle]'))
            return;
        setOpen(!open);
    };
    const escape = event => {
        if (event.key !== 'Escape' || !open)
            return;
        event.preventDefault();
        setOpen(false);
        root.querySelector('[data-plan-toggle]')?.focus({ preventScroll: true });
    };
    root.addEventListener('click', toggle);
    root.addEventListener('keydown', escape);
    return { draw, dispose() { gone = true; root.removeEventListener('click', toggle); root.removeEventListener('keydown', escape); } };
}
