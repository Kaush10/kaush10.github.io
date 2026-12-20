import { api } from './api.js';
import { live, liveRefresh } from './live.js';
import { DEFAULT_PACK, foldDetails, packFor, pauseOffscreen, revealLoaded, slideMarkers } from './motion.js';
const KEY = 'k-motion';
export const currentMotion = () => document.documentElement.dataset.motion || DEFAULT_PACK;
export function applyMotion(id) {
    const pack = packFor(id).id;
    document.documentElement.dataset.motion = pack;
    try {
        localStorage.setItem(KEY, pack);
    }
    catch { }
    return pack;
}
let booted = false;
export function bootMotion() {
    if (booted)
        return;
    booted = true;
    let kept = null;
    try {
        kept = localStorage.getItem(KEY);
    }
    catch { }
    applyMotion(kept);
    const sync = () => api('GET', '/api/motion').then((v) => applyMotion(v.pack)).catch(() => { });
    sync();
    live.on('motion', (v) => v?.pack && applyMotion(v.pack));
    liveRefresh(sync, '/api/motion');
    pauseOffscreen();
    slideMarkers();
    revealLoaded();
    foldDetails();
}
