import { reducedMotion } from './motion.js';
export function mountPageStrip({ scroller, wrap, strip, thumb, tabs, onCommit = () => { }, onFade = () => { }, active = () => true }) {
    let settle = 0, raf = 0, touching = false, drag = null, quiet = 0, glide = 0, geometry = null, nearTab = -1, visibleTabs = '', committed = -1;
    const n = tabs.length, weights = new WeakMap(), stops = [];
    const listen = (el, type, fn, opts) => { el.addEventListener(type, fn, opts); stops.push(() => el.removeEventListener(type, fn, opts)); };
    const invalidate = () => { geometry = null; };
    const measure = () => geometry ||= { width: wrap.clientWidth, pageWidth: scroller.clientWidth || 1,
        tabs: tabs.map(({ el, screen }) => ({ el, screen, x: el.offsetLeft, width: el.offsetWidth, centre: el.offsetLeft + el.offsetWidth / 2 })) };
    const cx = (i) => measure().tabs[i]?.centre || 0;
    const lerp = (a, b, f) => a + (b - a) * f;
    const clampP = (p) => Math.max(0, Math.min(n - 1, p));
    const centreAt = (p) => { const i = Math.floor(clampP(p)), j = Math.min(n - 1, i + 1); return lerp(cx(i), cx(j), clampP(p) - i); };
    const pAt = (x) => { if (x <= cx(0))
        return 0; for (let i = 0; i < n - 1; i++)
        if (x <= cx(i + 1))
            return i + (x - cx(i)) / ((cx(i + 1) - cx(i)) || 1); return n - 1; };
    const fadeOf = (k) => Math.min(1, (measure().tabs[k]?.screen?.scrollTop || 0) / 56);
    let fadeAt = null;
    const setFade = (v) => { if (v === fadeAt)
        return; fadeAt = v; onFade(v); };
    function follow(p) {
        p = clampP(p);
        const i = Math.floor(p), f = p - i, j = Math.min(n - 1, i + 1), g = measure(), a = g.tabs[i], b = g.tabs[j];
        strip.style.setProperty('--k-strip-x', `${g.width / 2 - centreAt(p)}px`);
        if (thumb) {
            thumb.toggleAttribute('data-live', true);
            thumb.style.setProperty('--k-glass-x', `${lerp(a.x, b.x, f)}px`);
            thumb.style.setProperty('--k-glass-s', String(lerp(a.width, b.width, f) / 100));
        }
        setFade(lerp(fadeOf(i), fadeOf(j), f).toFixed(3));
        const near = Math.round(p), visible = `${i}:${f ? j : i}`;
        if (visible !== visibleTabs) {
            visibleTabs = visible;
            g.tabs.forEach(({ screen }, k) => screen?.toggleAttribute('data-offscreen', k !== i && (!f || k !== j)));
        }
        g.tabs.forEach(({ el }, k) => {
            if (near !== nearTab) {
                el.setAttribute('aria-selected', String(k === near));
                if (el.dataset.hapticAction !== 'page-tab')
                    el.dataset.hapticAction = 'page-tab';
                el.toggleAttribute('data-drag-handle', k === near);
            }
            const weight = Math.max(0, 1 - Math.abs(k - p)).toFixed(3);
            if (weights.get(el) !== weight) {
                weights.set(el, weight);
                el.style.setProperty('--on', weight);
            }
        });
        nearTab = near;
    }
    const pos = () => scroller.scrollLeft / measure().pageWidth;
    const followSoon = () => { if (!raf)
        raf = requestAnimationFrame(() => { raf = 0; if (active())
            follow(pos()); }); };
    function commit() {
        if (!active() || touching || drag || glide)
            return;
        const idx = Math.round(pos());
        follow(idx);
        if (idx === committed)
            return;
        committed = idx;
        onCommit(tabs[idx].id, idx);
    }
    const stopGlide = () => { if (!glide)
        return; cancelAnimationFrame(glide); glide = 0; scroller.removeAttribute('data-dragging'); };
    function land(v) {
        const c0 = centreAt(pos()), p0 = pAt(c0);
        let k = Math.round(pAt(c0 + v * 99));
        if (Math.abs(v) > .35 && k === Math.round(p0))
            k = v > 0 ? Math.ceil(p0 + .001) : Math.floor(p0 - .001);
        k = Math.max(0, Math.min(n - 1, k));
        const target = cx(k), x0 = c0 - target, v0 = v * 1000, w = 11, t0 = performance.now();
        const done = () => { glide = 0; scroller.scrollLeft = k * measure().pageWidth; follow(k); scroller.removeAttribute('data-dragging'); commit(); };
        if (reducedMotion() || Math.abs(x0) < .5 && !v) {
            done();
            return;
        }
        const step = (now) => {
            const t = (now - t0) / 1000, e = Math.exp(-w * t), x = (x0 + (v0 + w * x0) * t) * e, dx = (v0 - w * (v0 + w * x0) * t) * e;
            if (t > .12 && Math.abs(x) < .4 && Math.abs(dx) < 20) {
                done();
                return;
            }
            scroller.scrollLeft = pAt(target + x) * measure().pageWidth;
            follow(pAt(target + x));
            glide = requestAnimationFrame(step);
        };
        glide = requestAnimationFrame(step);
    }
    listen(scroller, 'scroll', () => { if (!active())
        return; followSoon(); clearTimeout(settle); settle = setTimeout(commit, 140); }, { passive: true });
    listen(scroller, 'touchstart', () => { touching = true; stopGlide(); }, { passive: true });
    const up = () => { touching = false; clearTimeout(settle); settle = setTimeout(commit, 140); };
    listen(scroller, 'touchend', up, { passive: true });
    listen(scroller, 'touchcancel', up, { passive: true });
    for (const { screen } of tabs)
        listen(screen, 'scroll', () => { if (active())
            setFade(fadeOf(Math.round(pos())).toFixed(3)); }, { passive: true });
    listen(wrap, 'pointerdown', (e) => {
        if (!active() || (e.pointerType === 'mouse' && e.button))
            return;
        const r = thumb?.getBoundingClientRect();
        if (!r || e.clientX < r.left - 6 || e.clientX > r.right + 6)
            return;
        stopGlide();
        drag = { x0: e.clientX, c0: centreAt(pos()), moved: false, id: e.pointerId, s: [[performance.now(), e.clientX]] };
    });
    listen(wrap, 'pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id)
            return;
        const dx = e.clientX - drag.x0;
        if (!drag.moved) {
            if (Math.abs(dx) < 6)
                return;
            drag.moved = true;
            try {
                wrap.setPointerCapture(e.pointerId);
            }
            catch { }
            scroller.setAttribute('data-dragging', '');
        }
        const now = performance.now();
        drag.s.push([now, e.clientX]);
        while (drag.s.length > 2 && now - drag.s[0][0] > 90)
            drag.s.shift();
        scroller.scrollLeft = pAt(drag.c0 - dx) * measure().pageWidth;
        followSoon();
    });
    const end = (e) => {
        if (!drag || e.pointerId !== drag.id)
            return;
        const d = drag;
        drag = null;
        if (!d.moved)
            return;
        const now = performance.now(), [t1, x1] = d.s[d.s.length - 1], [ta, xa] = d.s[0];
        quiet = now + 350;
        land(now - t1 > 60 || t1 === ta ? 0 : -(x1 - xa) / (t1 - ta));
    };
    listen(wrap, 'click', (ev) => {
        if (performance.now() < quiet) {
            ev.stopPropagation();
            ev.preventDefault();
            return;
        }
        const k = tabs.findIndex(({ el }) => el.contains(ev.target));
        if (k < 0)
            return;
        ev.preventDefault();
        api.go(tabs[k].id);
    }, { capture: true });
    listen(wrap, 'pointerup', end);
    listen(wrap, 'pointercancel', end);
    const resized = () => { invalidate(); if (active())
        followSoon(); };
    const sizes = globalThis.ResizeObserver ? new ResizeObserver(resized) : null;
    sizes?.observe(wrap);
    sizes?.observe(scroller);
    for (const { el } of tabs)
        sizes?.observe(el);
    document.fonts?.addEventListener?.('loadingdone', resized);
    stops.push(() => document.fonts?.removeEventListener?.('loadingdone', resized));
    listen(globalThis, 'resize', resized);
    const api = {
        go(id, smooth = true) {
            const idx = tabs.findIndex((t) => t.id === id);
            if (idx < 0)
                return;
            nearTab = -1;
            requestAnimationFrame(() => {
                const animate = smooth && !reducedMotion();
                scroller.scrollTo({ left: idx * scroller.clientWidth, behavior: animate ? 'smooth' : 'instant' });
                if (!animate)
                    follow(idx);
            });
        },
        follow, refade: () => setFade(fadeOf(Math.round(pos())).toFixed(3)),
        destroy() { stopGlide(); cancelAnimationFrame(raf); clearTimeout(settle); sizes?.disconnect(); for (const stop of stops.splice(0))
            stop(); },
    };
    return api;
}
