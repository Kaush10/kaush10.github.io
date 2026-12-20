import { nowPlayingHtml, setPlaying, wireRecords } from './music-parts.js';
import { liveSong, onMusic } from './music-live.js';
import { fadeIn, slideSize } from './motion.js';
export const liveSongSlotHtml = () => '<span class="os-np" data-live-song hidden></span>';
export function mountLiveSong(root) {
    const slot = root.querySelector('[data-live-song]');
    if (!slot)
        return () => { };
    let shown = '';
    const born = performance.now();
    const panel = () => import('./music-panel.js');
    const tap = (e) => { const chip = e.target.closest('.k-np'); if (chip)
        panel().then((m) => m.openNowPlaying(chip)).catch(() => { }); };
    slot.addEventListener('click', tap);
    const off = onMusic((view) => {
        const now = liveSong(view);
        if (!now) {
            if (!shown)
                return;
            shown = '';
            const chip = slot.querySelector('.k-np'), gone = () => { if (!shown) {
                slot.replaceChildren();
                slot.hidden = true;
            } };
            const out = chip?.animate?.([{ width: `${chip.offsetWidth}px`, opacity: 1, overflow: 'clip' }, { width: '0px', opacity: 0, padding: 0, overflow: 'clip' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
            if (out)
                out.finished.then(gone, gone);
            else
                gone();
            return;
        }
        if (shown !== now.song.id) {
            const before = shown;
            shown = now.song.id;
            const swapIn = () => { slot.innerHTML = nowPlayingHtml(now.song, { playing: now.playing, panel: true }); slot.hidden = false; wireRecords(slot); };
            if (performance.now() - born < 1200)
                swapIn();
            else {
                slideSize(() => slot.querySelector('.k-np'), swapIn);
                if (before)
                    fadeIn(slot.querySelector('.k-np-text'), 240);
            }
            panel().catch(() => { });
            return;
        }
        setPlaying(slot, now.playing);
    });
    return () => { off(); slot.removeEventListener('click', tap); };
}
export function mountHomeSong(column, { appIcon }) {
    let card = null, shown = '';
    const off = onMusic((view) => {
        const now = liveSong(view);
        if (!now) {
            card?.remove();
            card = null;
            shown = '';
            return;
        }
        const sub = now.device ? `${now.playing ? 'Playing on' : 'Paused on'} ${now.device}` : (now.playing ? 'Playing' : 'Paused');
        if (!card) {
            card = document.createElement('section');
            card.className = 'k-card k-rise';
            card.dataset.card = 'music';
            column.prepend(card);
        }
        if (shown !== now.song.id) {
            shown = now.song.id;
            card.innerHTML = `<div class="k-card-head">${appIcon('music', { size: 'card' })}<div><h3 class="k-card-title">Music</h3><p class="k-card-sub" data-song-where></p></div></div>`
                + nowPlayingHtml(now.song, { playing: now.playing, wide: true });
            wireRecords(card);
        }
        else
            setPlaying(card, now.playing);
        card.querySelector('[data-song-where]').textContent = sub;
    });
    return () => { off(); card?.remove(); };
}
