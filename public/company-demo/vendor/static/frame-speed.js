import { screenId, percentile } from './speed-contract.js';
const WINDOW = 60000, COOLDOWN = 10 * 60000, KEY = 'kaushos.frame-speed.v1';
const round = n => Math.round(n * 100) / 100;
const stats = values => values.length ? { count: values.length, p50: round(percentile(values, .5)), p95: round(percentile(values, .95)), max: round(Math.max(...values)) } : null;
export function frameBrowser(nav) {
    const ua = nav?.userAgent || '';
    const hit = /\b(Edg|CriOS|Chrome|FxiOS|Firefox|Version)\/([\d.]+)/.exec(ua);
    const browser = ({ Edg: 'Edge', CriOS: 'Chrome', Chrome: 'Chrome', FxiOS: 'Firefox', Firefox: 'Firefox', Version: 'Safari' })[hit?.[1]] || 'other';
    const os = /(?:CPU(?: iPhone)? OS|iPhone OS|Mac OS X|Android) ([\d_.]+)/.exec(ua)?.[1]?.replaceAll('_', '.') || '';
    return { browser, version: (hit?.[2] || '').split('.').slice(0, 3).join('.'), os: os.split('.').slice(0, 3).join('.') };
}
export function createFrameSpeed(env, { device, kind }) {
    const doc = env.document, now = () => env.performance.now();
    let screen, run, arm, lastAttempt = -Infinity;
    const listeners = [];
    function listen(target, type, fn, options) { target?.addEventListener?.(type, fn, options); listeners.push(() => target?.removeEventListener?.(type, fn, options)); }
    function group(action, id = screen) {
        if (!run || !id)
            return null;
        const key = `${id}:${action}`;
        if (!run.groups.has(key) && run.groups.size < 16)
            run.groups.set(key, { screen: id, action, intervals: [], delay: [], next: [] });
        return run.groups.get(key);
    }
    function actionFor(target) {
        if (screen === 'money') {
            if (target?.closest?.('.tabwrap'))
                return 'money-strip';
            if (target?.closest?.('.screens'))
                return target.classList?.contains('screens') ? 'money-pages' : 'scroll';
            if (target?.closest?.('.side [data-nav]'))
                return 'money-tab';
        }
        return 'input';
    }
    function touch(action) { if (run) {
        run.action = action;
        run.until = now() + 900;
    } }
    function input(e) {
        if (!run || !e.isTrusted)
            return;
        const at = now();
        touch(actionFor(e.target));
        if (run.action === 'money-strip')
            run.stripUntil = at + 900;
        let stamp = e.timeStamp;
        if (stamp > 1e12)
            stamp -= env.performance.timeOrigin;
        if (!Number.isFinite(stamp) || stamp < 0 || stamp > at || at - stamp > WINDOW)
            return;
        const row = group(run.action);
        if (row && row.delay.length < 600)
            row.delay.push(at - stamp);
        if (!run.input && row)
            run.input = { row, stamp };
    }
    function scroll(e) {
        if (!run)
            return;
        if (now() < run.stripUntil)
            return;
        touch(screen === 'money' && e.target?.classList?.contains('screens') ? 'money-pages' : 'scroll');
    }
    function frame(stamp) {
        if (!run)
            return;
        if (doc.hidden) {
            void finish('hidden');
            return;
        }
        const action = stamp < run.until ? run.action : 'idle';
        if (run.previous != null && run.samples < 8000) {
            const delta = stamp - run.previous;
            const row = group(run.previousAction, run.previousScreen);
            if (row && delta > 0 && delta <= WINDOW) {
                row.intervals.push(delta);
                run.samples++;
            }
        }
        if (run.input) {
            const { row, stamp: inputAt } = run.input;
            if (row.next.length < 600)
                row.next.push(Math.max(0, now() - inputAt));
            run.input = null;
        }
        run.previous = stamp;
        run.previousAction = action;
        run.previousScreen = screen;
        run.raf = env.requestAnimationFrame(frame);
    }
    async function finish(reason) {
        if (!run)
            return;
        const done = run;
        run = null;
        env.cancelAnimationFrame(done.raf);
        env.clearTimeout(done.timer);
        for (const observer of done.observers)
            observer.disconnect();
        const durationMs = Math.min(120000, Math.max(0, now() - done.start));
        const rows = [...done.groups.values()].filter(row => row.intervals.length).map(row => ({
            screen: row.screen, action: row.action, intervals: stats(row.intervals), spanMs: round(row.intervals.reduce((a, b) => a + b, 0)),
            over12: row.intervals.filter(n => n > 12).length, over20: row.intervals.filter(n => n > 20).length,
            over34: row.intervals.filter(n => n > 34).length, over50: row.intervals.filter(n => n > 50).length,
            inputDelay: stats(row.delay), inputToCallback: stats(row.next),
        }));
        if (!rows.length)
            return;
        const report = { device, kind, ...frameBrowser(env.navigator), clientRelease: doc.querySelector?.('meta[name="kaushos-release"]')?.content || null,
            standalone: !!(env.navigator?.standalone || env.matchMedia?.('(display-mode: standalone)').matches),
            reducedMotion: !!env.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
            width: Math.min(10000, Math.round(env.innerWidth || 0)), height: Math.min(10000, Math.round(env.innerHeight || 0)),
            dpr: round(Math.min(10, env.devicePixelRatio || 1)), durationMs: round(durationMs), reason,
            capabilities: done.capabilities, longFrames: stats(done.longFrames), forcedLayoutMs: round(done.forcedLayoutMs),
            reads: { duration: stats(done.reads), firstByte: stats(done.firstByte) },
            work: [...done.work].map(([name, values]) => ({ name, ...stats(values) })), rows };
        try {
            await env.fetch('/api/speed/frames', { method: 'POST', credentials: 'same-origin', cache: 'no-store', keepalive: true,
                headers: { 'X-KaushOS': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(report) });
        }
        catch { }
    }
    function start() {
        arm = null;
        if (!device || !screen || doc.hidden || run || !env.requestAnimationFrame)
            return;
        const wall = Date.now();
        let saved = 0;
        try {
            saved = Number(env.localStorage.getItem(`${KEY}:${screen}`)) || 0;
        }
        catch { }
        if (wall - Math.max(saved, lastAttempt) < COOLDOWN)
            return;
        lastAttempt = wall;
        try {
            env.localStorage.setItem(`${KEY}:${screen}`, String(wall));
        }
        catch { }
        run = { start: now(), groups: new Map(), work: new Map(), samples: 0, action: 'idle', until: 0, previous: null, input: null,
            observers: [], longFrames: [], reads: [], firstByte: [], forcedLayoutMs: 0, capabilities: env.PerformanceObserver?.supportedEntryTypes?.includes('long-animation-frame') ? 'loaf' : 'raf' };
        if (env.PerformanceObserver?.supportedEntryTypes?.includes('resource')) {
            try {
                const observer = new env.PerformanceObserver(list => {
                    if (!run || doc.hidden)
                        return;
                    for (const entry of list.getEntries()) {
                        if (entry.startTime < run.start || run.reads.length >= 120 || !['fetch', 'xmlhttprequest'].includes(entry.initiatorType))
                            continue;
                        const url = new URL(entry.name, env.location.href);
                        if (url.origin !== env.location.origin || !url.pathname.startsWith('/api/') || url.pathname.startsWith('/api/speed/') || !(entry.responseEnd > 0) || entry.duration > 120000)
                            continue;
                        run.reads.push(entry.duration);
                        if (entry.responseStart >= entry.requestStart && entry.requestStart > 0)
                            run.firstByte.push(entry.responseStart - entry.requestStart);
                    }
                });
                observer.observe({ type: 'resource' });
                run.observers.push(observer);
            }
            catch { }
        }
        if (run.capabilities === 'loaf') {
            try {
                const observer = new env.PerformanceObserver(list => {
                    if (!run || doc.hidden)
                        return;
                    for (const entry of list.getEntries())
                        if (entry.startTime >= run.start && run.longFrames.length < 120) {
                            run.longFrames.push(entry.duration);
                            for (const script of entry.scripts || [])
                                run.forcedLayoutMs += script.forcedStyleAndLayoutDuration || 0;
                        }
                });
                observer.observe({ type: 'long-animation-frame' });
                run.observers.push(observer);
            }
            catch {
                run.capabilities = 'raf';
            }
        }
        run.timer = env.setTimeout(() => { void finish('complete'); }, WINDOW);
        run.raf = env.requestAnimationFrame(frame);
    }
    function begin(path) {
        screen = screenId(path);
        if (!arm && !run && screen && device && !doc.hidden)
            arm = env.setTimeout(start, 2000);
    }
    listen(doc, 'pointerdown', input, { passive: true, capture: true });
    listen(doc, 'pointermove', input, { passive: true, capture: true });
    listen(doc, 'keydown', input, { passive: true, capture: true });
    listen(doc, 'scroll', scroll, { passive: true, capture: true });
    listen(doc, 'visibilitychange', () => {
        if (doc.hidden) {
            env.clearTimeout(arm);
            arm = null;
            void finish('hidden');
        }
        else if (screen)
            begin(env.location?.pathname || '');
    });
    listen(env, 'pagehide', () => { env.clearTimeout(arm); arm = null; void finish('pagehide'); });
    return { begin, startWork: () => run ? now() : null,
        endWork(name, start) {
            if (!run || start == null || !['money-follow', 'money-commit'].includes(name))
                return;
            if (!run.work.has(name))
                run.work.set(name, []);
            const values = run.work.get(name);
            if (values.length < 1200)
                values.push(Math.max(0, now() - start));
        },
        stop: () => finish('stopped'), dispose() { env.clearTimeout(arm); arm = null; void finish('stopped'); for (const off of listeners)
            off(); } };
}
