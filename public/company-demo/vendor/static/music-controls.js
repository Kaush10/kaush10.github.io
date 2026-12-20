import { api } from './api.js';
import { esc } from './ui.js';
import { liveSong, musicView, setMusicView } from './music-live.js';
import { recordHtml, setPlaying } from './music-parts.js';
import { playbackBlocked, playbackPosition, playbackWhere, playerNotice } from './music-now.js';
const svg = (d, fill = false) => `<svg viewBox="0 0 24 24" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"'} aria-hidden="true">${d}</svg>`;
export const I = {
    play: svg('<path d="M8 5.5v13l10.5-6.5z"/>', true),
    pause: svg('<rect x="6.5" y="5.5" width="3.75" height="13" rx="1"/><rect x="13.75" y="5.5" width="3.75" height="13" rx="1"/>', true),
    next: svg('<path d="M6 6l8.5 6L6 18z" fill="currentColor"/><path d="M18 6v12"/>'),
    prev: svg('<path d="M18 6l-8.5 6L18 18z" fill="currentColor"/><path d="M6 6v12"/>'),
    device: svg('<rect x="7" y="3" width="10" height="18" rx="2"/><circle cx="12" cy="15" r="2.25"/><path d="M12 7.5h.01"/>'),
    shuffle: svg('<path d="m17 3 4 4-4 4M3 17h3c5 0 5-10 10-10h5M3 7h3c1.5 0 2.5 1 3.5 2.5M14.5 14.5C15.5 16 16.5 17 18 17h3M17 13l4 4-4 4"/>'),
    repeat: svg('<path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/>'),
};
export const time = (ms) => { const s = Math.max(0, Math.floor((ms || 0) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const NO_DEVICE = 'No Spotify device is open. Open Spotify on your phone, PC or TV, then try again.';
export const whereText = playbackWhere;
export const progressHtml = (song, positionMs = 0) => `<div class="mu-progress" data-progress><input class="k-range mu-seek" type="range" data-seek aria-label="Seek in song" aria-valuetext="${time(positionMs)} of ${time(song?.durationMs)}" min="0" max="${song?.durationMs || 0}" step="1000" value="${positionMs}" style="--mu-progress:${song?.durationMs ? positionMs / song.durationMs * 100 : 0}%"><span class="mu-times"><small data-at>${time(positionMs)}</small><small>${time(song?.durationMs)}</small></span></div>`;
export function paintProgress(root) {
    const v = musicView(), p = root.querySelector('[data-progress]');
    if (!p || !v?.song)
        return;
    const slider = p.querySelector('[data-seek]');
    if (slider?.matches(':active') || slider?.dataset.editing)
        return;
    const at = playbackPosition(v);
    if (slider) {
        slider.value = at;
        slider.style.setProperty('--mu-progress', `${v.song.durationMs ? at / v.song.durationMs * 100 : 0}%`);
        slider.setAttribute('aria-valuetext', `${time(at)} of ${time(v.song.durationMs)}`);
    }
    p.querySelector('[data-at]').textContent = time(at);
}
export function wireSeek(root, control) {
    const preview = (e) => {
        if (!e.target.matches('[data-seek]'))
            return;
        e.target.dataset.editing = 'true';
        root.querySelector('[data-at]').textContent = time(Number(e.target.value));
        e.target.style.setProperty('--mu-progress', `${e.target.max > 0 ? e.target.value / e.target.max * 100 : 0}%`);
        e.target.setAttribute('aria-valuetext', time(Number(e.target.value)));
    };
    const change = async (e) => {
        if (!e.target.matches('[data-seek]'))
            return;
        const slider = e.target;
        try {
            await control({ action: 'seek', positionMs: Number(slider.value) }, slider);
        }
        finally {
            delete slider.dataset.editing;
            paintProgress(root);
        }
    };
    const cancel = (e) => {
        if (!e.target.matches('[data-seek]') || (e.type === 'keydown' && e.key !== 'Escape'))
            return;
        delete e.target.dataset.editing;
        paintProgress(root);
    };
    root.addEventListener('input', preview);
    root.addEventListener('change', change);
    root.addEventListener('pointercancel', cancel);
    root.addEventListener('keydown', cancel);
    return () => { root.removeEventListener('input', preview); root.removeEventListener('change', change); root.removeEventListener('pointercancel', cancel); root.removeEventListener('keydown', cancel); };
}
export const modeControlsHtml = (mode) => mode === 'shuffle'
    ? `<button type="button" class="k-icon-btn" data-mode="shuffle" aria-label="Shuffle" aria-pressed="false">${I.shuffle}</button>`
    : `<button type="button" class="k-icon-btn" data-mode="repeat" aria-label="Repeat off" aria-pressed="false">${I.repeat}<small data-repeat-one hidden>1</small></button>`;
export function paintModes(root, v) {
    const shuffle = root.querySelector('[data-mode="shuffle"]'), repeat = root.querySelector('[data-mode="repeat"]');
    shuffle?.setAttribute('aria-pressed', String(!!v?.shuffle));
    if (repeat) {
        repeat.setAttribute('aria-pressed', String(!!v?.repeat && v.repeat !== 'off'));
        repeat.setAttribute('aria-label', `Repeat ${v?.repeat || 'off'}`);
        repeat.querySelector('small').hidden = v?.repeat !== 'track';
    }
}
export const modeCommand = (mode, v) => mode === 'shuffle' ? { action: 'shuffle', state: !v?.shuffle }
    : { action: 'repeat', state: v?.repeat === 'context' ? 'track' : v?.repeat === 'track' ? 'off' : 'context' };
export function paintPlayerState(root, v) {
    paintModes(root, v);
    const problem = playerNotice(v);
    const status = root.querySelector('[data-health]');
    if (status)
        status.textContent = problem;
    const retry = root.querySelector('[data-retry-music]');
    const blocked = playbackBlocked(v);
    if (retry)
        retry.hidden = !problem || blocked;
    root.querySelectorAll('[data-act], [data-mode], [data-seek], [data-devices]').forEach(control => {
        control.disabled = blocked || control.getAttribute('aria-busy') === 'true';
    });
}
export const playButtonHtml = (playing) => `<button type="button" class="k-btn accent mu-play" data-act="${playing ? 'pause' : 'play'}" aria-label="${playing ? 'Pause' : 'Play'}">${playing ? I.pause : I.play}</button>`;
export function setPlayButton(btn, playing) {
    if (!btn || btn.dataset.act === (playing ? 'pause' : 'play'))
        return;
    btn.dataset.act = playing ? 'pause' : 'play';
    btn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    btn.innerHTML = playing ? I.pause : I.play;
}
export const transportHtml = (playing, modes = false) => `${modes ? modeControlsHtml('shuffle') : ''}<button type="button" class="k-icon-btn" data-act="previous" aria-label="Previous">${I.prev}</button>
  ${playButtonHtml(playing)}
  <button type="button" class="k-icon-btn" data-act="next" aria-label="Next">${I.next}</button>${modes ? modeControlsHtml('repeat') : ''}`;
export const deviceButtonHtml = (v) => `<button type="button" class="k-btn ghost sm mu-device" data-devices>${I.device}<span>${esc(v?.device?.name || 'Choose a device')}</span></button>`;
export async function sendControl(body) {
    const r = await api('POST', '/api/music/control', body);
    if (r?.current)
        setMusicView(r.current);
    return r;
}
export const listDevices = async () => (await api('GET', '/api/music/devices'))?.devices || [];
export const devicesHtml = (list) => `<ul class="mu-devices">${list.map((d) => `<li><button type="button" class="k-btn block${d.active ? ' accent' : ' soft'}" data-device="${esc(d.id || '')}"${d.restricted || !d.id ? ' disabled' : ''}>${esc(d.name)}${d.active ? ' · playing here' : ''}</button></li>`).join('')}</ul>`;
const KEEP_GLYPH = svg('<path d="M4 18h16M6 18v-5h4v5M10 18V6h4v12M14 18v-8h4v8"/>');
export const trackListHtml = (songs, opts = {}) => `<ol class="mu-tracks">${songs.map((s, i) => `<li class="mu-track" data-song="${esc(s.id)}">
  <button type="button" class="mu-track-play" data-track="${i + (opts.offset || 0)}" aria-label="Play ${esc(s.title)}${s.artist ? ` by ${esc(s.artist)}` : ''}">
  <span class="mu-track-n" aria-hidden="true">${opts.numbered === false ? '' : i + 1 + (opts.offset || 0)}</span><span class="mu-track-rec">${recordHtml(s, { mini: true, size: '28px' })}</span>
  <span class="mu-track-name"><b>${esc(s.title)}</b><small>${esc(opts.album ? s.album : s.artist)}</small></span><small class="mu-track-len">${time(s.durationMs)}</small></button>
  <button type="button" class="k-icon-btn mu-track-keep" data-keep-track="${i + (opts.offset || 0)}" aria-label="Keep ${esc(s.title)}">${KEEP_GLYPH}</button></li>`).join('')}</ol>`;
export function markPlaying(root, songId, playing) {
    root.querySelectorAll('.mu-track').forEach((row) => {
        const on = row.dataset.song === songId;
        row.classList.toggle('now', on);
        setPlaying(row, on && playing);
    });
}
