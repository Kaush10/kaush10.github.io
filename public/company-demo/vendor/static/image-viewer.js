import { setViewerPop } from './image-view.js';
const ICON_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const ICON_L = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>';
const ICON_R = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';
const glyph = paths => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const ICON_MINUS = glyph('<path d="M5 12h14"/>');
const ICON_PLUS = glyph('<path d="M5 12h14M12 5v14"/>');
const ICON_FIT = glyph('<path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/>');
const ICON_ROTATE = glyph('<path d="M4 10a8 8 0 1 1 2 8M4 4v6h6"/>');
const ICON_SAVE = glyph('<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>');
const MAX_ZOOM = 6;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let current = null;
let swallow = 0;
setViewerPop((e) => {
    if (swallow > 0) {
        swallow--;
        e.stopImmediatePropagation();
    }
    else if (current) {
        e.stopImmediatePropagation();
        current.close(true);
    }
});
export function openViewer(images, startIndex = 0, { pages = false, download, onClose } = {}) {
    const list = (images || []).map((x) => (typeof x === 'string' ? { src: x } : x)).filter((x) => x?.src || typeof x?.load === 'function');
    if (!list.length)
        return null;
    const replacing = !!current;
    const opener = current?.opener || document.activeElement;
    current?.close(true, true);
    const last = list.length - 1;
    const v = document.createElement('div');
    v.className = `k-viewer${last ? ' has-gallery' : ''}`;
    v.setAttribute('role', 'dialog');
    v.setAttribute('aria-modal', 'true');
    v.setAttribute('aria-label', pages ? 'PDF viewer' : list.length > 1 ? 'Image viewer, use the arrow keys to move between images' : 'Image viewer');
    v.innerHTML = `<div class="k-viewer-bg"></div>
    <header class="k-viewer-head"><div class="k-viewer-info"><b class="k-viewer-name"></b><span class="k-viewer-detail"><span class="k-viewer-count" aria-live="polite"></span><span class="k-viewer-dimensions"></span></span></div>
    <button class="k-icon-btn filled k-viewer-close" type="button" aria-label="Close">${ICON_X}</button></header>
    <div class="k-viewer-stage"><div class="k-viewer-track">${list.map((x, n) => `<figure class="k-viewer-slide">${x.video ? `<video class="k-viewer-img" controls playsinline preload="metadata" src="${esc(x.src)}"${x.poster ? ` poster="${esc(x.poster)}"` : ''} aria-label="${esc(x.alt || `Video ${n + 1}`)}"></video>` : `<img class="k-viewer-img" ${x.src ? `src="${esc(x.src)}"` : ''} alt="${esc(x.alt || `Image ${n + 1}`)}" draggable="false">`}<div class="k-viewer-status" role="status"><span>Loading ${pages ? 'page' : 'image'}…</span><button class="k-btn tap" type="button" data-viewer-retry hidden>Try again</button></div></figure>`).join('')}</div></div>
    ${last && !pages ? `<button class="k-icon-btn filled k-viewer-nav prev" type="button" aria-label="Previous image">${ICON_L}</button>
    <button class="k-icon-btn filled k-viewer-nav next" type="button" aria-label="Next image">${ICON_R}</button>` : ''}
    <footer class="k-viewer-foot">${last && !pages ? `<div class="k-viewer-thumbs" aria-label="Images">${list.map((x, n) => `<button type="button" class="k-viewer-thumb" data-viewer-index="${n}" aria-label="View image ${n + 1}: ${esc(x.alt || x.name || 'Image')}"><img src="${esc(x.src)}" alt="" draggable="false" loading="lazy"></button>`).join('')}</div>` : ''}
    <div class="k-viewer-tools k-glass-clear" role="toolbar" aria-label="${pages ? 'PDF' : 'Image'} controls">
    ${pages ? `<button class="k-icon-btn prev" type="button" aria-label="Previous page">${ICON_L}</button><button class="k-icon-btn next" type="button" aria-label="Next page">${ICON_R}</button>` : ''}
    <button class="k-icon-btn" type="button" data-viewer-out aria-label="Zoom out">${ICON_MINUS}</button><output class="k-viewer-zoom" aria-live="polite">Fit</output><button class="k-icon-btn" type="button" data-viewer-in aria-label="Zoom in">${ICON_PLUS}</button>
    <button class="k-icon-btn" type="button" data-viewer-fit aria-label="Fit image">${ICON_FIT}</button><button class="k-icon-btn" type="button" data-viewer-rotate aria-label="Rotate image">${ICON_ROTATE}</button>
    <a class="k-icon-btn" data-viewer-save download aria-label="Download original">${ICON_SAVE}</a></div></footer>`;
    document.body.append(v);
    const background = [...document.body.children].filter(el => el !== v).map(el => ({ el, inert: el.inert }));
    for (const { el } of background)
        el.inert = true;
    document.documentElement.classList.add('k-viewer-open');
    if (!replacing)
        history.pushState({ ...history.state, kviewer: true }, '');
    const bg = v.querySelector('.k-viewer-bg');
    const stage = v.querySelector('.k-viewer-stage');
    const track = v.querySelector('.k-viewer-track');
    const imgs = [...v.querySelectorAll('.k-viewer-img')];
    const count = v.querySelector('.k-viewer-count');
    const chrome = [...v.querySelectorAll('.k-viewer-head, .k-viewer-foot, .k-viewer-nav')];
    let i = clamp(startIndex | 0, 0, last);
    let s = 1;
    let tx = 0;
    let ty = 0;
    let rotation = 0;
    let dragX = 0;
    let dragY = 0;
    let W = v.clientWidth;
    let H = stage.clientHeight;
    let closed = false;
    const animate = (on) => {
        const t = on && !calm() ? 'transform .26s var(--k-ease)' : 'none';
        track.style.transition = t;
        imgs[i].style.transition = t;
    };
    const apply = () => {
        track.style.transform = `translate3d(${-i * W + dragX}px,0,0)`;
        imgs[i].style.transform = `translate3d(${tx}px,${ty + dragY}px,0) rotate(${rotation}deg) scale(${s * rotationFit()})`;
        v.querySelector('.k-viewer-zoom').textContent = s === 1 ? 'Fit' : `${Number(s.toFixed(1))}×`;
        v.querySelector('[data-viewer-out]').disabled = s <= 1;
        v.querySelector('[data-viewer-in]').disabled = s >= MAX_ZOOM;
        const fade = clamp(1 - Math.abs(dragY) / (H * 0.55), 0, 1);
        bg.style.opacity = String(0.2 + 0.8 * fade);
        for (const c of chrome)
            c.style.opacity = dragY ? String(fade) : '';
    };
    const rotationFit = () => rotation % 180 ? Math.min(1, (W - 16) / Math.max(1, imgs[i].clientHeight), (H - 16) / Math.max(1, imgs[i].clientWidth)) : 1;
    const limit = () => {
        const img = imgs[i];
        const fit = rotationFit(), side = rotation % 180;
        return { x: Math.max(0, ((side ? img.clientHeight : img.clientWidth) * s * fit - W) / 2), y: Math.max(0, ((side ? img.clientWidth : img.clientHeight) * s * fit - H) / 2) };
    };
    const settle = () => {
        const m = limit();
        tx = s <= 1 ? 0 : clamp(tx, -m.x, m.x);
        ty = s <= 1 ? 0 : clamp(ty, -m.y, m.y);
    };
    const label = () => {
        count.textContent = `${pages ? 'Page ' : ''}${i + 1} of ${list.length}`;
        const item = list[i], img = imgs[i];
        v.querySelector('.k-viewer-name').textContent = item.name || item.alt || `Image ${i + 1}`;
        v.querySelector('.k-viewer-dimensions').textContent = img.naturalWidth ? `${img.naturalWidth} × ${img.naturalHeight}` : '';
        const save = v.querySelector('[data-viewer-save]');
        save.href = download?.src || item.src || '';
        save.download = (download?.name || item.name || item.alt || `image-${i + 1}`).replace(/[<>:"/\\|?*\x00-\x1f]/g, '-');
        save.hidden = !download && (!item.src || img.closest('figure').classList.contains('failed'));
        for (const thumb of v.querySelectorAll('[data-viewer-index]')) {
            const active = Number(thumb.dataset.viewerIndex) === i;
            thumb.setAttribute('aria-current', String(active));
        }
        v.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
        for (const [selector, disabled] of [['.prev', i === 0], ['.next', i === last]]) {
            const button = v.querySelector(selector);
            if (pages) {
                if (button)
                    button.disabled = disabled;
            }
            else
                button?.toggleAttribute('hidden', disabled);
        }
    };
    const go = (n, quiet) => {
        n = clamp(n, 0, last);
        animate(true);
        if (n !== i) {
            imgs[i].style.transition = 'none';
            imgs[i].style.transform = '';
            imgs[i].pause?.();
            i = n;
            imgs[i].play?.()?.catch(() => { });
        }
        s = 1;
        rotation = 0;
        tx = ty = dragX = dragY = 0;
        label();
        apply();
        ensure(i);
    };
    const zoomAt = (ns, px, py) => {
        ns = clamp(ns, 1, MAX_ZOOM);
        const cx = px - W / 2;
        const cy = py - stage.getBoundingClientRect().top - H / 2;
        tx = cx - ((cx - tx) / s) * ns;
        ty = cy - ((cy - ty) / s) * ns;
        s = ns;
        settle();
    };
    function close(fromPop = false, instant = false) {
        if (closed)
            return;
        closed = true;
        current = null;
        for (const { el, inert } of background)
            el.inert = inert;
        removeEventListener('keydown', onKey, true);
        removeEventListener('resize', onResize);
        if (!fromPop && history.state?.kviewer) {
            swallow++;
            history.back();
        }
        document.documentElement.classList.remove('k-viewer-open');
        onClose?.();
        const done = () => {
            v.remove();
            if (!instant && opener?.isConnected)
                opener.focus?.({ preventScroll: true });
        };
        if (instant || calm())
            return done();
        v.classList.add('out');
        setTimeout(done, 160);
    }
    current = { close, opener };
    const loaded = (img) => {
        const figure = img.closest('figure');
        const ok = img.naturalWidth > 0;
        figure.classList.toggle('failed', !ok);
        figure.querySelector('.k-viewer-status').hidden = ok;
        figure.querySelector('.k-viewer-status span').textContent = ok ? '' : 'This image could not be loaded.';
        figure.querySelector('[data-viewer-retry]').hidden = ok;
        if (img === imgs[i]) {
            label();
            settle();
            apply();
        }
    };
    for (const img of imgs) {
        img.addEventListener('load', () => loaded(img));
        img.addEventListener('error', () => loaded(img));
        if (img.getAttribute('src') && img.complete)
            queueMicrotask(() => loaded(img));
        if (img.tagName === 'VIDEO')
            img.closest('figure').querySelector('.k-viewer-status').hidden = true;
    }
    imgs[i].play?.()?.catch(() => { });
    const pending = new Set();
    async function ensure(n) {
        const item = list[n], img = imgs[n];
        if (!item.load || item.src || pending.has(n) || closed)
            return;
        pending.add(n);
        const figure = img.closest('figure'), status = figure.querySelector('.k-viewer-status');
        figure.classList.remove('failed');
        status.hidden = false;
        status.querySelector('span').textContent = `Loading ${pages ? 'page' : 'image'}…`;
        status.querySelector('button').hidden = true;
        try {
            const src = await item.load();
            if (closed)
                return;
            item.src = src;
            img.src = src;
        }
        catch (error) {
            if (closed)
                return;
            figure.classList.add('failed');
            status.querySelector('span').textContent = error.message || 'This page could not be loaded.';
            status.querySelector('button').hidden = false;
        }
        finally {
            pending.delete(n);
        }
    }
    for (const retry of v.querySelectorAll('[data-viewer-retry]'))
        retry.addEventListener('click', () => {
            const img = retry.closest('figure').querySelector('img');
            const n = imgs.indexOf(img);
            retry.hidden = true;
            retry.previousElementSibling.textContent = 'Loading image…';
            if (list[n].load) {
                list[n].src = null;
                ensure(n);
            }
            else
                img.src = list[n].src;
        });
    const pts = new Map();
    let g = null;
    let pinch = null;
    let lastTap = null;
    const begin = (e) => {
        g = { x0: e.clientX, y0: e.clientY, t0: e.timeStamp, mode: null, tx0: tx, ty0: ty, target: e.target, moved: false };
    };
    v.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button,a,video,.k-viewer-head,.k-viewer-foot'))
            return;
        v.setPointerCapture?.(e.pointerId);
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        animate(false);
        if (pts.size === 2) {
            const [a, b] = [...pts.values()];
            pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, s0: s, tx0: tx, ty0: ty, mx0: (a.x + b.x) / 2, my0: (a.y + b.y) / 2 };
            g = null;
        }
        else if (pts.size === 1)
            begin(e);
    });
    v.addEventListener('pointermove', (e) => {
        const p = pts.get(e.pointerId);
        if (!p)
            return;
        p.x = e.clientX;
        p.y = e.clientY;
        if (pinch && pts.size === 2) {
            const [a, b] = [...pts.values()];
            const ns = clamp(pinch.s0 * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d0), 0.8, MAX_ZOOM);
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2;
            const k = ns / pinch.s0;
            tx = mx - W / 2 - (pinch.mx0 - W / 2 - pinch.tx0) * k;
            const top = stage.getBoundingClientRect().top;
            ty = my - top - H / 2 - (pinch.my0 - top - H / 2 - pinch.ty0) * k;
            s = ns;
            apply();
            return;
        }
        if (!g)
            return;
        const dx = e.clientX - g.x0;
        const dy = e.clientY - g.y0;
        if (!g.mode) {
            if (Math.hypot(dx, dy) < 8)
                return;
            g.moved = true;
            g.mode = s > 1.02 ? 'pan' : Math.abs(dx) > Math.abs(dy) ? 'page' : 'close';
        }
        if (g.mode === 'page') {
            const edge = (i === 0 && dx > 0) || (i === last && dx < 0);
            dragX = edge ? dx * 0.3 : dx;
        }
        else if (g.mode === 'close')
            dragY = dy;
        else {
            const m = limit();
            tx = clamp(g.tx0 + dx, -m.x * 1.1, m.x * 1.1);
            ty = clamp(g.ty0 + dy, -m.y * 1.1, m.y * 1.1);
        }
        apply();
    });
    const up = (e) => {
        if (!pts.delete(e.pointerId))
            return;
        if (pinch) {
            if (pts.size < 2) {
                pinch = null;
                animate(true);
                if (s < 1.05)
                    s = 1;
                settle();
                apply();
                const rest = [...pts.values()][0];
                if (rest)
                    g = { x0: rest.x, y0: rest.y, t0: e.timeStamp, mode: 'pan', tx0: tx, ty0: ty, target: null, moved: true };
            }
            return;
        }
        if (!g)
            return;
        const { mode, target, moved, t0 } = g;
        g = null;
        const dt = Math.max(1, e.timeStamp - t0);
        if (mode === 'page') {
            const vx = dragX / dt;
            if (Math.abs(dragX) > W * 0.22 || Math.abs(vx) > 0.5)
                go(i + (dragX < 0 ? 1 : -1));
            else
                go(i, true);
        }
        else if (mode === 'close') {
            const vy = dragY / dt;
            if (Math.abs(dragY) > H * 0.16 || Math.abs(vy) > 0.6) {
                animate(true);
                dragY = Math.sign(dragY || 1) * H;
                apply();
                close(false);
            }
            else {
                animate(true);
                dragY = 0;
                apply();
            }
        }
        else if (mode === 'pan') {
            animate(true);
            settle();
            apply();
        }
        else if (!moved) {
            if (!target?.closest?.('.k-viewer-img'))
                return target?.closest?.('button') ? undefined : close(false);
            if (lastTap && e.timeStamp - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 32) {
                lastTap = null;
                animate(true);
                if (s > 1) {
                    s = 1;
                    tx = ty = 0;
                }
                else
                    zoomAt(2, e.clientX, e.clientY);
                apply();
            }
            else
                lastTap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
        }
    };
    v.addEventListener('pointerup', up);
    v.addEventListener('pointercancel', () => { pts.clear(); g = pinch = null; dragX = dragY = 0; animate(true); settle(); apply(); });
    v.addEventListener('wheel', (e) => {
        if (e.target.closest('.k-viewer-head,.k-viewer-foot'))
            return;
        e.preventDefault();
        animate(false);
        zoomAt(s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), e.clientX, e.clientY);
        if (s < 1.02)
            s = 1;
        settle();
        apply();
    }, { passive: false });
    v.addEventListener('dblclick', (e) => e.preventDefault());
    v.querySelector('.k-viewer-close').addEventListener('click', () => close(false));
    v.querySelector('.prev')?.addEventListener('click', () => go(i - 1));
    v.querySelector('.next')?.addEventListener('click', () => go(i + 1));
    for (const thumb of v.querySelectorAll('[data-viewer-index]'))
        thumb.addEventListener('click', () => go(Number(thumb.dataset.viewerIndex)));
    const zoomBy = amount => { animate(true); zoomAt(s * amount, W / 2, stage.getBoundingClientRect().top + H / 2); apply(); };
    v.querySelector('[data-viewer-in]').addEventListener('click', () => zoomBy(1.5));
    v.querySelector('[data-viewer-out]').addEventListener('click', () => zoomBy(1 / 1.5));
    v.querySelector('[data-viewer-fit]').addEventListener('click', () => go(i));
    const rotate = () => { rotation = (rotation + 90) % 360; s = 1; tx = ty = 0; animate(true); apply(); };
    v.querySelector('[data-viewer-rotate]').addEventListener('click', rotate);
    function onKey(e) {
        if (e.altKey || e.ctrlKey || e.metaKey)
            return;
        if (e.key === 'Escape')
            close(false);
        else if (e.key === 'ArrowLeft' && s === 1)
            go(i - 1);
        else if (e.key === 'ArrowRight' && s === 1)
            go(i + 1);
        else if (['+', '='].includes(e.key))
            zoomBy(1.5);
        else if (e.key === '-')
            zoomBy(1 / 1.5);
        else if (e.key === '0')
            go(i);
        else if (e.key.toLowerCase() === 'r')
            rotate();
        else if (e.key === 'Home')
            go(0);
        else if (e.key === 'End')
            go(last);
        else if (e.key === 'Tab') {
            const f = [...v.querySelectorAll('button:not([hidden]):not(:disabled),a[href]:not([hidden])')].filter(el => el.getClientRects().length);
            const at = f.indexOf(document.activeElement);
            e.preventDefault();
            f[(at + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus();
            return;
        }
        else
            return;
        e.preventDefault();
        e.stopPropagation();
    }
    function onResize() {
        W = v.clientWidth;
        H = stage.clientHeight;
        animate(false);
        settle();
        apply();
    }
    addEventListener('keydown', onKey, true);
    addEventListener('resize', onResize);
    label();
    apply();
    ensure(i);
    v.querySelector('.k-viewer-close').focus({ preventScroll: true });
    return { close: () => close(false) };
}
