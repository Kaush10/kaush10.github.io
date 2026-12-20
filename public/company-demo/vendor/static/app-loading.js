import { documentApp, hostedApp } from './app-contract.js';
import { SETTINGS_PAGES, settingsPage, legacySettingsPath } from './settings-schema.js';
const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const MIN_LOADING_MS = 240;
export function loadingIdentity(pathname = '/') {
    const app = documentApp(pathname) || hostedApp(pathname);
    return app ? { id: app.id, name: app.name, icon: `${app.entry}icon-192.png?v=3` } : { id: 'kaushos', name: 'Corp', icon: '/company-demo/vendor/static/apps/company/icon-192.png' };
}
export function appLoadingHtml(pathname = '/', { home = false } = {}) {
    const app = loadingIdentity(pathname);
    const canonical = legacySettingsPath(pathname) || pathname;
    if (!home && (canonical === '/settings' || canonical.startsWith('/settings/'))) {
        const page = settingsPage(canonical) || SETTINGS_PAGES[0];
        return `<div class="k-settings-shell k-settings-viewport app-loading" data-app-loading="${esc(app.id)}" data-settings-loading-scene role="status" aria-live="polite" aria-label="Loading ${esc(page.title)}"><aside class="k-settings-sections" aria-hidden="true"><h1 class="k-h2">Settings</h1><div class="k-settings" data-settings-loading>${SETTINGS_PAGES.slice(0, 8).map(p => `<div class="k-setting-row">${esc(p.title)}</div>`).join('')}</div></aside><main class="k-settings-pane"><div class="k-settings" data-settings-page><header class="k-settings-hero"><div><h1>${esc(page.title)}</h1><p>${esc(page.purpose)}</p></div></header><section class="k-settings-group" data-settings-loading aria-hidden="true"><div class="k-settings-group-body">${page.loadingRows.map(label => `<div class="k-setting-row"><span class="k-setting-label">${esc(label)}</span></div>`).join('')}</div></section></div></main></div>`;
    }
    return `<div class="lock app-loading" data-app-loading="${esc(app.id)}" role="status" aria-live="polite" aria-label="Opening ${esc(app.name)}"><div class="k-loading"><img class="k-app-icon xl tile" src="${esc(app.icon)}" width="88" height="88" alt=""><h1 class="k-h2">${esc(app.name)}</h1><span class="k-thinking" data-orb="working"><span class="k-orb dots" data-orb="working" aria-hidden="true"></span><span class="k-shimmer" data-lock-wait>Opening…</span></span>${home ? '<a class="k-btn ghost" href="/" data-link data-route-home>Go Home</a>' : ''}</div></div>`;
}
export function appRecoveryHtml(pathname = '/') {
    const app = loadingIdentity(pathname);
    return `<div class="k-empty hero k-recovery" role="alert"><div class="k-hairline lg hero" data-figure="rebuild" aria-hidden="true"></div><p class="k-eyebrow">${esc(app.name)}</p><h1 class="k-h2">This screen couldn’t open</h1><p class="k-recovery-copy">Reload to try opening this screen again.</p><div class="k-recovery-actions"><button class="k-btn primary" type="button" data-route-reload>Reload screen</button><a class="k-btn ghost" href="/" data-link>Go Home</a></div></div>`;
}
export const ROUTE_HOLD_MS = 90000, ROUTE_CHECK_MS = 1500, ROUTE_SLOW_CHECK_MS = 10000, ROUTE_RELOAD_FRESH_MS = 120000;
const ROUTE_RELOAD_KEY = 'kaushos.route-reload';
const reloadedFor = (pathname, now, storage) => {
    try {
        const saved = JSON.parse(storage?.getItem(ROUTE_RELOAD_KEY) || 'null');
        return saved?.pathname === pathname && now - saved.at < ROUTE_RELOAD_FRESH_MS;
    }
    catch {
        return false;
    }
};
const rememberReload = (pathname, now, storage) => { try {
    storage?.setItem(ROUTE_RELOAD_KEY, JSON.stringify({ pathname, at: now }));
}
catch { } };
export function routeOpened(storage = globalThis.sessionStorage) { try {
    storage?.removeItem(ROUTE_RELOAD_KEY);
}
catch { } }
const typedOnPage = () => [...(globalThis.document?.querySelectorAll?.('textarea, input:not([type]), input[type="text"], input[type="search"], [contenteditable="true"]') || [])]
    .some(el => el.isContentEditable ? !!el.textContent?.trim() : !!el.value);
