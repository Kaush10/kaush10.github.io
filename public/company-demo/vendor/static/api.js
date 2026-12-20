import { screenRead } from './read-contract.js';
import { reportJaneFault } from './jane-client-faults.js';
import { CompanyTapDevice } from './company-tap-device.js';
import { DeviceActions, ACTION_SEND_TIMEOUT_MS } from './device-actions.js';
import { savedRead, saveRead, clearReadCopies, setCacheScope, cacheScope, clientId, readStreaming, copyState, markCopyUpdated, receiveReading, receiveReadChecks, viewRead, READ_CHECK_MS } from './read-cache.js';
export class ApiError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}
const tapSubscribers = new Set(), readChecks = new Map();
const checkedRead = (path, at) => { readChecks.delete(path); readChecks.set(path, at); while (readChecks.size > 160)
    readChecks.delete(readChecks.keys().next().value); };
export const companyTaps = new CompanyTapDevice({
    storage: { getItem: key => globalThis.localStorage?.getItem(key), setItem: (key, value) => globalThis.localStorage.setItem(key, value) }, scope: cacheScope,
    send: row => networkApi('POST', row.path, row.body, undefined, { actionId: row.id, companyTap: true }),
    changed: event => { tapSubscribers.forEach(fn => fn(event)); globalThis.dispatchEvent?.(new CustomEvent('kaushos:company-tap', { detail: event })); }
});
export const companyTap = (path, body, effect) => companyTaps.enqueue(path, body, effect);
export const onCompanyTaps = fn => { tapSubscribers.add(fn); return () => tapSubscribers.delete(fn); };
let tapRetry = null;
const retryCompanyTaps = () => { clearTimeout(tapRetry); tapRetry = null; if (!companyTaps.rows().some(row => !row.ack))
    return; void companyTaps.flush().finally(() => { if (companyTaps.rows().some(row => !row.ack) && !tapRetry)
    tapRetry = setTimeout(retryCompanyTaps, 5000); }); };
globalThis.addEventListener?.('online', retryCompanyTaps);
globalThis.addEventListener?.('pageshow', retryCompanyTaps);
globalThis.addEventListener?.('storage', event => { if (event.key === 'kaushos.company.taps.v1') {
    tapSubscribers.forEach(fn => fn({}));
    retryCompanyTaps();
} });
onCompanyTaps(() => { if (!tapRetry)
    tapRetry = setTimeout(retryCompanyTaps, 5000); });
const resumeCompanyTaps = () => { if (companyTaps.rows().some(row => !row.ack) && !tapRetry)
    tapRetry = setTimeout(retryCompanyTaps, 0); };
