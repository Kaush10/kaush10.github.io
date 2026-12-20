import { esc, ICONS } from './ui.js';
import { appIcon } from './app-icons.js';
import { sleeveHtml } from './music-parts.js';
import { deviceButtonHtml, progressHtml, transportHtml, whereText } from './music-controls.js';
export const panelWhere = (v, playing) => whereText(v, playing) || (playing ? 'Playing' : 'Paused');
export const panelHead = (title, back = false, said = '') => `${back ? `<button class="k-icon-btn" type="button" data-view="main" aria-label="Back to Now playing">${ICONS.back}</button>` : ''}
  <div class="mu-panel-title"><h2>${esc(title)}</h2>${back ? '' : `<p data-where>${esc(said)}</p>`}</div>
  <button class="k-icon-btn k-panel-phone-close" type="button" data-np-close aria-label="Close Now playing">${ICONS.close}</button>`;
export const panelDoor = () => `<a class="k-acct-door" href="/apps/music">${appIcon('music', { size: 'sm' })}<span>Open Music</span><small>Now, Keep, History</small></a>`;
export const panelMainHtml = (v, playing) => {
    const s = v.song;
    return `<div class="mu-panel-hero">${sleeveHtml(s, { held: true })}
    <p class="mu-panel-song"><b>${esc(s.title || '')}</b><span>${esc([s.artist, s.album].filter(Boolean).join(' · '))}</span></p></div>
    ${progressHtml(s, v.progressMs || 0)}
    <div class="mu-transport" role="group" aria-label="Playback">${transportHtml(playing, true)}</div>
    <div class="mu-panel-acts">${deviceButtonHtml(v)}<button type="button" class="k-btn soft sm" data-keep>Keep</button></div>
    <div class="mu-health"><p class="mu-note" role="status" data-health></p><button type="button" class="k-btn ghost sm" data-retry-music hidden>Retry</button></div><p class="mu-note" role="status" data-note></p>`;
};
export const nowPlayingPanelHtml = (v, playing) => `<div class="k-panel-head">${panelHead('Now playing', false, panelWhere(v, playing))}</div>
  <section>${panelMainHtml(v, playing)}</section><hr class="k-panel-sep">${panelDoor()}`;
