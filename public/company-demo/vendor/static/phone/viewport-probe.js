const MAX = 24;
let sent = 0, timer = 0, lastPath = '';
function box(el) {
    if (!el)
        return null;
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    return { cls: String(el.className).slice(0, 80), top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height),
        pos: s.position, css: { top: s.top, bottom: s.bottom, height: s.height }, pad: s.paddingBottom, bg: s.backgroundColor,
        blur: s.backdropFilter || s.webkitBackdropFilter || '', mask: s.maskImage || s.webkitMaskImage || '' };
}
function units() {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.append(d);
    const s = getComputedStyle(d);
    const out = { inset: { top: s.paddingTop, right: s.paddingRight, bottom: s.paddingBottom, left: s.paddingLeft } };
    for (const u of ['100vh', '100dvh', '100svh', '100lvh']) {
        d.style.height = u;
        d.style.padding = '0';
        out[u] = Math.round(d.getBoundingClientRect().height);
    }
    d.remove();
    return out;
}
function hit(x, y) {
    const el = document.elementFromPoint(x, y);
    return el ? `${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 3).join('.')}` : null;
}
export function read(event) {
    const vv = window.visualViewport;
    const q = (s) => document.querySelector(s);
    const screens = [...document.querySelectorAll('.ph-screen')];
    return {
        event, path: globalThis.companyDemoLocation.pathname, ua: navigator.userAgent, dpr: devicePixelRatio,
        statusBar: q('meta[name="apple-mobile-web-app-status-bar-style"]')?.content || null,
        standalone: { media: matchMedia('(display-mode: standalone)').matches, nav: navigator.standalone === true },
        screen: { w: screen.width, h: screen.height }, inner: { w: innerWidth, h: innerHeight }, outerH: outerHeight,
        client: document.documentElement.clientHeight, scrollY: Math.round(scrollY),
        vv: vv && { w: Math.round(vv.width), h: Math.round(vv.height), top: Math.round(vv.offsetTop), pageTop: Math.round(vv.pageTop), scale: vv.scale },
        body: { cls: document.body.className, vvh: document.body.style.getPropertyValue('--vvh'), vvt: document.body.style.getPropertyValue('--vvt'), bg: getComputedStyle(document.body).backgroundColor },
        html: { bg: getComputedStyle(document.documentElement).backgroundColor, h: Math.round(document.documentElement.getBoundingClientRect().height) },
        units: units(),
        app: box(q('.ph-app')), screen0: box(screens.at(-1)), view: box(screens.at(-1)?.querySelector('.ph-view')),
        header: box(q('.chat-top, .ca-head')), osHeader: box(q('.os-header')), headerBefore: (() => { const h = q('.os-header'); if (!h)
            return null; const s = getComputedStyle(h, '::before'); return { content: s.content, top: s.top, h: s.height, bg: s.backgroundColor, blur: s.backdropFilter || s.webkitBackdropFilter || '', mask: s.maskImage || s.webkitMaskImage || '' }; })(),
        foot: box(q('.chat-foot, .ca-foot')), compose: box(q('.chat-compose, .ca-foot .k-composer')),
        focus: document.activeElement?.tagName || '',
        at: { bottom: hit(innerWidth / 2, innerHeight - 4), screenBottom: hit(innerWidth / 2, screen.height - 4), top: hit(innerWidth / 2, 20), title: hit(innerWidth / 2, 70) },
    };
}
function report(event, wait = 700) {
    clearTimeout(timer);
    timer = setTimeout(() => {
        if (sent >= MAX)
            return;
        sent += 1;
        fetch('/api/probe/viewport', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-KaushOS': '1' }, body: JSON.stringify(read(event)), credentials: 'same-origin' }).catch(() => { });
    }, wait);
}
const TRACE_MS = 1100, TRACE_MAX = 12;
let traces = 0;
function trace(kind) {
    if (traces >= TRACE_MAX || !window.visualViewport)
        return;
    traces += 1;
    const vv = window.visualViewport, start = performance.now(), rows = [], told = [], q = (s) => document.querySelector(s);
    const heard = (e) => told.push([Math.round(performance.now() - start), e.type, Math.round(vv.height), Math.round(vv.offsetTop)]);
    vv.addEventListener('resize', heard);
    vv.addEventListener('scroll', heard);
    let last = '', frames = 0;
    const tick = () => {
        const t = Math.round(performance.now() - start);
        frames += 1;
        const row = [Math.round(vv.height), Math.round(vv.offsetTop), innerHeight, Math.round(scrollY), Math.round(q('.chat-foot, .ca-foot')?.getBoundingClientRect().bottom || 0), Math.round(q('.chat-top, .ca-head')?.getBoundingClientRect().top || 0)], now = row.join();
        if (now !== last) {
            rows.push([t, ...row]);
            last = now;
        }
        if (t < TRACE_MS)
            return void requestAnimationFrame(tick);
        vv.removeEventListener('resize', heard);
        vv.removeEventListener('scroll', heard);
        fetch('/api/probe/viewport', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-KaushOS': '1' }, body: JSON.stringify({ event: 'keyboard-trace', kind, mode: localStorage.getItem('kos.keyboard-test') || 'new', tap: window.__kbTap || null, path: globalThis.companyDemoLocation.pathname, frames, rows: rows.slice(0, 90), told: told.slice(0, 40) }), credentials: 'same-origin' }).catch(() => { });
    };
    requestAnimationFrame(tick);
}
export function startViewportProbe(isStandalone) {
    if (!isStandalone() || !window.fetch)
        return;
    lastPath = globalThis.companyDemoLocation.pathname;
    report('start', 2000);
    window.visualViewport?.addEventListener('resize', () => report('vv-resize', 900));
    addEventListener('focusin', (e) => { if (e.target.matches?.('textarea, input')) {
        report('keyboard-open', 1200);
        trace('open');
    } });
    addEventListener('focusout', (e) => { if (e.target.matches?.('textarea, input')) {
        report('keyboard-closed', 1200);
        trace('close');
    } });
    addEventListener('click', () => setTimeout(() => { if (globalThis.companyDemoLocation.pathname !== lastPath) {
        lastPath = globalThis.companyDemoLocation.pathname;
        report('route', 1500);
    } }, 300));
    addEventListener('pageshow', () => report('pageshow', 1500));
}
