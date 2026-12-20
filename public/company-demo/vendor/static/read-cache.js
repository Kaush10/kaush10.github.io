export { READ_CHECK_MS } from './read-contract.js';
export const clientId = globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2);
export const releaseVersion = globalThis.document?.querySelector?.('meta[name="kaushos-release"]')?.content || new URL(import.meta.url).searchParams.get('v') || null;
let scope = null, epoch = 0, dbPromise = null;
let streaming = false;
let readOnly = false, updatedAt = 0;
let screenView = null;
const screenPaths = new Set();
export function viewRead(path) {
    const view = globalThis.companyDemoLocation?.pathname || '/';
    if (screenView !== view) {
        screenView = view;
        screenPaths.clear();
    }
    screenPaths.add(path);
}
let markerAt = 0;
const markerKey = 'kaushos.device-copy';
const serviceWorker = () => { try {
    return globalThis.navigator?.serviceWorker;
}
catch {
    return null;
} };
export const copyState = () => {
    const checks = screenView === (globalThis.companyDemoLocation?.pathname || '/') ? [...screenPaths].map(path => copies.get(path)?.checked).filter(at => Number.isFinite(at) && at > 0) : [];
    return { readOnly, updatedAt, checkedAt: checks.length ? Math.min(...checks) : 0 };
};
const copyChanged = () => globalThis.dispatchEvent?.(new CustomEvent('kaushos:copy'));
export function markCopyUpdated() { updatedAt = Date.now(); copyChanged(); }
export const readStreaming = () => streaming;
export const setReadStreaming = value => { streaming = value; };
const copies = new Map();
export const cacheScope = () => scope;
export const cacheEpoch = () => epoch;
export function setCacheScope(next, until) {
    readOnly = false;
    try {
        if (!next)
            globalThis.localStorage?.removeItem(markerKey);
        else if (Number(until) > Date.now() && (scope !== next || Date.now() - markerAt > 60000)) {
            globalThis.localStorage?.setItem(markerKey, JSON.stringify({ scope: next, until: Number(until), release: releaseVersion }));
            markerAt = Date.now();
        }
    }
    catch { }
    copyChanged();
    if (scope === next)
        return;
    scope = next;
    epoch++;
    copies.clear();
    serviceWorker()?.controller?.postMessage({ type: 'kaushos:scope', scope });
}
export function restoreCacheScope() {
    try {
        const marker = JSON.parse(globalThis.localStorage?.getItem(markerKey) || 'null');
        const compatible = typeof marker?.scope === 'string' && marker.scope.endsWith(':read-v1');
        if (!marker?.scope || !compatible && marker.release !== releaseVersion || marker.until <= Date.now())
            return false;
        scope = marker.scope;
        epoch++;
        copies.clear();
        readOnly = true;
        serviceWorker()?.controller?.postMessage({ type: 'kaushos:scope', scope });
        return true;
    }
    catch {
        return false;
    }
}
globalThis.addEventListener?.('storage', event => {
    if (event.key === markerKey && scope && !event.newValue) {
        setCacheScope(null);
        clearReadCopies();
        globalThis.dispatchEvent?.(new CustomEvent('kaushos:locked'));
    }
});
serviceWorker()?.addEventListener?.('controllerchange', () => serviceWorker()?.controller?.postMessage({ type: 'kaushos:scope', scope }));
function database() {
    if (!globalThis.indexedDB)
        return Promise.resolve(null);
    return dbPromise ||= new Promise(resolve => {
        const req = indexedDB.open('kaushos-screen-copies', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('copies');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
    });
}
export async function savedRead(path) {
    if (!scope)
        return null;
    if (copies.has(path))
        return copies.get(path);
    const expected = epoch, key = `${scope}\n${path}`, db = await database();
    if (expected !== epoch)
        return null;
    if (copies.has(path))
        return copies.get(path);
    if (!db)
        return null;
    const value = await new Promise(resolve => {
        const req = db.transaction('copies').objectStore('copies').get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
    });
    if (expected !== epoch)
        return null;
    if (copies.has(path))
        return copies.get(path);
    if (value)
        copies.set(path, value);
    return value;
}
export function saveRead(path, value, { persist = true } = {}) {
    if (!scope)
        return;
    const prior = copies.get(path);
    copies.set(path, value);
    copyChanged();
    if (!persist || prior?.etag && prior.etag === value.etag)
        return;
    const expected = epoch, key = `${scope}\n${path}`;
    void database().then(db => {
        if (!db || expected !== epoch)
            return;
        try {
            db.transaction('copies', 'readwrite').objectStore('copies').put(value, key);
        }
        catch { }
    });
}
export function clearReadCopies() {
    epoch++;
    copies.clear();
    screenPaths.clear();
    screenView = null;
    void database().then(db => { try {
        db?.transaction('copies', 'readwrite').objectStore('copies').clear();
    }
    catch { } });
}
export function receiveReadChecks({ scope: incoming, checks } = {}) {
    if (!scope || incoming !== scope || !Array.isArray(checks))
        return;
    let changed = false;
    for (const row of checks) {
        if (!Array.isArray(row) || row.length !== 3)
            continue;
        const [path, etag, age] = row, prior = copies.get(path);
        if (!prior || !etag || prior.etag !== etag || !Number.isFinite(age) || age < 0)
            continue;
        const checked = Date.now() - age;
        if (checked > (prior.checked || 0)) {
            copies.set(path, { ...prior, checked });
            changed = true;
        }
    }
    if (changed)
        copyChanged();
}
export function receiveReading({ scope: incoming, path, value, etag, removed, ageMs = 0 }) {
    if (!scope || incoming !== scope)
        return;
    const checked = Date.now() - (Number.isFinite(ageMs) && ageMs >= 0 ? ageMs : 0);
    if (!removed)
        globalThis.kaushosSpeed?.ready(path, globalThis.kaushosSpeed?.capture(), 'fresh');
    if (!removed && etag && copies.get(path)?.etag === etag) {
        saveRead(path, { ...copies.get(path), checked });
        return;
    }
    if (removed) {
        clearReadCopies();
    }
    else {
        const prior = copies.get(path);
        saveRead(path, { data: value, etag, checked });
        if (prior && prior.etag !== etag)
            markCopyUpdated();
    }
    globalThis.dispatchEvent?.(new CustomEvent('kaushos:data', { detail: { path, removed: !!removed } }));
}
