import { stableHTML } from './stable-html.js';
import { reducedMotion, eachFrame } from './motion.js';
import { watchScrims } from './frame-marks.js';
export const TUNE = {
    speed: 0.82,
    enter: { k: 300, c: 32 },
    slide: { k: 340, c: 34 },
    exit: { k: 300, c: 34 },
    defocus: { k: 900, c: 60 },
    focusSeconds: 0.24,
    focusBlur: 3.5,
    defocusBlur: 7,
    softBlur: 7,
    glassBlur: 10,
    bloom: 0.42, bloomBlur: 11,
    follow: { k: 170, c: 24 },
    drag: 0.55,
    lossGain: 2.2,
    disturb: 1,
    passBlur: 5,
    loseFocus: { k: 700, c: 52 },
    refocus: { k: 220, c: 30 },
    grain: 0.0525,
};
const spring = (x, { k, c }) => ({ x, v: 0, t: x, k, c });
const retune = (s, { k, c }) => Object.assign(s, { k, c });
function step(s, dt, drive = 0) { const a = -s.k * (s.x - s.t) - s.c * (s.v - drive); s.v += a * dt; s.x += s.v * dt; }
const settled = (s, eps) => Math.abs(s.x - s.t) < eps && Math.abs(s.v) < eps * 10;
const clamp01 = (n) => Math.max(0, Math.min(1, n));
export const easeInOut = (u) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(u));
export function glassFor(rect, pad, { first, last }, { reachX, reachY, scale, shift }) {
    const inset = pad * scale + shift + reachX, contentRight = (rect.w - pad) * scale + shift;
    const top = rect.y - (first ? 0 : reachY), bottom = rect.y + rect.h + (last ? 0 : reachY);
    return { x: rect.x - reachX, w: reachX + contentRight + inset, y: top, h: bottom - top };
}
export function containGlass(glass, width) {
    const x = Math.max(0, Math.min(glass.x, width));
    return { ...glass, x, w: Math.max(0, Math.min(glass.w, width - x)) };
}
export const beside = (frameW, left, width, marginRight) => Math.max(0, frameW - left - width - marginRight);
export const covers = (top, bottom, rect, margin = 12) => bottom > rect.y + margin && top < rect.y + rect.h - margin;
export const cutBand = (y0, y1, out = 40) => `polygon(-${out}px -${out}px, calc(100% + ${out}px) -${out}px, calc(100% + ${out}px) ${y0.toFixed(1)}px, -${out}px ${y0.toFixed(1)}px, -${out}px ${y1.toFixed(1)}px, calc(100% + ${out}px) ${y1.toFixed(1)}px, calc(100% + ${out}px) calc(100% + ${out}px), -${out}px calc(100% + ${out}px))`;
export function glassLens(scroller, { row = '.ca-row', key = (el) => el.dataset.id, parts = [':scope > *'], tune = TUNE, offset = null, item = 'li', compact = false, stage = false, floating = false } = {}) {
    const glass = make('k-lens-glass'), lens = make('k-lens'), lensIn = make('k-lens-in'), grain = make('k-lens-grain');
    lens.append(lensIn, grain);
    const overlay = floating && typeof glass.showPopover === 'function' ? make('k-lens-overlay') : null;
    if (overlay) {
        overlay.setAttribute('popover', 'manual');
        overlay.append(glass, lens);
        watchScrims();
    }
    scroller.classList.add('k-lens-host');
    const addedCompact = compact && !scroller.classList.contains('compact');
    if (compact)
        scroller.classList.add('compact');
    const addedStage = stage && !scroller.classList.contains('stage');
    if (stage)
        scroller.classList.add('stage');
    scroller.style.setProperty('--k-lens-grain-op', tune.grain);
    const G = { y: spring(0, tune.slide), h: spring(0, tune.slide), p: spring(0, tune.enter) };
    const rows = new Map();
    const L = spring(0, tune.refocus);
    const passing = new Map();
    let win = { top: 0, bottom: Infinity, y: 0 };
    let chosen = null, want = null, x = 0, w = 0, running = false, last = 0, tokens = null, prevY = null, rowV = 0, chasing = false, following = false, pinned = false;
    function make(cls) { const el = document.createElement('div'); el.className = cls; el.setAttribute('aria-hidden', 'true'); el.setAttribute('data-k-keep', ''); return el; }
    function attach() {
        if (overlay) {
            if (!overlay.isConnected)
                scroller.append(overlay);
            if (!overlay.matches(':popover-open'))
                overlay.showPopover();
            locate();
        }
        else {
            if (!glass.isConnected)
                scroller.prepend(glass);
            if (!lens.isConnected)
                scroller.append(lens);
        }
    }
    let locateFrame = 0;
    function locate() {
        if (!overlay?.isConnected)
            return;
        const r = scroller.getBoundingClientRect();
        overlay.style.setProperty('--k-lens-origin-x', `${r.left + scroller.clientLeft - scroller.scrollLeft}px`);
        overlay.style.setProperty('--k-lens-origin-y', `${r.top + scroller.clientTop - scroller.scrollTop}px`);
        const reach = tokens?.reachY || 0;
        let top = Math.max(0, r.top - reach), bottom = Math.min(innerHeight, r.bottom + reach);
        for (let parent = scroller.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
            if (!/^(auto|scroll|hidden|clip)$/.test(getComputedStyle(parent).overflowY))
                continue;
            const box = parent.getBoundingClientRect(), edge = box.top + parent.clientTop;
            top = Math.max(top, edge);
            bottom = Math.min(bottom, edge + parent.clientHeight);
        }
        win = { top, bottom, y: r.top + scroller.clientTop - scroller.scrollTop };
        windowed();
    }
    function windowed() {
        if (!overlay)
            return;
        const at = win.y + G.y.x, top = win.top - at, under = at + G.h.x - win.bottom;
        const cut = top > 0 || under > 0 ? `inset(${top > 0 ? top.toFixed(1) : -80}px -80px ${under > 0 ? under.toFixed(1) : -80}px -80px)` : null;
        for (const e of [glass, lens])
            put(e, 'clip-path', cut);
    }
    const moved = () => { if (!locateFrame)
        locateFrame = requestAnimationFrame(() => { locateFrame = 0; locate(); }); };
    if (overlay) {
        document.addEventListener('scroll', moved, true);
        globalThis.addEventListener('resize', moved);
    }
    let memo = null, offs = new WeakMap(), lays = new WeakMap(), pads = new WeakMap(), wrote = new WeakMap(), spans = new WeakMap(), span = 800;
    const put = (el, prop, val) => { let m = wrote.get(el); if (!m)
        wrote.set(el, (m = new Map())); if (m.get(prop) === val)
        return; m.set(prop, val); if (val == null)
        el.style.removeProperty(prop);
    else
        el.style.setProperty(prop, val); };
    const rowElements = () => memo ? (memo.rows ??= [...scroller.querySelectorAll(row)]) : [...scroller.querySelectorAll(row)];
    const find = (k) => {
        if (memo) {
            memo.index ??= new Map(rowElements().map((el) => [key(el), el]));
            return memo.index.get(k) || null;
        }
        return rowElements().find((el) => key(el) === k) || null;
    };
    const partOff = (p, el) => { let o = offs.get(p); if (o == null) {
        o = rectOf(p).y - rectOf(el).y;
        offs.set(p, o);
    } return o; };
    function readTokens() {
        const cs = getComputedStyle(scroller), n = (v) => parseFloat(cs.getPropertyValue(v)) || 0;
        tokens = { reachX: n('--k-lens-reach-x'), reachY: n('--k-lens-reach-y'), scale: n('--k-lens-scale') || 1, shift: n('--k-lens-shift'), mag: stage ? n('--k-lens-mag') || 1 : 1 };
        span = scroller.clientHeight || 800;
        locate();
    }
    function rectOf(el, visual = false) {
        const m = memo && (memo.get(el) || memo.set(el, []).get(el));
        if (m?.[+visual])
            return m[+visual];
        let out;
        if (visual && offset) {
            const rest = rectOf(el);
            out = { ...rest, y: rest.y + offset(el) };
        }
        else if (visual) {
            const s = memo ? (memo.s ??= scroller.getBoundingClientRect()) : scroller.getBoundingClientRect(), r = el.getBoundingClientRect();
            const left = memo ? (memo.left ??= scroller.scrollLeft) : scroller.scrollLeft, top = memo ? (memo.top ??= scroller.scrollTop) : scroller.scrollTop;
            out = { x: r.left - s.left + left, y: r.top - s.top + top, w: r.width, h: r.height };
        }
        else {
            out = lays.get(el);
            if (!out) {
                let x = 0, y = 0, n = el;
                while (n && n !== scroller) {
                    x += n.offsetLeft;
                    y += n.offsetTop;
                    n = n.offsetParent;
                }
                lays.set(el, (out = { x, y, w: el.offsetWidth, h: el.offsetHeight }));
            }
        }
        if (m)
            m[+visual] = out;
        return out;
    }
    function aim(el, visual = false) {
        let pad = pads.get(el);
        if (pad == null) {
            pad = parseFloat(getComputedStyle(el).paddingLeft) || 0;
            pads.set(el, pad);
        }
        const li = el.closest(item) || el;
        let extra = spans.get(el);
        if (extra == null) {
            const f = el.parentElement;
            extra = f && f !== li && li.contains(f) ? beside(f.clientWidth, el.offsetLeft, el.offsetWidth, parseFloat(getComputedStyle(el).marginRight) || 0) : 0;
            spans.set(el, extra);
        }
        const r = rectOf(el, visual), raw = glassFor(extra ? { ...r, w: r.w + extra } : r, pad, { first: !stage && !li.previousElementSibling, last: !stage && !li.nextElementSibling }, tokens);
        const g = overlay ? raw : containGlass(raw, scroller.clientWidth);
        x = g.x;
        w = g.w;
        return g;
    }
    const under = (el) => G.p.x > 0.01 && covers(G.y.x, G.y.x + G.h.x, rectOf(el, true));
    const signature = (el) => `${el.className}|${el.textContent}|${[...el.querySelectorAll('img')].map((i) => i.getAttribute('src')).join(',')}|${[...el.querySelectorAll('[aria-label],.k-spinner,[data-lens-mark]')].map((a) => `${a.getAttribute('aria-label')}${a.getAttribute('style') || ''}`).join(',')}`;
    function cleanHTML(el, still = false) {
        const c = el.cloneNode(true);
        for (const p of partsOf(c)) {
            p.style.removeProperty('opacity');
            p.style.removeProperty('clip-path');
        }
        for (const cv of c.querySelectorAll('canvas'))
            cv.remove();
        if (still) {
            for (const o of c.querySelectorAll('.k-orb, .k-state-orb'))
                o.remove();
            for (const l of c.querySelectorAll('.k-pill.live, .k-thinking'))
                l.classList.remove('live', 'k-thinking');
        }
        return c.innerHTML;
    }
    function copy(st, el) {
        const sig = signature(el), cls = [...el.classList].filter((c) => c !== 'on').join(' ');
        if (!st.sharp) {
            st.bloom = document.createElement('div');
            st.soft = document.createElement('div');
            st.sharp = document.createElement('div');
            lensIn.append(st.bloom, st.soft, st.sharp);
        }
        st.bloom.className = `${cls} k-lens-copy k-lens-bloom`;
        st.soft.className = `${cls} k-lens-copy k-lens-soft`;
        st.sharp.className = `${cls} k-lens-copy k-lens-sharp`;
        if (st.sig === sig)
            return;
        st.sig = sig;
        const still = cleanHTML(el, true);
        stableHTML(st.bloom, still);
        stableHTML(st.soft, still);
        stableHTML(st.sharp, cleanHTML(el));
    }
    function placeAt(c, el, lift = 1) {
        const lay = rectOf(el), vis = rectOf(el, true), r = lay.h ? vis.h / lay.h : 1, s = Math.abs(r - 1) < 0.004 ? 1 : r;
        put(c, 'width', `${lay.w.toFixed(1)}px`);
        const mag = 1 + (tokens.mag - 1) * lift;
        put(c, 'transform', `translate3d(${(vis.x + tokens.shift * lift - (mag - 1) * lay.w / 2).toFixed(2)}px, ${(vis.y + (vis.h - lay.h) / 2).toFixed(2)}px, 0) scale(${((1 + (tokens.scale - 1) * lift) * s * mag).toFixed(4)})`);
    }
    function place(st, el) { placeAt(st.bloom, el, st.lift); placeAt(st.soft, el, st.lift); placeAt(st.sharp, el, st.lift); }
    const carried = (el) => !!el.closest('.k-moving');
    const layer = (el, isChosen) => (carried(el) ? 3 : isChosen ? 2 : 1);
    const stuck = () => false;
    const hasLayout = () => scroller.clientWidth > 0 && scroller.clientHeight > 0;
    function suspend() {
        for (const k of [...rows.keys()])
            forget(k);
        for (const [k, copy] of passing) {
            const el = find(k);
            if (el)
                uncut(el);
            copy.remove();
        }
        passing.clear();
        chosen = null;
        prevY = null;
        rowV = 0;
        following = chasing = false;
        G.y.v = G.h.v = G.p.x = G.p.t = G.p.v = L.x = L.t = L.v = 0;
        for (const el of [glass, lens])
            put(el, 'opacity', '0');
    }
    function select(k, { stay = false } = {}) {
        want = k ?? null;
        following = chasing = false;
        if (!hasLayout())
            return suspend();
        if (k && k === chosen)
            return refresh();
        attach();
        readTokens();
        const el = k && find(k);
        if (chosen && chosen !== k)
            release(chosen);
        chosen = el ? k : null;
        if (!el) {
            retune(G.p, tune.exit);
            G.p.t = 0;
            return kick();
        }
        const g = aim(el, !stay), present = G.p.x > 0.3;
        if (present) {
            retune(G.y, tune.slide);
            retune(G.h, tune.slide);
            G.y.t = g.y;
            G.h.t = g.h;
        }
        else {
            G.y.x = G.y.t = g.y;
            G.h.x = G.h.t = g.h;
            G.y.v = G.h.v = 0;
            G.p.x = G.p.v = 0;
        }
        retune(G.p, tune.enter);
        G.p.t = 1;
        let st = rows.get(k);
        if (st?.mode === 'out') {
            st.mode = 'in';
            st.d = null;
            st.entry = false;
            st.focused = true;
            st.clock = tune.focusSeconds * Math.acos(1 - 2 * clamp01(st.lift)) / Math.PI;
        }
        else {
            st = { mode: 'in', clock: 0, focused: false, entry: !present, lift: 0, blur: 0 };
            rows.set(k, st);
        }
        copy(st, el);
        kick();
    }
    function release(k) {
        const st = rows.get(k);
        if (!st)
            return;
        if (!st.focused && !st.entry)
            return forget(k);
        st.mode = 'out';
        st.d = spring(0, tune.defocus);
        st.d.t = 1;
    }
    function forget(k) {
        const st = rows.get(k), el = find(k);
        st?.sharp?.remove();
        st?.soft?.remove();
        st?.bloom?.remove();
        rows.delete(k);
        if (el)
            uncut(el);
    }
    const partsOf = (el) => parts.flatMap((sel) => [...el.querySelectorAll(sel)]);
    const cutParts = new Set();
    let drawnCuts = null;
    const bare = (p) => { p.style.removeProperty('opacity'); p.style.removeProperty('clip-path'); const m = wrote.get(p); if (m) {
        m.set('opacity', null);
        m.set('clip-path', null);
    } cutParts.delete(p); };
    const hide = (p, prop, val) => { put(p, prop, val); cutParts.add(p); drawnCuts?.add(p); };
    const uncut = (el) => { for (const p of partsOf(el))
        bare(p); };
    const heal = () => { for (const p of [...cutParts])
        bare(p); for (const c of passing.values())
        c.hidden = true; };
    function cut(el, rect) {
        const band = [G.y.x - rect.y, G.y.x + G.h.x - rect.y];
        for (const p of partsOf(el)) {
            const off = partOff(p, el);
            hide(p, 'clip-path', cutBand(band[0] - off, band[1] - off));
        }
    }
    function pass(k, el, rect) {
        let c = passing.get(k);
        if (!c) {
            c = document.createElement('div');
            c.className = `${[...el.classList].filter((x) => x !== 'on').join(' ')} k-lens-copy k-lens-pass`;
            lensIn.append(c);
            passing.set(k, c);
        }
        const sig = signature(el);
        if (c._lensSignature !== sig) {
            stableHTML(c, cleanHTML(el, true));
            c._lensSignature = sig;
        }
        c.hidden = false;
        placeAt(c, el, 1);
        c.classList.toggle('k-moving-sticker', stuck(el));
        put(c, 'filter', `blur(${tune.passBlur}px)`);
        put(c, 'z-index', String(layer(el, false)));
        cut(el, rect);
    }
    function paint(k, st) {
        const el = find(k), out = st.mode === 'out', vis = clamp01(G.p.x);
        if (!el) {
            forget(k);
            return false;
        }
        const d = out && st.d ? clamp01(st.d.x) : 0;
        if (!out) {
            st.lift = st.entry ? vis : st.focused ? easeInOut(st.clock / tune.focusSeconds) : 0;
            st.blur = st.entry ? 0 : (1 - st.lift) * tune.focusBlur;
        }
        const loss = !out && k === chosen ? clamp01(L.x) : 0;
        const blur = st.blur + d * tune.defocusBlur + loss * tune.defocusBlur, shown = out || st.focused || st.entry;
        place(st, el);
        const z = layer(el, !out), cut = stuck(el);
        st.soft.classList.toggle('k-moving-sticker', cut);
        st.sharp.classList.toggle('k-moving-sticker', cut);
        const m = clamp01(blur / tune.softBlur);
        for (const [c, op, f] of [[st.bloom, st.lift * tune.bloom * (1 - 0.5 * loss) * (1 - 0.6 * m), `blur(${tune.bloomBlur}px)`], [st.soft, shown ? clamp01(m * 4) : 0, `blur(${tune.softBlur}px)`], [st.sharp, shown ? 1 - m : 0, 'none']]) {
            put(c, 'z-index', String(z));
            put(c, 'opacity', op.toFixed(3));
            put(c, 'filter', f);
        }
        let op = 1, band = null;
        const clear = G.p.t === 1 && vis > 0.999;
        if (shown && !clear && (out || st.entry || under(el)))
            op = 1 - vis;
        else if (shown && clear && under(el)) {
            const r = rectOf(el, true);
            band = [G.y.x - r.y, G.y.x + G.h.x - r.y];
        }
        for (const p of partsOf(el)) {
            if (op < 1)
                hide(p, 'opacity', op.toFixed(3));
            else
                put(p, 'opacity', null);
            if (band) {
                const off = partOff(p, el);
                hide(p, 'clip-path', cutBand(band[0] - off, band[1] - off));
            }
            else
                put(p, 'clip-path', null);
        }
        return under(el);
    }
    function kick() { if (!running) {
        running = true;
        last = null;
        eachFrame(frame, 1);
    } }
    function frame(now) {
        try {
            return advance(now);
        }
        catch (e) {
            running = false;
            heal();
            throw e;
        }
    }
    function advance(now) {
        const reduce = reducedMotion();
        const dt = reduce ? 1 : (last == null ? 1 / 60 : Math.min(1 / 40, (now - last) / 1000)) * tune.speed;
        last = now;
        const n = reduce ? 1 : Math.max(1, Math.round(dt * 240)), h = dt / n;
        const drive = chasing ? tune.drag * rowV : 0;
        for (let i = 0; i < n; i++) {
            step(G.y, h, drive);
            step(G.h, h);
            step(G.p, h);
            step(L, h);
            rows.forEach((st) => st.d && step(st.d, h));
        }
        if (reduce) {
            for (const s of [G.y, G.h, G.p, L]) {
                s.x = s.t;
                s.v = 0;
            }
            rows.forEach((st) => st.d && (st.d.x = st.d.t));
        }
        const st = chosen && rows.get(chosen);
        const more = busyDraw(() => chosen && find(chosen), dt, el => {
            if (st && el && !st.focused && G.p.x > 0.6 && under(el)) {
                st.focused = true;
                st.clock = 0;
            }
            rows.forEach((r) => { if (r.mode === 'in' && r.focused)
                r.clock = reduce ? tune.focusSeconds : r.clock + dt; });
        });
        if (!more)
            running = false;
        return more;
    }
    const moving = (r) => { const a = rectOf(r), b = rectOf(r, true); return Math.abs(a.y - b.y) > 0.5 || Math.abs(a.x - b.x) > 0.5; };
    function busyDraw(el, dt = 0, beforePaint = null) {
        memo = new Map();
        drawnCuts = new Set();
        try {
            if (typeof el === 'function')
                el = el();
            const busy = drawNow(el, dt, beforePaint);
            for (const p of [...cutParts])
                if (!drawnCuts.has(p) || !p.isConnected)
                    bare(p);
            return busy;
        }
        catch (e) {
            heal();
            throw e;
        }
        finally {
            memo = null;
            drawnCuts = null;
        }
    }
    function drawNow(el, dt, beforePaint) {
        const top = offset ? null : (memo.top ??= scroller.scrollTop);
        const all = rowElements().filter((r) => { const y = rectOf(r).y; return top == null || (y > top - span && y < top + 2 * span) || r.closest('.k-moving, li[style*="transform"]'); });
        for (const r of all)
            rectOf(r, true);
        for (const r of all)
            for (const p of partsOf(r))
                partOff(p, r);
        beforePaint?.(el);
        let busy = false;
        if (el) {
            const now = rectOf(el, true), going = moving(el);
            rowV = prevY == null || !dt ? 0 : (now.y - prevY) / dt;
            prevY = now.y;
            if (pinned) {
                if (going)
                    busy = true;
                else
                    pinned = false;
            }
            else if (going || chasing) {
                if (going && !chasing) {
                    retune(G.y, tune.follow);
                    retune(G.h, tune.follow);
                    following = true;
                }
                chasing = going;
                const g = aim(el, true);
                G.y.t = g.y;
                G.h.t = g.h;
                busy = true;
            }
        }
        else {
            prevY = null;
            rowV = 0;
            chasing = false;
            following = false;
        }
        if (following && !chasing && settled(G.y, 0.1))
            following = false;
        let disturb = 0;
        const seen = new Set();
        if (G.p.x > 0.5)
            for (const r of all) {
                const k = key(r);
                if (k === chosen || rows.has(k) || !moving(r))
                    continue;
                busy = true;
                const b = rectOf(r, true), overlap = Math.min(G.y.x + G.h.x, b.y + b.h) - Math.max(G.y.x, b.y);
                if (overlap <= 0)
                    continue;
                disturb = Math.max(disturb, overlap / b.h);
                seen.add(k);
                pass(k, r, b);
            }
        for (const [k, c] of passing)
            if (!seen.has(k)) {
                const r = find(k);
                if (r) {
                    c.hidden = true;
                    uncut(r);
                }
                else {
                    c.remove();
                    passing.delete(k);
                }
            }
        const trail = el && following && G.h.t > 0 ? Math.abs(G.y.x - G.y.t) / G.h.t : 0;
        L.t = clamp01(trail * tune.lossGain + disturb * tune.disturb);
        retune(L, L.t > L.x ? tune.loseFocus : tune.refocus);
        busy ||= !settled(L, 0.002);
        const vis = clamp01(G.p.x), gblur = Math.max(0, (1 - G.p.x) * tune.glassBlur), scale = 0.97 + 0.03 * G.p.x;
        const at = overlay ? `translate3d(var(--k-lens-origin-x), calc(var(--k-lens-origin-y) + ${G.y.x.toFixed(2)}px), 0) scale(${scale.toFixed(4)})`
            : `translate3d(0, ${G.y.x.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
        for (const e of [glass, lens]) {
            put(e, 'left', `${x}px`);
            put(e, 'width', `${w}px`);
            put(e, 'height', `${Math.max(0, G.h.x).toFixed(1)}px`);
            put(e, 'opacity', vis.toFixed(3));
            put(e, 'transform', at);
        }
        windowed();
        const gf = gblur > 0.05 ? `blur(${gblur.toFixed(1)}px)` : null;
        put(glass, 'filter', gf);
        put(lens, 'filter', G.p.t === 1 ? null : gf);
        put(lensIn, 'transform', `translate(${(-x).toFixed(2)}px, ${(-G.y.x).toFixed(2)}px)`);
        busy ||= !settled(G.y, 0.1) || !settled(G.h, 0.1) || !settled(G.p, 0.002);
        for (const [k, r] of [...rows]) {
            const covered = paint(k, r);
            if (r.mode === 'out') {
                if (covered)
                    busy = true;
                else
                    forget(k);
            }
            else if (!r.focused || r.clock < tune.focusSeconds)
                busy = true;
        }
        return busy;
    }
    function refresh() {
        if (!hasLayout())
            return suspend();
        attach();
        readTokens();
        offs = new WeakMap();
        lays = new WeakMap();
        pads = new WeakMap();
        wrote = new WeakMap();
        spans = new WeakMap();
        for (const [k, st] of rows) {
            const el = find(k);
            if (el)
                copy(st, el);
        }
        const el = chosen && find(chosen);
        if (el) {
            const g = aim(el);
            G.y.t = g.y;
            G.h.t = g.h;
        }
        else if (chosen) {
            release(chosen);
            chosen = null;
            retune(G.p, tune.exit);
            G.p.t = 0;
        }
        else if (want && find(want))
            return select(want);
        busyDraw(el);
        kick();
    }
    const ro = new ResizeObserver(() => (chosen || want) && refresh());
    ro.observe(scroller);
    return {
        select, refresh,
        destroy() { ro.disconnect(); if (locateFrame)
            cancelAnimationFrame(locateFrame); if (overlay) {
            document.removeEventListener('scroll', moved, true);
            globalThis.removeEventListener('resize', moved);
            overlay.remove();
        } for (const k of [...rows.keys()])
            forget(k); heal(); passing.clear(); glass.remove(); lens.remove(); scroller.classList.remove('k-lens-host'); if (addedCompact)
            scroller.classList.remove('compact'); if (addedStage)
            scroller.classList.remove('stage'); },
    };
}
