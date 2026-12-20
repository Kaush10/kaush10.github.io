import { OPEN_SLOW_MS, readFamily, screenId } from './speed-contract.js';
import { createFrameSpeed } from './frame-speed.js';
export function createDeviceSpeed(env = globalThis) {
    const clock = () => env.performance.now();
    let active = null, serial = 0, timer, sending = false, lastFlush = -Infinity, queue = [], device;
    const opened = new Set(), sinceStart = () => clock() - active.start;
    const ua = env.navigator?.userAgent || '';
    const kind = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || /Macintosh/.test(ua) && env.navigator?.maxTouchPoints > 1 ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : 'other';
    try {
        device = env.localStorage.getItem('kaushos.speed-device');
        if (!/^[a-f0-9]{32}$/.test(device || '')) {
            device = env.crypto.randomUUID().replaceAll('-', '');
            env.localStorage.setItem('kaushos.speed-device', device);
        }
    }
    catch {
        device = null;
    }
    const frames = env.document?.defaultView ? createFrameSpeed(env, { device, kind }) : null;
    if (frames)
        env.kaushosFrameSpeed = frames;
    function push(screen, metric, value, cause = 'none') {
        queue.push({ screen, metric, value: Math.min(120000, Math.round(value)), cause, at: Date.now() });
        if (queue.length > 64)
            queue.shift();
        if (!timer)
            timer = env.setTimeout(() => { timer = null; void flush(); }, 12000);
    }
    function event(metric, cause = 'none', value = 1) {
        if (!device || env.document.hidden)
            return;
        push(active?.screen || 'company', metric, value, cause);
    }
    const windows = new Map();
    let windowTimer = null;
    let shownAt = -Infinity;
    const away = entry => Number.isFinite(entry.startTime) && entry.startTime < shownAt;
    function drain() {
        if (windowTimer)
            env.clearTimeout(windowTimer);
        windowTimer = null;
        for (const [screen, worst] of windows)
            for (const [metric, ms] of Object.entries(worst))
                push(screen, metric, ms);
        windows.clear();
    }
    function note(metric, ms) {
        if (!device || !active || env.document.hidden || !(ms > 0))
            return;
        const worst = windows.get(active.screen) || {};
        if (!(worst[metric] >= ms))
            worst[metric] = ms;
        windows.set(active.screen, worst);
        if (!windowTimer)
            windowTimer = env.setTimeout(drain, 10000);
    }
    const watch = (type, take, options = {}) => {
        try {
            new env.PerformanceObserver(list => { for (const entry of list.getEntries())
                take(entry); }).observe({ type, ...options });
        }
        catch { }
    };
    if (env.PerformanceObserver) {
        watch('event', entry => { if (entry.interactionId && !away(entry))
            note('input_ms', entry.duration); }, { durationThreshold: 16 });
        const frames = env.PerformanceObserver.supportedEntryTypes?.includes('long-animation-frame') ? 'long-animation-frame' : 'longtask';
        watch(frames, entry => { if (entry.duration >= 100 && !away(entry))
            note('stall_ms', entry.duration); });
    }
    async function flush() {
        if (!device || !queue.length || sending || clock() - lastFlush < 10000)
            return;
        const batch = queue.splice(0, 32), now = Date.now();
        sending = true;
        lastFlush = clock();
        try {
            const res = await env.fetch('/api/speed/device', { method: 'POST', credentials: 'same-origin', cache: 'no-store', keepalive: true,
                headers: { 'X-KaushOS': '1', 'Content-Type': 'application/json' },
                body: JSON.stringify({ device, kind, events: batch.map(({ at, ...row }) => ({ ...row, age: Math.max(0, Math.min(86400000, now - at)) })) }) });
            if (res.ok && (await res.json()).excluded) {
                queue = [];
                device = null;
            }
            if (res.status === 401)
                queue = [];
        }
        catch { }
        finally {
            sending = false;
        }
    }
    function slowOpen(taskMs, frameMs) {
        const { screen, open, mountMs, codeMs, readMs, slowRead } = active;
        if (mountMs !== null)
            push(screen, 'open_mount_ms', mountMs, open);
        if (codeMs !== null)
            push(screen, 'open_code_ms', codeMs, open);
        if (active.hiddenMs > 0)
            push(screen, 'open_hidden_ms', active.hiddenMs, open);
        if (readMs !== null)
            push(screen, 'open_read_ms', readMs, readFamily(slowRead));
        push(screen, 'open_task_ms', taskMs, open);
        push(screen, 'open_frame_ms', frameMs, open);
    }
    function settle(token) {
        if (!active || token !== active.token || !active.mounted || active.loading || !active.reads.size)
            return;
        env.clearTimeout(active.timer);
        active.timer = env.setTimeout(() => {
            if (!active || token !== active.token || active.loading || env.document.hidden)
                return;
            const taskMs = sinceStart();
            env.requestAnimationFrame(() => {
                if (!active || token !== active.token || active.loading || env.document.hidden)
                    return;
                const frameMs = sinceStart();
                env.requestAnimationFrame(() => {
                    if (!active || active.token !== token || active.loading || env.document.hidden)
                        return;
                    const reads = [...active.reads.values()], ms = Math.min(120000, clock() - active.start);
                    if (active.copyMs === null && reads.every(row => row.copy)) {
                        active.copyMs = ms;
                        event('copy_ms', 'none', ms);
                        if (ms >= OPEN_SLOW_MS)
                            slowOpen(taskMs, frameMs);
                    }
                    if (active.freshMs === null && reads.every(row => row.fresh)) {
                        active.freshMs = ms;
                        event('fresh_ms', 'none', ms);
                    }
                });
            });
        }, 0);
    }
    const api = {
        begin(path) {
            frames?.begin(path);
            if (active)
                env.clearTimeout(active.timer);
            drain();
            const screen = screenId(path);
            active = screen ? { screen, token: ++serial, start: serial === 1 ? 0 : clock(), mounted: false, loading: 0, reads: new Map(), copyMs: null, freshMs: null,
                open: serial === 1 ? 'load' : opened.has(screen) ? 'warm' : 'first', mountMs: null, codeMs: null, readMs: null, slowRead: '', hiddenMs: 0, hiddenAt: env.document?.hidden ? clock() : null } : null;
            if (screen)
                opened.add(screen);
            if (serial === 1 && env.performance.getEntriesByType?.('navigation')?.[0]?.type === 'reload') {
                let cause = 'browser';
                try {
                    cause = env.sessionStorage.getItem('kaushos.speed-reload') || cause;
                    env.sessionStorage.removeItem('kaushos.speed-reload');
                }
                catch { }
                event('reload', ['release', 'manual', 'browser'].includes(cause) ? cause : 'unknown');
            }
        },
        capture: () => active?.token,
        loading(token) { if (active && active.token === token)
            active.loading++; },
        loaded(token) { if (active && active.token === token) {
            active.loading = Math.max(0, active.loading - 1);
            if (!active.loading)
                active.codeMs = sinceStart();
            settle(token);
        } },
        mounted() { if (active) {
            active.mounted = true;
            active.mountMs ??= sinceStart();
            settle(active.token);
        } },
        read(path) { if (active && active.freshMs === null && !active.finished && !active.reads.has(path))
            active.reads.set(path, { copy: false, fresh: false }); },
        finish(token, source = 'fresh') { if (!active || active.token !== token)
            return; active.finished = true; for (const row of active.reads.values())
            row[source === 'copy' ? 'copy' : 'fresh'] = true; settle(token); },
        ready(path, token, source) {
            if (!active || active.token !== token)
                return;
            const row = active.reads.get(path);
            if (!row)
                return;
            if (source === 'copy') {
                if (!row.copy) {
                    active.readMs = sinceStart();
                    active.slowRead = path;
                }
                row.copy = true;
            }
            else
                row.fresh = true;
            settle(token);
        },
        event,
        reload(cause) { try {
            env.sessionStorage.setItem('kaushos.speed-reload', cause);
        }
        catch { } void flush(); },
        snapshot: () => active && ({ screen: active.screen, copyMs: active.copyMs, freshMs: active.freshMs, mounted: active.mounted, loading: active.loading,
            reads: active.reads.size, copyReady: [...active.reads.values()].filter(row => row.copy).length, freshReady: [...active.reads.values()].filter(row => row.fresh).length }),
        flush,
    };
    env.addEventListener?.('pagehide', () => { drain(); void flush(); });
    env.document?.addEventListener?.('visibilitychange', () => {
        if (active && env.document.hidden)
            active.hiddenAt ??= clock();
        else if (active?.hiddenAt != null) {
            active.hiddenMs += clock() - active.hiddenAt;
            active.hiddenAt = null;
        }
        if (env.document.hidden) {
            drain();
            void flush();
        }
        else
            shownAt = clock();
    });
    env.addEventListener?.('pageshow', event => { if (event?.persisted)
        shownAt = clock(); });
    return api;
}
if (globalThis.document?.defaultView)
    globalThis.kaushosSpeed = createDeviceSpeed();
