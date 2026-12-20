import { api } from './api.js';
import { live } from './live.js';
import { liveSong } from './music-now.js';
export { liveSong, PAUSE_KEEP_MS } from './music-now.js';
let view = null, started = false, timer = 0, offLive = null, clock = '';
const subs = new Set();
const clockState = () => { const now = liveSong(view); return `${!!now}:${!!now?.playing}:${Math.floor((Date.now() - (view?.at || 0)) / 60000)}`; };
const notify = () => { clock = clockState(); for (const fn of subs)
    fn(view); };
export async function refreshMusic({ fresh = true } = {}) {
    try {
        setMusicView(await api('GET', '/api/music', undefined, { fresh, timeoutMs: 10000 }));
    }
    catch (err) {
        view = { ...view, readFailed: !view || !!view.readFailed, error: { code: 'reading_unavailable', message: err?.message || 'Music couldn’t reach the PC. Try again.' } };
        notify();
    }
}
function start() {
    if (started)
        return;
    started = true;
    refreshMusic({ fresh: false });
    offLive = live.on('music', setMusicView);
    timer = setInterval(() => { if (clock !== clockState())
        notify(); }, 1000);
}
export function onMusic(fn) {
    start();
    subs.add(fn);
    if (view)
        fn(view);
    return () => {
        subs.delete(fn);
        if (!subs.size) {
            clearInterval(timer);
            offLive?.();
            started = false;
            offLive = null;
        }
    };
}
export const musicView = () => view;
export function setMusicView(v) {
    if (!v || (view?.at && v.at && v.at < view.at))
        return;
    view = v;
    notify();
}