export const refusedSay = ({ refused: { effect }, error }) => error.status === 409 && effect.closed ? `${effect.closed}${effect.text ? ' Your words are back in the box.' : ''}` : error.message;
const wordsBack = async (event) => {
    const effect = event.refused.effect;
    const [{ chatDraft, saveChatDraft, returnedChatDraft }, { toast }] = await Promise.all([import('./chat-memory.js'), import('./ui.js')]);
    if (effect.text && effect.draft) {
        const value = returnedChatDraft(chatDraft(effect.draft), effect);
        saveChatDraft(effect.draft, value.text, value.staged, value);
    }
    toast(refusedSay(event), { tone: 'bad' });
};
function wordsQueue(key, words, { send = row => networkApi('POST', row.path, row.body, undefined, { actionId: row.id, companyTap: true }), settled = () => { } } = {}) {
    const subscribers = new Set();
    const queue = new DeviceActions({ key, dropOnAck: true, words,
        storage: { getItem: key => globalThis.localStorage?.getItem(key), setItem: (key, value) => globalThis.localStorage.setItem(key, value) }, scope: cacheScope, send,
        changed: event => { const row = event.acknowledged || event.refused; if (row)
            settled(row); subscribers.forEach(fn => fn(event)); if (event.refused && !event.kept)
            void wordsBack(event); } });
    let shown = false;
    const on = fn => { subscribers.add(fn); shown = false; return () => subscribers.delete(fn); };
    let timer = null;
    const waiting = () => queue.rows().some(row => !row.ack);
    const retry = () => { clearTimeout(timer); timer = null; if (!waiting())
        return; void queue.flush().finally(() => { if (waiting() && !timer)
        timer = setTimeout(retry, 5000); }); };
    globalThis.addEventListener?.('online', retry);
    globalThis.addEventListener?.('pageshow', retry);
    globalThis.addEventListener?.('storage', event => { if (event.key === key) {
        subscribers.forEach(fn => fn({}));
        retry();
    } });
    on(() => { if (!timer)
        timer = setTimeout(retry, 5000); });
    const resume = () => {
        if (!waiting()) {
            shown = false;
            return;
        }
        if (!shown) {
            shown = true;
            subscribers.forEach(fn => fn({}));
        }
        if (!timer)
            timer = setTimeout(retry, 0);
    };
    return { queue, on, resume };
}
const jane = wordsQueue('kaushos.jane.sends.v1', { locked: 'Unlock this device before sending to Jane.', full: 'Reconnect to send your waiting messages first.', expired: 'This message waited too long to send. Check it and send it again.' });
export const janeSends = jane.queue, onJaneSends = jane.on;
const asks = wordsQueue('kaushos.company.asks.v1', { locked: 'Unlock this device before answering.', full: 'Reconnect to send your waiting answers first.', expired: 'This answer waited too long to send. Check the ask and answer again.' });
export const companyAsks = asks.queue, onCompanyAsks = asks.on;
const fileData = blob => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1] || ''); r.onerror = () => reject(Error('Couldn’t read that file.')); r.readAsDataURL(blob); });
const library = wordsQueue('kaushos.library.v1', { locked: 'Unlock this device before changing the Library.', full: 'Reconnect to send your waiting Library changes first.', expired: 'This change waited too long to send. Check the Library and try again.' }, {
    send: async (row) => {
        let body = row.body;
        if (body.blob) {
            const { readFile } = await import('./device-files.js');
            const blob = await readFile(body.blob).catch(() => null);
            if (!blob)
                throw Object.assign(Error('That file is no longer on this device. Add it again.'), { status: 410 });
            body = { folder: body.folder, name: body.name, data: await fileData(blob) };
        }
        return networkApi('POST', row.path, body, undefined, { actionId: row.id, companyTap: row.path === '/api/library/add' });
    },
    settled: row => { if (row.body?.blob)
        void import('./device-files.js').then(m => m.dropFile(row.body.blob)); }
});
export const libraryQueue = library.queue, onLibraryQueue = library.on;
const games = wordsQueue('kaushos.games.v1', { locked: 'Unlock this device before changing Games.', full: 'Reconnect to send your waiting Games changes first.', expired: 'This change waited too long to send. Check Games and try again.' }, {
    send: row => networkApi(row.effect?.method || 'POST', row.path, row.body, undefined, { actionId: row.id, companyTap: row.path === '/api/games/schedule' })
});
export const gamesQueue = games.queue, onGamesQueue = games.on;
const MOVE_WINDOW = 120000;
const moves = wordsQueue('kaushos.mail.moves.v1', { locked: 'Unlock this device before moving mail.', full: 'Reconnect to finish your waiting moves first.', expired: 'This move waited too long. Choose a destination again.' }, {
    send: async (row) => {
        const e = row.effect, base = '/api/mail/provider/moves', late = Date.now() - row.at > MOVE_WINDOW;
        try {
            if (!late) {
                let { source, revision } = row.body;
                if (source === undefined) {
                    ({ source, revision } = await networkApi('GET', `${base}/source?${new URLSearchParams({ account: e.account, id: e.id, provider: e.provider })}`, undefined, undefined, { fresh: true, timeoutMs: 20000 }));
                    mailMoves.save(mailMoves.all().map(r => r.id === row.id ? { ...r, body: { ...r.body, source, revision } } : r));
                }
                await networkApi('POST', `${base}/intents`, { account: e.account, provider: e.provider, id: e.id, source, revision, actionId: e.actionId, change: e.change });
            }
            return await networkApi('POST', `${base}/apply`, { account: e.account, actionId: e.actionId }, undefined, { timeoutMs: 45000 });
        }
        catch (error) {
            if (late)
                throw Object.assign(Error('The move didn’t start before the PC answered. Choose a destination again.'), { status: 410 });
            throw error;
        }
    }
});
export const mailMoves = moves.queue, onMailMoves = moves.on;
let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => (onUnauthorized = fn);
globalThis.addEventListener?.('kaushos:locked', () => onUnauthorized?.());
const pendingReads = new Set();
let readGeneration = 0;
export function cancelPendingReads({ retainViews = false } = {}) {
    readGeneration++;
    for (const controller of pendingReads)
        controller.abort();
    pendingReads.clear();
    if (!retainViews) {
        viewed.clear();
        retryReads.clear();
    }
    reading.clear();
}
const RETRY_FIRST_MS = 3000, RETRY_MOST_MS = 30000, retrying = new Map();
export const nextReadRetry = wait => wait ? Math.min(RETRY_MOST_MS, wait * 2) : RETRY_FIRST_MS;
const retryable = error => error?.status >= 500 || error?.status === 408 || error?.status === 0 && !/replaced/.test(error?.message || '');
function stopRetry(path) {
    const waiting = retrying.get(path);
    if (!waiting)
        return;
    clearTimeout(waiting.timer);
    retrying.delete(path);
    slowReadsChanged();
}
function retryRead(path, method, body, options, view) {
    if (typeof setTimeout !== 'function')
        return;
    const wait = nextReadRetry(retrying.get(path)?.wait);
    clearTimeout(retrying.get(path)?.timer);
    const timer = setTimeout(() => {
        if (viewed.get(path) !== view || view !== (globalThis.companyDemoLocation?.pathname || '/'))
            return stopRetry(path);
        if (globalThis.document?.hidden)
            return retryRead(path, method, body, options, view);
        void api(method, path, body, options).catch(() => { });
    }, wait);
    retrying.set(path, { timer, wait });
    slowReadsChanged();
}
const reading = new Map();
const viewed = new Map();
const retryReads = new Set();
let watchPath, watchGeneration = 0;
function watchView() {
    const view = globalThis.companyDemoLocation?.pathname || '/';
    if (watchPath !== view) {
        watchPath = view;
        watchGeneration++;
    }
    return { view, generation: watchGeneration };
}
export const READ_TIMEOUT_MS = 45000;
const usableReading = (path, value) => !/^\/api\/company\/people\/S\d+\/chat$/.test(path.split('?')[0]) ||
    !!(value && typeof value.person === 'object' && value.person && Array.isArray(value.items));