const serverAnswers = async () => {
    const response = await fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout(4000) });
    return response.ok && (await response.json()).ok === true;
};
export function holdFailedRoute({ pathname, reload, showError, answers = serverAnswers, typed = typedOnPage, storage = globalThis.sessionStorage, now = Date.now, later = setTimeout, cancel = clearTimeout, holdMs = ROUTE_HOLD_MS }) {
    const started = now();
    let stopped = false, shown = false, timer = null;
    const fail = () => { if (!shown) {
        shown = true;
        showError();
    } };
    const check = async () => {
        const up = await answers().catch(() => false);
        if (stopped)
            return;
        if (up) {
            if (shown && reloadedFor(pathname, now(), storage))
                return;
            if (reloadedFor(pathname, now(), storage) || typed())
                return fail();
            rememberReload(pathname, now(), storage);
            return reload();
        }
        if (now() - started >= holdMs)
            fail();
        timer = later(check, shown ? ROUTE_SLOW_CHECK_MS : ROUTE_CHECK_MS);
    };
    void check();
    return () => { stopped = true; cancel(timer); };
}
let cover = null;
let observingHistory = false;
export function clearDocumentLoading() { cover?.remove(); cover = null; }
export function showDocumentLoading(pathname) {
    clearDocumentLoading();
    cover = document.createElement('div');
    cover.className = 'app-loading-cover k-view';
    cover.innerHTML = appLoadingHtml(pathname);
    document.body.append(cover);
    if (!observingHistory) {
        for (const event of ['pagehide', 'pageshow', 'popstate'])
            addEventListener(event, clearDocumentLoading);
        observingHistory = true;
    }
}
export const BOOT_CAP_MS = 10000;
export function holdShell(root, outlet = () => root, { ready } = {}) {
    const doc = root.ownerDocument, body = doc.body, started = performance.now();
    const hold = doc.createElement('div');
    hold.className = 'app-loading-cover';
    hold.dataset.bootCover = '';
    const scene = root.querySelector(':scope > [data-app-loading]');
    if (scene)
        hold.append(scene);
    else
        hold.innerHTML = appLoadingHtml(globalThis.companyDemoLocation?.pathname || '/');
    body.append(hold);
    body.dataset.booting = '';
    let done = false, frame = 0, waiting = !!ready, revealed;
    ready?.then(() => { waiting = false; }, () => { waiting = false; });
    const mounted = () => {
        const el = outlet();
        return !waiting && !!el?.firstElementChild
            && (!root.querySelector('[data-app-loading]') || !!root.querySelector('[data-route-home]'));
    };
    const release = () => {
        if (done)
            return;
        done = true;
        cancelAnimationFrame(frame);
        delete body.dataset.booting;
        revealed();
        if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
            return hold.remove();
        hold.classList.add('leaving');
        const end = setTimeout(() => hold.remove(), 600);
        hold.addEventListener('transitionend', () => { clearTimeout(end); hold.remove(); }, { once: true });
    };
    const check = now => {
        if (done)
            return;
        if (now - started > BOOT_CAP_MS)
            return release();
        if (mounted())
            return release();
        frame = requestAnimationFrame(check);
    };
    release.revealed = new Promise(resolve => { revealed = resolve; });
    frame = requestAnimationFrame(check);
    return release;
}
