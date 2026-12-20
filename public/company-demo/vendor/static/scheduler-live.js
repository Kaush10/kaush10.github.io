import { api } from './api.js';
import { live } from './live.js';
const EVERY = 60000, SETTLE = 1500;
let state = null, timer = 0, pending = null, settle = 0, offChanges = null;
const subs = new Set();
async function read() {
    if (pending || document.hidden)
        return;
    pending = api('GET', '/api/company/scheduler').then((s) => { state = s; for (const fn of subs)
        fn(s); })
        .catch(() => { })
        .finally(() => { pending = null; });
}
const visible = () => { if (!document.hidden)
    read(); };
const changed = () => { if (!settle)
    settle = setTimeout(() => { settle = 0; read(); }, SETTLE); };
export function onScheduler(fn) {
    subs.add(fn);
    if (state)
        fn(state);
    if (subs.size === 1) {
        read();
        timer = setInterval(read, EVERY);
        document.addEventListener('visibilitychange', visible);
        const offs = ['turn', 'requests', 'company', 'open'].map(type => live.on(type, changed));
        offChanges = () => offs.forEach(off => off());
    }
    return () => {
        subs.delete(fn);
        if (!subs.size) {
            clearInterval(timer);
            clearTimeout(settle);
            settle = 0;
            offChanges?.();
            offChanges = null;
            document.removeEventListener('visibilitychange', visible);
        }
    };
}
export const schedulerState = () => state;