export function rewatch(path) { if (path)
    viewed.delete(path);
else
    viewed.clear(); }
export async function resumeReadings(current = () => true) {
    const { view, generation: viewGeneration } = watchView(), generation = readGeneration;
    const active = () => current() && generation === readGeneration && viewGeneration === watchView().generation;
    const paths = [...viewed].filter(([path, seen]) => seen === view && !reading.has(path)).map(([path]) => path).slice(-160);
    const versions = await Promise.all(paths.map(async (path) => [path, (await savedRead(path))?.etag || null]));
    if (!active() || !versions.length)
        return;
    const query = new URLSearchParams({ client: clientId, view, generation: String(viewGeneration), versions: JSON.stringify(versions) });
    const result = await networkApi('GET', `/api/readings/resume?${query}`, undefined, undefined, { timeoutMs: 10000 });
    if (!active())
        return;
    if (!Array.isArray(result?.readings) || !Array.isArray(result?.retry))
        throw new ApiError(502, 'The PC could not confirm these readings.');
    for (const reading of result.readings || [])
        receiveReading(reading);
    const retry = new Set(result.retry);
    if (Array.isArray(result.checks))
        receiveReadChecks(result);
    else
        for (const [path, etag] of versions) {
            if (!etag || retry.has(path))
                continue;
            const saved = await savedRead(path);
            if (active() && saved?.etag === etag)
                saveRead(path, { ...saved, checked: Date.now() });
        }
    if (!active())
        return;
    for (const [path] of versions)
        if (!retry.has(path))
            retryReads.delete(path);
    for (const path of retry)
        if (viewed.get(path) === view)
            retryReads.add(path);
}
async function networkApi(method, path, body, saved, { timeoutMs, fresh = false, actionStatus = false, onProgress, invalidatesReads = true, keepalive = false, actionId, companyTap = false } = {}) {
    timeoutMs ??= method === 'GET' ? READ_TIMEOUT_MS : actionId ? ACTION_SEND_TIMEOUT_MS : undefined;
    const began = Date.now();
    const speedToken = globalThis.kaushosSpeed?.capture();
    if (method !== 'GET' && !path.startsWith('/api/auth/') && copyState().readOnly)
        throw new ApiError(0, 'This is a saved copy. Reconnect to the PC before making changes.');
    const controller = method === 'GET' || Number.isFinite(timeoutMs) && timeoutMs > 0 ? new AbortController() : null;
    const tracked = method === 'GET' && !actionStatus;
    if (controller && tracked)
        pendingReads.add(controller);
    const slow = controller && tracked ? noteSlowRead() : null;
    let timedOut = false;
    const timeout = controller && Number.isFinite(timeoutMs) && timeoutMs > 0 ? setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs) : null;
    const timeoutError = () => { if (path.startsWith('/api/jane/'))
        reportJaneFault({ kind: 'timeout', apiPath: path }); return new ApiError(408, method === 'GET' ? 'This reading is taking too long. Try again.' : 'The PC has not confirmed this change. Check its receipt before trying again.'); };
    try {
        const headers = { 'X-KaushOS': '1' };
        if (method === 'POST' && globalThis.crypto?.randomUUID)
            headers['X-KaushOS-Action'] = actionId || crypto.randomUUID();
        if (companyTap)
            headers['X-KaushOS-Company-Tap'] = '1';
        const retained = method === 'GET' && !fresh && screenRead(path);
        const watched = retained && path !== '/api/jane/resources';
        if (watched) {
            headers['X-KaushOS-Read'] = '1';
            headers['X-KaushOS-Client'] = clientId;
            const watch = watchView();
            headers['X-KaushOS-View'] = watch.view;
            headers['X-KaushOS-View-Generation'] = String(watch.generation);
            if (saved?.etag)
                headers['If-None-Match'] = saved.etag;
        }
        if (body !== undefined)
            headers['Content-Type'] = 'application/json';
        let res;
        try {
            res = await fetch(path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, credentials: 'same-origin', cache: 'no-store', ...(keepalive ? { keepalive: true } : {}), ...(controller ? { signal: controller.signal } : {}) });
        }
        catch {
            if (timedOut)
                throw timeoutError();
            if (controller?.signal.aborted)
                throw new ApiError(0, 'This reading was replaced after reconnecting.');
            throw new ApiError(0, 'Can’t reach the PC. Is it on and connected?');
        }
        if (controller?.signal.aborted)
            throw timedOut ? timeoutError() : new ApiError(0, 'This reading was replaced after reconnecting.');
        const incoming = res.headers?.get?.('X-KaushOS-Cache-Scope');
        if (incoming && (res.ok || res.status === 304))
            setCacheScope(incoming, res.headers?.get?.('X-KaushOS-Cache-Until'));
        const readAge = Number(res.headers?.get?.('X-KaushOS-Read-Age') || 0), checked = Math.min(began, Date.now() - (Number.isFinite(readAge) && readAge >= 0 ? readAge : 0));
        if (res.status === 304 && saved) {
            const next = { ...saved, checked };
            saveRead(path, next);
            checkedRead(path, checked);
            companyTaps.project(path, next.data, checked, true);
            globalThis.kaushosSpeed?.ready(path, speedToken, 'fresh');
            return next.data;
        }
        let data = null;
        try {
            data = await res.json();
        }
        catch {
        }
        if (controller?.signal.aborted)
            throw timedOut ? timeoutError() : new ApiError(0, 'This reading was replaced after reconnecting.');
        if (res.status === 401) {
            clearReadCopies();
            setCacheScope(null);
            if (onUnauthorized && !path.startsWith('/api/auth/'))
                onUnauthorized();
        }
        if (res.status === 423 && path.startsWith('/api/jane/'))
            globalThis.dispatchEvent?.(new Event('kos-jane-room-locked'));
        if (!res.ok) {
            const err = new ApiError(res.status, data?.error || `Request failed (${res.status})`);
            err.fallback = !!data?.fallback;
            err.code = typeof data?.code === 'string' ? data.code : '';
            throw err;
        }
        if (res.status === 202 && /^\/api\/actions\/[a-f0-9-]{36}$/i.test(data?.action?.url || '')) {
            data = await followAction(data, onProgress);
        }
        if (retained && !usableReading(path, data))
            throw new ApiError(502, 'This chat couldn’t load. Try again.');
        if (method === 'GET' && retained)
            globalThis.kaushosSpeed?.ready(path, speedToken, 'fresh');
        if (path === '/api/auth/state' && !data?.authed) {
            const hadCopy = !!cacheScope();
            clearReadCopies();
            setCacheScope(null);
            if (hadCopy)
                onUnauthorized?.();
        }
        if (method !== 'GET' && (invalidatesReads || path.startsWith('/api/auth/'))) {
            cancelPendingReads();
            viewed.clear();
            if (path.startsWith('/api/auth/')) {
                clearReadCopies();
                setCacheScope(null);
            }
        }
        if (retained && cacheScope()) {
            const next = { data, etag: res.headers?.get?.('ETag'), checked };
            saveRead(path, next);
            if (saved && saved.etag !== next.etag) {
                if (watched)
                    markCopyUpdated();
                globalThis.dispatchEvent?.(new CustomEvent('kaushos:data', { detail: { path } }));
            }
        }
        if (method === 'GET') {
            checkedRead(path, checked);
            companyTaps.project(path, data, checked, true);
            resumeCompanyTaps();
            jane.resume();
            asks.resume();
            library.resume();
            games.resume();
            moves.resume();
        }
        return data;
    }
    finally {
        if (timeout !== null)
            clearTimeout(timeout);
        if (controller)
            pendingReads.delete(controller);
        slow?.();
    }
}
const SLOW_READ_MS = 4000;
let slowReads = 0;
const slowReadsChanged = () => globalThis.dispatchEvent?.(new CustomEvent('kaushos:slow-reads', { detail: slowReads + retrying.size }));
function noteSlowRead() {
    if (typeof setTimeout !== 'function')
        return null;
    let counted = false;
    const timer = setTimeout(() => { counted = true; slowReads++; slowReadsChanged(); }, SLOW_READ_MS);
    return () => { clearTimeout(timer); if (counted) {
        slowReads--;
        slowReadsChanged();
    } };
}
async function followAction(receipt, onProgress) {
    const until = Date.now() + 60000, url = receipt.action.url;
    let state = receipt, message;
    while (state.state === 'pending') {
        if (state.message !== message) {
            message = state.message;
            onProgress?.(message);
        }
        if (Date.now() >= until)
            throw new ApiError(408, 'The PC is still handling this request. Check the game’s status before trying again.');
        await new Promise(resolve => setTimeout(resolve, 300));
        state = await networkApi('GET', url, undefined, undefined, { actionStatus: true, timeoutMs: 5000 });
    }
    if (state.state === 'failed')
        throw new ApiError(state.status || 500, state.error || 'The request could not finish.');
    if (state.state !== 'succeeded')
        throw new ApiError(502, 'The PC could not confirm this request. Check the game’s status before trying again.');
    return state.result;
}
export async function api(method, path, body, options) {
    // The in-memory demo has no server push to invalidate a cached reading.
    if (globalThis.companyDemoLocation)
        options = { ...options, fresh: true };
    if (options?.fresh || method !== 'GET' || !screenRead(path)) {
        const value = await networkApi(method, path, body, undefined, options);
        return method === 'GET' ? companyTaps.project(path, value, readChecks.get(path) || 0) : value;
    }
    viewRead(path);
    const speedToken = globalThis.kaushosSpeed?.capture();
    if (!options?.warm)
        globalThis.kaushosSpeed?.read(path);
    const generation = readGeneration, { view, generation: viewGeneration } = watchView();
    const stored = await savedRead(path), saved = stored && usableReading(path, stored.data) ? stored : null;
    if (generation !== readGeneration || viewGeneration !== watchView().generation)
        throw new ApiError(0, 'This reading was replaced after reconnecting.');
    const needsRead = options?.awaitFresh || retryReads.has(path) || !saved || !Number.isFinite(saved.checked) || Date.now() - saved.checked >= READ_CHECK_MS || (!readStreaming() && Date.now() - saved.checked > 1000) || viewed.get(path) !== view;
    if (needsRead && !reading.has(path)) {
        viewed.set(path, view);
        const pending = networkApi(method, path, body, saved, options).then(value => {
            if (generation === readGeneration && reading.get(path) === pending && viewed.get(path) === view)
                retryReads.delete(path);
            stopRetry(path);
            return value;
        }, error => {
            if (generation === readGeneration && reading.get(path) === pending && viewed.get(path) === view) {
                retryReads.add(path);
                if (retryable(error))
                    retryRead(path, method, body, options, view);
                else
                    stopRetry(path);
            }
            throw error;
        }).finally(() => { if (reading.get(path) === pending)
            reading.delete(path); });
        reading.set(path, pending);
        pending.catch(() => { });
    }
    const speedFresh = reading.get(path);
    if (speedFresh)
        void speedFresh.then(() => globalThis.kaushosSpeed?.ready(path, speedToken, 'fresh'), () => { });
    if (speedFresh && viewed.get(path) !== view)
        void speedFresh.then(() => {
            if (generation === readGeneration && view === (globalThis.companyDemoLocation?.pathname || '/'))
                return api(method, path, body, options);
        }).catch(() => { });
    if (saved && !needsRead && !reading.has(path))
        globalThis.kaushosSpeed?.ready(path, speedToken, 'fresh');
    const value = saved && !options?.awaitFresh ? saved.data : await reading.get(path);
    if (options?.warm)
        return undefined;
    const result = companyTaps.project(path, structuredClone(value), saved?.data === value ? saved.checked : readChecks.get(path) || 0);
    globalThis.kaushosSpeed?.ready(path, speedToken, 'copy');
    return result;
}
export const toBuf = (s) => {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++)
        out[i] = bin.charCodeAt(i);
    return out.buffer;
};
export const toB64u = (buf) => {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++)
        bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const FRESH_MS = 4 * 60000;
