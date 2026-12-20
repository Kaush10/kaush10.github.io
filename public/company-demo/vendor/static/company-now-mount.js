import { heartbeatHtml } from './company-heartbeat.js';
import { stableHTML } from './stable-html.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const hour = ms => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric' });
const day = ms => new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const BACK = new Set(['rolled back', 'failed', 'phone check failed']);
const panelHtml = ({ title, right = '', wide = false, body }, key) => `<div class="k-popout${wide ? ' wide' : ''}" role="dialog" aria-label="${esc(title)}" tabindex="-1" data-pop-panel="${esc(key)}"><div class="k-popout-head"><b>${esc(title)}</b>${right ? `<small>${esc(right)}</small>` : ''}</div><div data-pop-body>${body}</div></div>`;
export function mountNowPops(host, model) {
    let open = '', key = null;
    const panel = () => host.querySelector(':scope > [data-pop-panel]');
    const close = () => { panel()?.remove(); key?.setAttribute?.('aria-expanded', 'false'); open = ''; key = null; };
    const show = (name, from) => {
        close();
        const words = model(name);
        if (!words)
            return;
        host.insertAdjacentHTML('beforeend', panelHtml(words, name));
        const p = panel(), box = host.getBoundingClientRect(), k = from.getBoundingClientRect(), w = p.offsetWidth;
        const left = Math.max(8, Math.min(k.left - box.left + k.width / 2 - w / 2, box.width - w - 8));
        p.style.setProperty('--pop-x', `${left}px`);
        p.style.setProperty('--pop-y', `${k.bottom - box.top + 6}px`);
        p.style.setProperty('--from', `${k.left - box.left + k.width / 2 - left}px`);
        open = name;
        key = from;
        from.setAttribute?.('aria-expanded', 'true');
        p.focus({ preventScroll: true });
    };
    const click = e => {
        const k = e.target.closest('[data-pop]');
        if (k) {
            e.preventDefault();
            if (open === k.dataset.pop)
                close();
            else
                show(k.dataset.pop, k);
            return;
        }
        if (open && !e.target.closest('[data-pop-panel]'))
            close();
    };
    const keydown = e => { if (e.key === 'Escape' && open) {
        e.preventDefault();
        const k = key;
        close();
        k?.focus?.();
    } };
    host.addEventListener('click', click);
    host.addEventListener('keydown', keydown);
    return { show, close, get kind() { return open; },
        update() { if (!open)
            return; if (!key?.isConnected)
            key = host.querySelector(`[data-pop="${CSS.escape(open)}"]`) || key; const words = model(open), body = panel()?.querySelector('[data-pop-body]'); if (!words || !body)
            return close(); stableHTML(body, words.body); },
        off() { host.removeEventListener('click', click); host.removeEventListener('keydown', keydown); close(); } };
}
export function mountPulse(body, { readOlder, chartReader, pops }) {
    let track = null, head = null, figure = null, hours = 6, hb = null, older = null, crew = 1, now = Date.now(), more = true, reading = false, drag = null, drawn = '';
    let pinned = true, placed = null, sized = null;
    const place = left => { track.scrollLeft = left; placed = track.scrollLeft; };
    const pin = () => { if (track && pinned)
        place(track.scrollWidth); };
    const all = () => {
        if (!older?.busy.length)
            return hb;
        const gap = Math.max(0, Math.round((hb.from - older.to) / hb.step)), keep = older.to <= hb.from ? older.busy : older.busy.slice(0, Math.round((hb.from - older.from) / hb.step));
        return { ...hb, from: older.from, busy: [...keep, ...new Array(gap).fill(0), ...hb.busy], ships: [...older.ships.filter(s => s.at < hb.from), ...(hb.ships || [])] };
    };
    const axis = view => {
        const span = view.to - view.from, x = ms => (ms - view.from) / span * 100, every = hours === 6 ? 2 : 6, start = new Date(view.from);
        start.setMinutes(0, 0, 0);
        const marks = [];
        for (let t = start.getTime(); t < now - every * 12e5; t += 36e5) {
            const at = new Date(t);
            if (t >= view.from && at.getHours() % every === 0)
                marks.push(`<span${at.getHours() ? '' : ' class="nw-midnight"'} style="--k-at:${x(t).toFixed(3)}%">${at.getHours() ? hour(t) : day(t)}</span>`);
        }
        figure.querySelector('.k-heartbeat-axis').innerHTML = `${marks.join('')}<span class="now" style="--k-at:${x(now).toFixed(3)}%">Now</span>`;
    };
    const say = () => {
        const view = all();
        if (!view || !track)
            return;
        const span = view.to - view.from, w = track.scrollWidth || 1, a = view.from + track.scrollLeft / w * span, b = Math.min(now, view.from + (track.scrollLeft + track.clientWidth) / w * span);
        const seen = (view.ships || []).filter(s => s.at >= a && s.at <= b), atNow = track.scrollLeft + track.clientWidth >= track.scrollWidth - 8;
        const place = atNow ? `Last ${Math.max(1, Math.round((now - a) / 36e5))} h` : day(a) === day(b) ? `${day(a)}, ${hour(a)} to ${hour(b)}` : `${day(a)} ${hour(a)} to ${day(b)} ${hour(b)}`;
        head.querySelector('[data-pulse-say]').textContent = `${place} · ${seen.filter(s => s.outcome === 'shipped').length} shipped · ${seen.filter(s => BACK.has(s.outcome)).length} came back`;
        head.querySelector('[data-pulse-now]').hidden = atNow;
    };
    const fetchOlder = async () => {
        if (reading || !more || !hb)
            return;
        reading = true;
        try {
            const got = await readOlder(older?.from ?? hb.from);
            more = !!got?.more;
            if (got?.busy?.length) {
                older = older ? { ...older, from: got.from, busy: [...got.busy, ...older.busy], ships: [...got.ships, ...older.ships] } : got;
                paint({ keep: true });
            }
        }
        catch {
            more = false;
        }
        finally {
            reading = false;
        }
    };
    const paint = ({ keep = true } = {}) => {
        const view = all(), key = `${view.from}:${view.busy.length}:${view.busy.at(-1)}:${(view.ships || []).length}:${hours}`;
        if (key === drawn)
            return say();
        drawn = key;
        const fromEnd = keep && !pinned && track.scrollWidth ? track.scrollWidth - track.scrollLeft : 0;
        track.innerHTML = heartbeatHtml(view, { crew, now, chartReader });
        figure = track.querySelector('.k-heartbeat');
        figure.style.setProperty('--k-strip', `${(view.to - view.from) / (hours * 36e5) * 100}%`);
        axis(view);
        if (fromEnd)
            place(track.scrollWidth - fromEnd);
        else
            pin();
        say();
    };
    const onClick = e => {
        const r = e.target.closest('[data-pulse-range]');
        if (r) {
            hours = +r.dataset.pulseRange;
            head.querySelectorAll('[data-pulse-range]').forEach(b => b.setAttribute('aria-pressed', String(b === r)));
            pinned = true;
            paint({ keep: false });
        }
        if (e.target.closest('[data-pulse-now]')) {
            pinned = true;
            track.scrollTo({ left: track.scrollWidth, behavior: 'smooth' });
        }
    };
    const down = e => { if (e.pointerType === 'mouse' && e.button === 0) {
        drag = { x: e.clientX, left: track.scrollLeft, moved: false };
        track.setPointerCapture(e.pointerId);
    } };
    const move = e => { if (!drag)
        return; const dx = e.clientX - drag.x; drag.moved ||= Math.abs(dx) > 4; track.scrollLeft = drag.left - dx; };
    const up = e => {
        const moved = drag?.moved;
        drag = null;
        if (moved)
            return;
        const dots = [...track.querySelectorAll('.k-heartbeat-ship')], near = dots.map((el, i) => [Math.abs(el.getBoundingClientRect().left - e.clientX), i]).sort((a, b) => a[0] - b[0])[0];
        const line = track.querySelector('.k-heartbeat-ships')?.getBoundingClientRect();
        if (near && near[0] < 10 && line && e.clientY > line.top - 8)
            pops.show(`ship:${near[1]}`, dots[near[1]]);
    };
    const scroll = () => {
        if (placed === null || Math.abs(track.scrollLeft - placed) > 1) {
            placed = null;
            if (track.scrollWidth > track.clientWidth)
                pinned = track.scrollLeft + track.clientWidth >= track.scrollWidth - 8;
        }
        say();
        if (track.scrollLeft < track.clientWidth)
            fetchOlder();
    };
    const back = () => { if (document.visibilityState === 'visible') {
        pinned = true;
        pin();
        say();
    } };
    const key = e => { const step = { ArrowLeft: -120, ArrowRight: 120 }[e.key]; if (step) {
        e.preventDefault();
        track.scrollLeft += step;
    } };
    const wire = () => {
        const next = body.querySelector('[data-pulse-track]');
        if (next === track)
            return;
        track = next;
        head = body.querySelector('[data-pulse-head]');
        drawn = '';
        if (!track)
            return;
        head.innerHTML = `<h2>Heartbeat</h2><small data-pulse-say></small><span class="k-spacer"></span><button type="button" class="nw-key" data-pulse-now hidden>Back to now</button><span class="k-seg well" role="group" aria-label="Show"><button type="button" data-pulse-range="6" aria-pressed="${hours === 6}">6 hours</button><button type="button" data-pulse-range="24" aria-pressed="${hours === 24}">Day</button></span>`;
        head.addEventListener('click', onClick);
        track.addEventListener('pointerdown', down);
        track.addEventListener('pointermove', move);
        track.addEventListener('pointerup', up);
        track.addEventListener('scroll', scroll, { passive: true });
        track.addEventListener('keydown', key);
        sized?.disconnect();
        sized = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { pin(); say(); }) : null;
        sized?.observe(track);
        document.addEventListener('visibilitychange', back);
        window.addEventListener('pageshow', back);
    };
    return {
        update(next, { crew: seats = 1, now: at = Date.now() } = {}) { wire(); if (!track || !next)
            return; hb = next; crew = seats; now = at; paint(); if (!older)
            fetchOlder(); },
        get history() { return all(); },
    };
}
