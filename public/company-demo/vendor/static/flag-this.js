import { describeElement, recordFlagEvents, captureSpot } from './flag-capture.js';
import { onRoute } from './router.js';
const HOLD_KEY = 'kaushos.flag-hold';
export const holdEnabled = () => { try {
    return localStorage.getItem(HOLD_KEY) !== 'off';
}
catch {
    return true;
} };
export const setHold = on => { try {
    localStorage.setItem(HOLD_KEY, on ? 'on' : 'off');
}
catch { } };
const uuid = () => typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const n = Math.random() * 16 | 0; return (c === 'x' ? n : (n & 3 | 8)).toString(16); });
let installed = null;
function install() {
    let picking = null, timer = 0, press = null, suppressUntil = 0, refs = 0;
    const recorder = recordFlagEvents();
    const cue = document.createElement('div');
    cue.className = 'k-flag-cue';
    cue.dataset.flagUi = '';
    cue.hidden = true;
    cue.setAttribute('role', 'status');
    cue.innerHTML = '<span>Tap the thing that looks wrong</span><button class="k-btn sm glass" type="button">Cancel</button>';
    const target = document.createElement('div');
    target.className = 'k-flag-target';
    target.dataset.flagUi = '';
    target.hidden = true;
    document.body.append(cue, target);
    const stopPick = (spot = null) => { const done = picking; picking = null; cue.hidden = true; target.hidden = true; done?.(spot); };
    cue.querySelector('button').onclick = () => stopPick(null);
    function showTarget(el) { const r = el.getBoundingClientRect(); Object.assign(target.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` }); target.hidden = false; }
    function spot(el, point) {
        if (!(el instanceof Element) || el.closest('[data-flag-ui]') || el.matches('input[type=password],input[autocomplete=one-time-code]'))
            return null;
        const v = window.visualViewport;
        return { report: { id: uuid(), route: globalThis.companyDemoLocation.pathname + globalThis.companyDemoLocation.search + globalThis.companyDemoLocation.hash, element: describeElement(el),
                viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio || 1, visual: v && { width: v.width, height: v.height, top: v.offsetTop, scale: v.scale } }, events: recorder.read() },
            captured: captureSpot(el, point),
            seen: String(el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 60) };
    }
    const pick = () => new Promise(resolve => { stopPick(null); picking = resolve; cue.hidden = false; });
    const move = e => {
        if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 9) {
            clearTimeout(timer);
            press = null;
        }
        if (picking && e.target instanceof Element && !e.target.closest('[data-flag-ui]'))
            showTarget(e.target);
    };
    const down = e => {
        if (e.button > 0 || !(e.target instanceof Element) || e.target.closest('[data-flag-ui]'))
            return;
        if (picking || !holdEnabled() || !owner.onHold || e.target.closest('[data-own-hold]'))
            return;
        press = { el: e.target, x: e.clientX, y: e.clientY };
        timer = setTimeout(() => { if (!press)
            return; const p = press; press = null; const s = spot(p.el, { x: p.x, y: p.y }); if (!s)
            return; suppressUntil = performance.now() + 1200; owner.onHold(s); }, 550);
    };
    const clear = () => { clearTimeout(timer); press = null; };
    const click = e => {
        if (e.target.closest?.('[data-flag-ui]'))
            return;
        if (picking) {
            e.preventDefault();
            e.stopImmediatePropagation();
            const s = spot(e.target, { x: e.clientX, y: e.clientY });
            if (s)
                stopPick(s);
        }
        else if (performance.now() < suppressUntil) {
            e.preventDefault();
            e.stopImmediatePropagation();
        }
    };
    const key = e => {
        if (!picking)
            return;
        if (e.key === 'Escape') {
            e.preventDefault();
            stopPick(null);
        }
        else if (e.key === 'Enter' && document.activeElement instanceof Element) {
            e.preventDefault();
            e.stopImmediatePropagation();
            const s = spot(document.activeElement);
            if (s)
                stopPick(s);
        }
    };
    const context = e => { if (performance.now() < suppressUntil || picking)
        e.preventDefault(); };
    const LISTEN = [['pointerdown', down], ['pointermove', move], ['pointerup', clear], ['pointercancel', clear], ['scroll', clear], ['click', click], ['contextmenu', context], ['keydown', key]];
    for (const [name, fn] of LISTEN)
        document.addEventListener(name, fn, true);
    const off = onRoute(() => { clear(); stopPick(null); });
    const owner = { pick, onHold: null, retain: () => refs++, release: () => { if (--refs > 0)
            return; clear(); stopPick(null); off(); recorder.stop(); cue.remove(); target.remove(); for (const [name, fn] of LISTEN)
            document.removeEventListener(name, fn, true); installed = null; } };
    return owner;
}
export function wireSpots(onHold) {
    installed ||= install();
    const owner = installed;
    owner.retain();
    owner.onHold = onHold;
    return () => owner.release();
}
export const pickSpot = () => installed ? installed.pick() : Promise.resolve(null);