export const passkeysSupported = () => !!(window.PublicKeyCredential && window.isSecureContext && navigator.credentials);
export const isFresh = (prep) => !!prep && Date.now() - prep.at < FRESH_MS;
export async function prepareRegister() {
    const { id, publicKey } = await api('POST', '/api/auth/webauthn/register/options');
    publicKey.challenge = toBuf(publicKey.challenge);
    publicKey.user.id = toBuf(publicKey.user.id);
    publicKey.excludeCredentials = (publicKey.excludeCredentials || []).map((c) => ({ ...c, id: toBuf(c.id) }));
    return { id, publicKey, at: Date.now() };
}
export async function finishRegister(prep, name) {
    const cred = await navigator.credentials.create({ publicKey: prep.publicKey });
    const credential = {
        id: cred.id,
        rawId: toB64u(cred.rawId),
        type: cred.type,
        transports: typeof cred.response.getTransports === 'function' ? cred.response.getTransports() : [],
        response: { clientDataJSON: toB64u(cred.response.clientDataJSON), attestationObject: toB64u(cred.response.attestationObject) },
    };
    return api('POST', '/api/auth/webauthn/register/verify', { id: prep.id, name, credential });
}
export async function prepareLogin() {
    const { id, publicKey } = await api('POST', '/api/auth/webauthn/login/options');
    publicKey.challenge = toBuf(publicKey.challenge);
    publicKey.allowCredentials = (publicKey.allowCredentials || []).map((c) => ({ ...c, id: toBuf(c.id) }));
    return { id, publicKey, at: Date.now() };
}
export async function finishLogin(prep) {
    const cred = await navigator.credentials.get({ publicKey: prep.publicKey });
    const credential = {
        id: cred.id,
        rawId: toB64u(cred.rawId),
        type: cred.type,
        response: {
            clientDataJSON: toB64u(cred.response.clientDataJSON),
            authenticatorData: toB64u(cred.response.authenticatorData),
            signature: toB64u(cred.response.signature),
            userHandle: cred.response.userHandle ? toB64u(cred.response.userHandle) : null,
        },
    };
    return api('POST', '/api/auth/webauthn/login/verify', { id: prep.id, credential });
}
export function deviceName() {
    const ua = navigator.userAgent;
    if (/iPhone/.test(ua))
        return 'iPhone';
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1))
        return 'iPad';
    if (/Macintosh/.test(ua))
        return 'Mac';
    if (/Android/.test(ua))
        return 'Android phone';
    if (/Windows/.test(ua))
        return 'Windows PC';
    return 'This device';
}
