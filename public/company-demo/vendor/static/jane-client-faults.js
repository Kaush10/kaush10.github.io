import { cleanFault, janePage } from './jane-fault-data.js';
const ENDPOINT = '/api/diagnostics/jane', installed = new WeakMap();
export function installJaneFaults(env = globalThis) {
    if (installed.has(env))
        return installed.get(env);
    const fetch = env.fetch?.bind(env), seen = new Set();
    let count = 0;
    if (!fetch)
        return { report() { return false; }, stop() { } };
    function report(input = {}) {
        try {
            if (!janePage(env.location?.pathname) && !['api', 'timeout'].includes(input.kind))
                return false;
            if (count >= 20)
                return false;
            const width = env.innerWidth, height = env.innerHeight;
            const room = Boolean(env.document?.querySelector?.('[data-room]'));
            const row = cleanFault({ ...input, room, route: env.location?.pathname,
                version: env.document?.querySelector?.('meta[name="kaushos-release"]')?.content,
                viewport: { width, height }, device: env.navigator?.maxTouchPoints > 0 ? (width < 700 ? 'phone' : 'tablet') : 'desktop' });
            const key = JSON.stringify({ ...row, at: null });
            if (seen.has(key))
                return false;
            seen.add(key);
            count++;
            void fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-KaushOS': '1' },
                credentials: 'same-origin', keepalive: true, body: JSON.stringify(row) }).catch(() => { });
            return true;
        }
        catch {
            return false;
        }
    }
    const error = e => report({ kind: e.target?.tagName === 'SCRIPT' ? 'module' : 'error',
        message: typeof e.message === 'string' ? e.message : typeof e.error?.message === 'string' ? e.error.message : 'Script error',
        file: e.filename || e.target?.src, line: e.lineno });
    const rejection = e => report({ kind: 'rejection', message: typeof e.reason === 'string' ? e.reason :
            typeof e.reason?.message === 'string' ? String(e.reason.name || 'Error') + ': ' + e.reason.message : 'Error' });
    env.addEventListener('error', error, true);
    env.addEventListener('unhandledrejection', rejection);
    const wrapped = function (input, options) {
        let url;
        try {
            url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input?.url, env.location?.href);
        }
        catch { }
        const path = url?.origin === env.location?.origin && url.pathname.startsWith('/api/jane/') ? url.pathname : null;
        return fetch(input, options).then(response => {
            if (path && response.status >= 500)
                report({ kind: 'api', apiPath: path, status: response.status });
            return response;
        }, cause => {
            const signal = options?.signal || input?.signal;
            if (path && (cause?.name === 'TimeoutError' || signal?.aborted && signal.reason?.name === 'TimeoutError'))
                report({ kind: 'timeout', apiPath: path });
            throw cause;
        });
    };
    const previous = env.fetch;
    env.fetch = wrapped;
    const controller = { report, stop() {
            env.removeEventListener('error', error, true);
            env.removeEventListener('unhandledrejection', rejection);
            if (env.fetch === wrapped)
                env.fetch = previous;
            installed.delete(env);
        } };
    installed.set(env, controller);
    return controller;
}
const active = typeof window !== 'undefined' ? installJaneFaults(window) : null;
export function reportJaneFault(input) { return active?.report(input) || false; }
