import { HAPTIC_GRAMMAR, HAPTIC_COMPONENTS, HAPTIC_QUIET_ROWS } from './haptic-grammar.js';
export function hapticAction(target) {
    const explicit = target.closest?.('[data-haptic-action]');
    if (explicit) {
        const el = explicit.matches('form') ? target.closest('button[type="submit"], input[type="submit"]') : explicit;
        if (el)
            return HAPTIC_GRAMMAR[explicit.dataset.hapticAction] ? { action: explicit.dataset.hapticAction, el } : null;
    }
    for (const binding of HAPTIC_COMPONENTS) {
        const el = target.closest?.(binding.selector);
        if (el?.matches('label')) {
            const input = el.control;
            if (!input || !['radio', 'checkbox'].includes(input.type) || input.closest('.k-switch'))
                continue;
            return { action: input.type === 'radio' ? 'selection' : 'toggle', el };
        }
        if (el)
            return { action: binding.action, el };
    }
    return null;
}
export function canCommit(el, action) {
    if (el.matches?.('[data-send]') && (el.classList.contains('stop') || el.classList.contains('is-stop') || el.dataset.mode === 'stop' || el.hasAttribute('data-stop-target')))
        return false;
    const commit = ['send', 'save', 'approve', 'ship', 'decline'].includes(action);
    if (!commit && !el.matches?.('button[type="submit"], button:not([type]), input[type="submit"]'))
        return true;
    const form = el.form || el.closest('form');
    if (form?.matches(':invalid'))
        return false;
    if (action === 'send' && form?.matches('.k-composer, .inbox-compose, .cw-reply, .aj-follow')) {
        const text = form.querySelector('textarea, input[type="text"], input:not([type])');
        const attachments = form.closest('footer')?.querySelector('[data-attachment], .k-attach-item, .ca-attach-item, .k-file-chip, .jc-att, .ca-stage');
        if (text && !text.value.trim() && !attachments)
            return false;
    }
    return true;
}
const unavailable = el => el.disabled || el.control?.disabled || el.closest('[disabled], [aria-disabled="true"], [inert], [data-haptic-action="none"], [data-haptic-trigger], [data-grip], [data-queue-handle], [data-gs-handle], [data-drag-handle], [draggable="true"]');
const container = el => el.matches('summary') ? el.parentElement?.parentElement : el.parentElement;
export function installNativeHaptics(doc) {
    const win = doc.defaultView, controls = new Map(), hits = new WeakMap(), switches = new Set();
    let tick = null;
    const tickSwitch = () => {
        if (tick?.isConnected)
            return tick;
        tick = doc.createElement('input');
        tick.type = 'checkbox';
        tick.setAttribute('switch', '');
        tick.id = 'k-haptic-tick';
        tick.setAttribute('data-haptic-trigger', '');
        tick.setAttribute('aria-hidden', 'true');
        tick.tabIndex = -1;
        tick.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;margin:0;opacity:.001;pointer-events:none;';
        doc.body.append(tick);
        return tick;
    };
    const selector = HAPTIC_COMPONENTS.map(rule => rule.selector).concat('[data-haptic-action]', '[data-haptic-action] button[type="submit"]').join(',');
    let queued = false, stopped = false;
    let frame = null;
    const schedule = () => {
        if (queued || stopped)
            return;
        queued = true;
        frame = win.requestAnimationFrame(() => { frame = null; queued = false; if (!stopped)
            refresh(); });
    };
    const sizes = new win.ResizeObserver(schedule);
    function refresh() {
        for (const [el, hit] of controls)
            if (!el.isConnected || hit.parentElement !== container(el)) {
                hit.remove();
                sizes.unobserve(el);
                controls.delete(el);
            }
        for (const input of switches)
            if (!input.isConnected || input.closest(HAPTIC_QUIET_ROWS) || unavailable(input)) {
                input.removeAttribute('switch');
                switches.delete(input);
            }
        const elements = [...doc.querySelectorAll(selector)], parents = new Map(), measure = [];
        for (const el of elements) {
            const parent = container(el);
            if (parent && !parents.has(parent))
                parents.set(parent, win.getComputedStyle(parent).position);
        }
        for (const el of elements) {
            if (el.hasAttribute('data-haptic-trigger') || el.matches('form, input, select, textarea')) {
                if (el.matches('input[type="checkbox"]') && el.closest('.k-switch') && !el.closest(HAPTIC_QUIET_ROWS) && !el.hasAttribute('switch') && !unavailable(el)) {
                    el.setAttribute('switch', '');
                    switches.add(el);
                }
                continue;
            }
            const item = hapticAction(el);
            const viaLabel = item && HAPTIC_GRAMMAR[item.action]?.via === 'label';
            if (!item || item.el !== el || !(viaLabel || el.matches('button, a, summary, label, [role="button"], [role="menuitem"], [role="option"], [role="radio"], [role="tab"], [role="menuitemradio"], [role="menuitemcheckbox"]')))
                continue;
            const { action } = item;
            const arm = HAPTIC_GRAMMAR[action]?.ticks > 0 && action !== 'toggle' && (viaLabel || !el.closest(HAPTIC_QUIET_ROWS)) && !unavailable(el) && canCommit(el, action);
            let hit = controls.get(el);
            if (hit && (hit.tagName === 'LABEL') !== viaLabel) {
                hit.remove();
                hits.delete(hit);
                controls.delete(el);
                sizes.unobserve(el);
                hit = null;
            }
            if (!hit && !arm)
                continue;
            if (!hit && viaLabel) {
                hit = doc.createElement('label');
                hit.htmlFor = tickSwitch().id;
                hit.setAttribute('data-haptic-trigger', '');
                hit.setAttribute('aria-hidden', 'true');
                hit.style.cssText = 'position:absolute;display:block;opacity:0;margin:0;cursor:inherit;z-index:2;-webkit-user-select:none;user-select:none;';
                const parent = container(el);
                if (!parent)
                    continue;
                if (parents.get(parent) === 'static')
                    parent.style.position = 'relative';
                hit.kHapticTarget = el;
                if (el.matches('summary'))
                    el.parentElement.after(hit);
                else
                    el.after(hit);
                controls.set(el, hit);
                hits.set(hit, el);
                sizes.observe(el);
            }
            if (!hit) {
                hit = doc.createElement('input');
                hit.type = 'checkbox';
                hit.setAttribute('switch', '');
                hit.setAttribute('data-haptic-trigger', '');
                hit.setAttribute('aria-hidden', 'true');
                hit.tabIndex = -1;
                hit.style.cssText = 'position:absolute;opacity:0;margin:0;min-width:0;min-height:0;cursor:inherit;z-index:2;';
                const parent = container(el);
                if (!parent)
                    continue;
                if (parents.get(parent) === 'static')
                    parent.style.position = 'relative';
                hit.kHapticTarget = el;
                if (el.matches('summary'))
                    el.parentElement.after(hit);
                else
                    el.after(hit);
                controls.set(el, hit);
                hits.set(hit, el);
                sizes.observe(el);
            }
            if (hit.tagName !== 'LABEL' && hit.disabled === arm)
                hit.disabled = !arm;
            measure.push({ el, hit, arm });
        }
        const placements = [];
        for (const { el, hit, arm } of measure) {
            const box = el.getBoundingClientRect(), parent = hit.offsetParent;
            if (!parent)
                continue;
            const origin = parent.getBoundingClientRect();
            const values = { left: box.left - origin.left - parent.clientLeft + parent.scrollLeft,
                top: box.top - origin.top - parent.clientTop + parent.scrollTop, width: box.width, height: box.height };
            const pointer = arm && box.width > 0 && box.height > 0 ? 'auto' : 'none';
            let depth = 0;
            for (let up = el.parentElement; up; up = up.parentElement)
                if (controls.has(up))
                    depth++;
            placements.push({ hit, values, pointer, z: String(2 + depth) });
        }
        for (const { hit, values, pointer, z } of placements) {
            for (const [key, value] of Object.entries(values)) {
                const px = value + 'px';
                if (hit.style[key] !== px)
                    hit.style[key] = px;
            }
            if (hit.style.zIndex !== z)
                hit.style.zIndex = z;
            if (hit.style.pointerEvents !== pointer)
                hit.style.pointerEvents = pointer;
        }
    }
    const native = event => {
        if (tick && event.target === tick) {
            event.stopImmediatePropagation();
            return;
        }
        const el = hits.get(event.target);
        if (!el) {
            if (event.type === 'input' || event.type === 'change' || event.type === 'click')
                schedule();
            return;
        }
        event.stopImmediatePropagation();
        if (event.type.startsWith('pointer')) {
            if (!el.dispatchEvent(new win.PointerEvent(event.type, event)))
                event.preventDefault();
            return;
        }
        if (event.type === 'mousedown')
            event.preventDefault();
        if (event.type !== 'click' || !event.isTrusted)
            return;
        queueMicrotask(() => { if (el.isConnected && !unavailable(el))
            el.click(); schedule(); });
    };
    const observer = new win.MutationObserver(records => {
        if (records.some(record => !hits.has(record.target) && (record.type !== 'childList' ||
            [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType === 1 && !hits.has(node)))))
            schedule();
    });
    observer.observe(doc.documentElement, { subtree: true, childList: true, attributes: true,
        attributeFilter: ['class', 'role', 'disabled', 'inert', 'open', 'aria-disabled', 'aria-expanded', 'aria-pressed', 'aria-selected', 'aria-checked', 'aria-current', 'data-haptic-action', 'data-mode', 'data-stop-target'] });
    const events = ['click', 'input', 'change', 'mousedown', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel'];
    for (const type of events)
        doc.addEventListener(type, native, true);
    for (const type of ['transitionend', 'animationend'])
        doc.addEventListener(type, schedule, true);
    win.addEventListener('resize', schedule);
    doc.addEventListener('scroll', schedule, true);
    refresh();
    const stop = () => {
        stopped = true;
        observer.disconnect();
        sizes.disconnect();
        if (frame !== null)
            win.cancelAnimationFrame(frame);
        frame = null;
        queued = false;
        for (const type of events)
            doc.removeEventListener(type, native, true);
        for (const type of ['transitionend', 'animationend'])
            doc.removeEventListener(type, schedule, true);
        win.removeEventListener('resize', schedule);
        doc.removeEventListener('scroll', schedule, true);
        for (const hit of controls.values())
            hit.remove();
        tick?.remove();
        for (const input of switches)
            input.removeAttribute('switch');
    };
    return stop;
}
