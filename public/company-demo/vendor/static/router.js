import { appPath, crossesDocument } from './app-contract.js';
import { appLoadingHtml, appRecoveryHtml, clearDocumentLoading, holdFailedRoute, routeOpened, showDocumentLoading } from './app-loading.js';
import { appFor } from './app-catalog.js';
import { syncFrameMarks } from './frame-marks.js';
import { companyBase, companyParent } from './company-navigation.js';
import { installInternalLinks } from './internal-links.js';
import { settingsParent } from './settings-schema.js';
import { appPlaces } from './screen-registry.js';
import './device-speed.js';
import { chatDraftBack } from './chat-memory.js';
import { reportJaneFault } from './jane-client-faults.js';
const routes = [];
const listeners = new Set();
const leaving = new Set();
let current = null;
let root = null;
let navigationSession = null;
const navigationDepth = () => history.state?.kaushosNavigation?.session === navigationSession
    ? Math.max(0, Number(history.state.kaushosNavigation.depth) || 0) : 0;
const roomStart = () => history.state?.kaushosNavigation?.session === navigationSession
    ? Number(history.state.kaushosNavigation.roomStart) || 0 : 0;
const newEntryKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
const navigationState = (depth, entry = 0, key = history.state?.kaushosNavigation?.key || newEntryKey()) => ({ ...history.state, kaushosNavigation: { session: navigationSession, depth, roomStart: entry, key } });
export function addRoute(pattern, mount) {
    routes.push({ pattern, mount });
}
export function lazyRoute(load) {
    let ready = null, pending = null;
    const prepare = () => pending ||= (Promise.resolve().then(load).then(mount => { ready = mount; return mount; }).catch(error => { pending = null; reportJaneFault({ kind: 'module' }); throw error; }));
    const route = (root, params) => {
        if (ready) {
            const off = ready(root, params);
            syncFrameMarks();
            globalThis.kaushosSpeed?.mounted();
            return off;
        }
        const speedToken = globalThis.kaushosSpeed?.capture();
        globalThis.kaushosSpeed?.loading(speedToken);
        let disposed = false, cleanup = null, reloadButton = null, stopHold = null;
        const reload = () => { globalThis.kaushosSpeed?.reload('manual'); globalThis.companyDemoLocation.reload(); };
        root.innerHTML = appLoadingHtml(globalThis.companyDemoLocation.pathname);
        prepare().then(mount => {
            if (disposed)
                return;
            const off = mount(root, params);
            syncFrameMarks();
            globalThis.kaushosSpeed?.loaded(speedToken);
            routeOpened();
            if (disposed)
                off?.();
            else
                cleanup = off;
        }).catch(error => {
            if (disposed)
                return;
            console.error('Could not open screen', globalThis.companyDemoLocation.pathname, error);
            const pathname = globalThis.companyDemoLocation.pathname;
            root.innerHTML = appLoadingHtml(pathname, { home: true });
            stopHold = holdFailedRoute({ pathname,
                reload: () => { globalThis.kaushosSpeed?.reload('release'); globalThis.companyDemoLocation.reload(); },
                showError: () => {
                    root.innerHTML = appRecoveryHtml(pathname);
                    reloadButton = root.querySelector('[data-route-reload]');
                    reloadButton.addEventListener('click', reload);
                } });
        });
        return () => {
            if (disposed)
                return;
            disposed = true;
            stopHold?.();
            reloadButton?.removeEventListener('click', reload);
            const off = cleanup;
            cleanup = null;
            off?.();
        };
    };
    route.prefetch = prepare;
    return route;
}
export function prefetch(path) {
    const target = new URL(path, globalThis.companyDemoLocation.href);
    if (target.origin !== globalThis.companyDemoLocation.origin || globalThis.navigator?.connection?.saveData)
        return;
    target.pathname = appPath(target.pathname);
    if (crossesDocument(target.pathname, document.documentElement.dataset.app || 'kaushos')) {
        globalThis.navigator?.serviceWorker?.controller?.postMessage({ type: 'kaushos:prefetch', path: target.pathname });
        return;
    }
    for (const r of redirects) {
        const m = r.pattern.exec(target.pathname);
        if (m) {
            prefetch(r.to(m));
            return;
        }
    }
    routes.find(r => r.pattern.test(target.pathname))?.mount.prefetch?.().catch(() => { });
}
const redirects = [];
export function addRedirect(pattern, to) {
    redirects.push({ pattern, to });
}
export function onRoute(fn, { before = false } = {}) {
    const group = before ? leaving : listeners;
    group.add(fn);
    return () => group.delete(fn);
}
let listening = false;
export function start(el) {
    root = el;
    if (listening)
        return render();
    listening = true;
    const saved = history.state?.kaushosNavigation;
    navigationSession = saved?.session || (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
    history.replaceState(navigationState(navigationDepth(), roomStart()), '');
    addEventListener('popstate', event => { if (!chatDraftBack(event))
        render(); });
    installInternalLinks({ navigate, prefetch, onRoute });
    render();
}
export function navigate(path, { replace = false, inPlace = false } = {}) {
    const target = new URL(path, globalThis.companyDemoLocation.href);
    target.pathname = appPath(target.pathname);
    if (target.origin !== globalThis.companyDemoLocation.origin || !globalThis.companyDemoRoute(target.pathname)) return;
    path = target.pathname + target.search + target.hash;
    if (path === globalThis.companyDemoLocation.pathname + globalThis.companyDemoLocation.search + globalThis.companyDemoLocation.hash)
        return;
    if (companyBase(globalThis.companyDemoLocation.pathname) && companyBase(target.pathname))
        replace = true;
    const app = appFor(target.pathname), same = app.id === appFor(globalThis.companyDemoLocation.pathname).id;
    const places = appPlaces(app.id).filter(p => p.href).map(p => p.href.replace(/\/$/, ''));
    if (same && !['jane', 'money'].includes(app.id) && places.includes(globalThis.companyDemoLocation.pathname.replace(/\/$/, '')) && places.includes(target.pathname.replace(/\/$/, '')))
        replace = true;
    const depth = navigationDepth() + (replace ? 0 : 1);
    const entry = appFor(target.pathname).id === appFor(globalThis.companyDemoLocation.pathname).id ? roomStart() : depth;
    history[replace ? 'replaceState' : 'pushState'](navigationState(depth, entry, replace ? history.state?.kaushosNavigation?.key : newEntryKey()), '', path);
    if (inPlace && same) {
        for (const fn of listeners)
            fn(globalThis.companyDemoLocation.pathname);
        syncFrameMarks();
    }
    else
        render();
}
export function pushRoomState(state) {
    history.pushState({ ...navigationState(navigationDepth() + 1, roomStart(), newEntryKey()), ...state }, '', globalThis.companyDemoLocation.href);
}
const roomParent = path => settingsParent(path) ?? companyParent(path) ?? (/^\/jane\/(?:settings|activity|library)(?:\/|$)/.test(path) ? '/jane' : null);
export function goBack(fallback = '/') {
    const parent = roomParent(globalThis.companyDemoLocation.pathname);
    const detour = settingsParent(globalThis.companyDemoLocation.pathname) !== null && navigationDepth() > 0;
    if (parent && parent !== '/' && navigationDepth() <= roomStart() && !detour)
        return navigate(parent, { replace: true });
    if (navigationDepth() > 0)
        history.back();
    else
        navigate(fallback, { replace: true });
}
export function goRoomBack() {
    const parent = roomParent(globalThis.companyDemoLocation.pathname);
    if (parent && parent !== '/')
        return goBack(parent);
    const entry = roomStart(), depth = navigationDepth();
    if (entry > 0 && entry <= depth)
        history.go(entry - depth - 1);
    else
        navigate('/', { replace: true });
}
function render() {
    for (const fn of leaving)
        fn();
    current?.();
    current = null;
    for (const r of redirects) {
        const m = r.pattern.exec(globalThis.companyDemoLocation.pathname);
        if (m)
            return navigate(r.to(m) + globalThis.companyDemoLocation.search + globalThis.companyDemoLocation.hash, { replace: true });
    }
    for (const r of routes) {
        const m = r.pattern.exec(globalThis.companyDemoLocation.pathname);
        if (m) {
            window.scrollTo(0, 0);
            root?.scrollTo?.(0, 0);
            globalThis.kaushosSpeed?.begin(globalThis.companyDemoLocation.pathname);
            current = r.mount(root, m.slice(1)) || null;
            globalThis.kaushosSpeed?.mounted();
            for (const fn of listeners)
                fn(globalThis.companyDemoLocation.pathname);
            syncFrameMarks();
            return;
        }
    }
    navigate('/', { replace: true });
}
export function stop() {
    current?.();
    current = null;
}
