import { emitter } from './ui.js';
import { cancelPendingReads, resumeReadings, rewatch } from './api.js';
import { clientId, receiveReading, receiveReadChecks, setReadStreaming, releaseVersion, savedRead, saveRead, clearReadCopies, setCacheScope } from './read-cache.js';
export const live = emitter();
export const store = { connection: 'idle', lastSeen: 0, disconnectedAt: 0, moving: false, busy: false, updateReady: false, status: null, jane: { connected: false, known: false, state: 'offline', conversation: null, queue: [] } };
const PASS = ['requests', 'sections', 'agents', 'company', 'people', 'turn', 'said', 'launcher', 'motion', 'music', 'music-keep', 'music-story', 'chat-drafts', 'money', 'jane-room'];
let es = null;
let retry = null;
let active = false;
let locked = null;
let opening = null;
let probe = null;
let paused = false;
let resumedAt = 0;
let release = releaseVersion;
let updatePending = false;
let updateTimer = null;
let releaseProbe = null;
let heartbeatTimer = null;
let lateTimer = null;
let cameBack = false;
let checkedRelease = null;
let lastInput = 0;
let composing = false;
let attempts = 0, statusSavedAt = 0;
let speedConnects = 0;
const pendingChanges = new Set();
export function holdPageForChange(owner, pending) {
    if (pending)
        pendingChanges.add(owner);
    else
        pendingChanges.delete(owner);
}
let assetSources = {};
try {
    assetSources = JSON.parse(globalThis.document?.querySelector?.('meta[name="kaushos-asset-sources"]')?.content || '{}');
}
catch { }
globalThis.performance?.setResourceTimingBufferSize?.(2000);
const visible = () => !globalThis.document?.hidden && !paused;
const QUIET_MS = 2000;
const UPDATE_STILL_MS = 180000;
const STREAM_SILENCE_MS = 45000;
const STREAM_LATE_MS = 26000;
function hasDraft() {
    if (pendingChanges.size)
        return true;
    if (globalThis.document?.querySelector?.('[data-tray]:not([hidden]) > *'))
        return true;
    return [...(globalThis.document?.querySelectorAll?.('textarea, input, [contenteditable="true"]') || [])].some((el) => {
        if (el.isContentEditable)
            return !!el.textContent?.trim();
        if (el.tagName === 'TEXTAREA')
            return !!el.value;
        if (el.type === 'file')
            return !!el.files?.length;
        if (['hidden', 'button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color'].includes(el.type))
            return false;
        return !!el.value && el.value !== el.defaultValue;
    });
}
function scheduleUpdate() {
    clearTimeout(updateTimer);
    updateTimer = null;
    if (!updatePending || !active || !visible())
        return;
    updateTimer = setTimeout(() => {
        updateTimer = null;
        if (!updatePending || !active || !visible())
            return;
        if (composing || Date.now() - lastInput < UPDATE_STILL_MS || hasDraft())
            return scheduleUpdate();
        applyUpdate();
    }, QUIET_MS);
}
export function applyUpdate() {
    if (!updatePending || composing || hasDraft())
        return false;
    updatePending = false;
    store.updateReady = false;
    store.moving = true;
    live.emit('connection', store.connection);
    globalThis.kaushosSpeed?.reload('release');
    globalThis.companyDemoLocation.reload();
    return true;
}
function updateWaiting(waiting) {
    if (store.updateReady === waiting)
        return;
    store.updateReady = waiting;
    live.emit('connection', store.connection);
}
async function checkRelease(current) {
    releaseProbe?.abort();
    const controller = releaseProbe = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
        const response = await fetch('/api/health', { cache: 'no-store', signal: controller.signal });
        if (!response.ok)
            return;
        const health = await response.json();
        if (!current() || controller.signal.aborted || health.ok !== true || typeof health.release !== 'string' || !health.release)
            return;
        if (release === null)
            release = health.release;
        if (health.release === release) {
            checkedRelease = health.release;
            updatePending = cameBack = false;
            updateWaiting(false);
            scheduleUpdate();
            return;
        }
        const loaded = new Map();
        for (const entry of globalThis.performance?.getEntriesByType?.('resource') || []) {
            const url = new URL(entry.name, globalThis.companyDemoLocation.href);
            if (url.origin === globalThis.companyDemoLocation.origin && /\.(?:js|css)$/.test(url.pathname) && /^h1-/.test(url.searchParams.get('v') || ''))
                loaded.set(url.pathname, url.searchParams.get('v'));
        }
        if (!loaded.size)
            return;
        const query = new URLSearchParams();
        for (const path of loaded.keys())
            query.append('path', path);
        const versions = await fetch(`/api/assets/versions?${query}`, { cache: 'no-store', signal: controller.signal });
        if (!versions.ok)
            return;
        const result = await versions.json();
        if (!current() || controller.signal.aborted || result.release !== health.release)
            return;
        checkedRelease = health.release;
        updatePending = [...loaded].some(([path, hash]) => {
            const file = path.startsWith('/static/') ? 'public/' + path.slice(8) : path.startsWith('/ds/') ? 'design/' + path.slice(4) : 'public' + path;
            return assetSources[file] && Object.hasOwn(result.sources || {}, path) ? assetSources[file] !== result.sources[path] : result.versions?.[path] && result.versions[path] !== hash;
        });
        updateWaiting(updatePending);
        if (cameBack) {
            cameBack = false;
            if (applyUpdate())
                return;
        }
        scheduleUpdate();
    }
    catch { }
    finally {
        clearTimeout(timeout);
        if (releaseProbe === controller)
            releaseProbe = null;
    }
}
for (const type of ['input', 'keydown', 'pointerdown', 'submit', 'compositionstart', 'compositionend']) {
    globalThis.document?.addEventListener?.(type, () => {
        lastInput = Date.now();
        if (type === 'compositionstart')
            composing = true;
        if (type === 'compositionend')
            composing = false;
        scheduleUpdate();
    }, true);
}
let slowReads = 0, lateStream = false;
function busyNow() {
    const busy = slowReads > 0 || lateStream;
    if (store.busy === busy)
        return;
    store.busy = busy;
    live.emit('connection', store.connection);
}
const streamLate = late => { lateStream = late; busyNow(); };
globalThis.addEventListener?.('kaushos:slow-reads', e => { slowReads = e.detail || 0; busyNow(); });
function connection(state) {
    if (state === 'connected') {
        store.lastSeen = Date.now();
        store.disconnectedAt = 0;
        store.moving = false;
    }
    else if (state !== 'idle' && !store.disconnectedAt)
        store.disconnectedAt = Date.now();
    store.connection = state;
    live.emit('connection', state);
}
function closeStream() {
    setReadStreaming(false);
    clearTimeout(heartbeatTimer);
    clearTimeout(lateTimer);
    heartbeatTimer = lateTimer = null;
    clearTimeout(updateTimer);
    updateTimer = null;
    releaseProbe?.abort();
    releaseProbe = null;
    clearTimeout(retry);
    clearTimeout(opening);
    retry = opening = null;
    probe?.abort();
    probe = null;
    es?.close();
    es = null;
}
export function connect(onLocked) {
    if (speedConnects++)
        globalThis.kaushosSpeed?.event('reconnect', attempts ? 'network' : 'resume');
    active = true;
    locked = onLocked;
    closeStream();
    if (!visible())
        return;
    connection('checking');
    const source = es = new EventSource(`/api/events?client=${encodeURIComponent(clientId)}`);
    let failedStream = false;
    const owns = () => es === source && active && visible();
    const current = () => owns() && !failedStream;
    if (!store.status)
        void savedRead('/api/status').then(copy => { if (current() && !store.status && copy) {
            store.status = copy.data;
            live.emit('status', store.status);
        } });
    async function failed() {
        if (!current())
            return;
        failedStream = true;
        clearTimeout(heartbeatTimer);
        heartbeatTimer = null;
        clearTimeout(opening);
        opening = null;
        setReadStreaming(false);
        cancelPendingReads({ retainViews: true });
        connection('unreachable');
        live.emit('down');
        if (probe || retry)
            return;
        source.close();
        const controller = probe = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        try {
            const s = await (await fetch('/api/auth/state', { cache: 'no-store', signal: controller.signal })).json();
            if (owns() && s.authed === false) {
                clearReadCopies();
                setCacheScope(null);
                return locked?.();
            }
        }
        catch { }
        finally {
            clearTimeout(timeout);
            if (probe === controller)
                probe = null;
        }
        if (owns())
            retry = setTimeout(() => connect(locked), Math.min(30000, 1000 * 2 ** Math.min(attempts++, 5)));
    }
    const heartbeat = () => {
        clearTimeout(heartbeatTimer);
        clearTimeout(lateTimer);
        streamLate(false);
        heartbeatTimer = setTimeout(() => { heartbeatTimer = null; if (current())
            return failed(); }, STREAM_SILENCE_MS);
        lateTimer = setTimeout(() => { if (current())
            streamLate(true); }, STREAM_LATE_MS);
    };
    opening = setTimeout(() => { if (current()) {
        source.close();
        return failed();
    } }, 30000);
    es.addEventListener('open', () => {
        if (!current())
            return;
        clearTimeout(opening);
        opening = null;
        heartbeat();
        setReadStreaming(true);
        const resumed = ok => { if (!current())
            return; if (!ok)
            rewatch(); attempts = 0; connection('connected'); live.emit('open'); };
        void resumeReadings(current).then(() => resumed(true), error => error?.status === 401 ? void failed() : resumed(false));
        void checkRelease(current);
        live.emit('resumed');
    });
    es.addEventListener('heartbeat', (e) => {
        if (!current())
            return;
        heartbeat();
        const check = JSON.parse(e.data), identity = check.release;
        receiveReadChecks(check);
        if (typeof identity === 'string' && identity && identity !== checkedRelease && !releaseProbe)
            void checkRelease(current);
    });
    es.addEventListener('status', (e) => {
        if (!current())
            return;
        store.status = JSON.parse(e.data);
        store.lastSeen = Date.now();
        const persist = Date.now() - statusSavedAt >= 60000;
        saveRead('/api/status', { data: store.status, checked: Date.now() }, { persist });
        if (persist)
            statusSavedAt = Date.now();
        live.emit('status', store.status);
    });
    es.addEventListener('reading', (e) => { if (current())
        receiveReading(JSON.parse(e.data)); });
    es.addEventListener('moved', () => { if (!current())
        return; store.moving = true; live.emit('connection', store.connection); setTimeout(() => { if (current())
        connect(locked); }, Math.random() * 500); });
    es.addEventListener('jane', (e) => {
        if (!current())
            return;
        const ev = JSON.parse(e.data);
        const j = store.jane;
        if (ev.type === 'live')
            Object.assign(j, { known: true, connected: ev.connected, state: ev.state, conversation: ev.conversation, queue: ev.queue || [] });
        if (ev.type === 'state')
            Object.assign(j, { known: true, state: ev.state, connected: ev.state !== 'offline' });
        if (ev.type === 'turn') {
            j.conversation = ev.turn.conversation;
            if (ev.phase === 'queued')
                j.queue = [...j.queue, { id: ev.turn.id, conversation: ev.turn.conversation, text: ev.turn.text }];
            else
                j.queue = j.queue.filter((t) => t.id !== ev.turn.id);
        }
        live.emit('jane', ev);
    });
    for (const type of PASS)
        es.addEventListener(type, (e) => { if (current())
            live.emit(type, JSON.parse(e.data)); });
    es.addEventListener('error', failed);
}
export const disconnect = () => {
    active = false;
    closeStream();
    connection('idle');
};
export function resume() {
    if (!active || !visible())
        return;
    if (es && es.readyState !== EventSource.CLOSED && Date.now() - resumedAt < 250)
        return;
    resumedAt = Date.now();
    cancelPendingReads({ retainViews: true });
    connect(locked);
}
globalThis.addEventListener?.('pagehide', () => {
    paused = true;
    cancelPendingReads({ retainViews: true });
    closeStream();
});
globalThis.addEventListener?.('pageshow', (event) => {
    const restoring = paused || event.persisted;
    paused = false;
    if (!restoring)
        return;
    resume();
});
globalThis.document?.addEventListener?.('visibilitychange', () => {
    if (document.hidden) {
        cancelPendingReads({ retainViews: true });
        closeStream();
    }
    else {
        cameBack = updatePending;
        resume();
    }
});
globalThis.addEventListener?.('online', resume);
globalThis.addEventListener?.('offline', () => {
    if (!active)
        return;
    closeStream();
    connection('unreachable');
    live.emit('down');
});
export function liveRefresh(load, reads, { paths = false, reconnect = false } = {}) {
    let timer = null, closed = false, busy = false, again = false, all = false;
    const changed = new Set();
    const wants = typeof reads === 'function' ? reads : typeof reads === 'string' || Array.isArray(reads) ? path => [].concat(reads).some(prefix => String(path || '').startsWith(prefix)) : null;
    const run = async () => {
        if (closed || globalThis.document?.hidden)
            return;
        if (busy) {
            again = true;
            return;
        }
        busy = true;
        const changes = all ? undefined : [...changed];
        all = false;
        changed.clear();
        try {
            if (paths)
                await load(changes);
            else
                await load();
        }
        catch { }
        finally {
            busy = false;
            if (again) {
                again = false;
                queue();
            }
        }
    };
    const queue = () => { if (!closed && !timer)
        timer = setTimeout(() => { timer = null; void run(); }, 80); };
    const data = event => {
        const { path } = event?.detail || {};
        if (!path) {
            all = true;
            changed.clear();
        }
        else if (!wants || wants(String(path))) {
            if (!all)
                changed.add(path);
        }
        else
            return;
        queue();
    };
    globalThis.addEventListener?.('kaushos:data', data);
    const reveal = () => { if (!globalThis.document?.hidden && (all || changed.size))
        queue(); };
    globalThis.document?.addEventListener?.('visibilitychange', reveal);
    const offOpen = reconnect ? live.on('open', () => { all = true; changed.clear(); queue(); }) : null;
    return () => { closed = true; clearTimeout(timer); offOpen?.(); globalThis.removeEventListener?.('kaushos:data', data); globalThis.document?.removeEventListener?.('visibilitychange', reveal); };
}
