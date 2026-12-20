import { esc } from './ui.js';
var REV_MS = 1800;
var SPIN_UP_MS = 700, COAST_MS = 1400;
var still = () => !!window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
var hex2 = (c) => `%${('0' + c.charCodeAt(0).toString(16)).slice(-2)}`;
var artUrl = (s) => (s && s.art ? `url('${String(s.art).replace(/['"\\()\s]/g, hex2)}')` : '');
var tintOf = (s) => (s && /^(#[0-9a-f]{3,8}|rgba?\([\d.,\s%]+\))$/i.test(String(s.tint || '').trim()) ? String(s.tint).trim() : '');
var artStyle = (s) => [artUrl(s) ? `--art:${artUrl(s)}` : '', tintOf(s) ? `--tint:${tintOf(s)}` : '']
    .filter(Boolean).join(';');
var each = (root, sel, fn) => Array.prototype.forEach.call(root.querySelectorAll(sel), fn);
export function recordHtml(song, opts) {
    var o = opts || {};
    var style = [artStyle(song), o.size ? `--size:${o.size}` : ''].filter(Boolean).join(';');
    var label = [artUrl(song) ? `background-image:${artUrl(song)}` : '', tintOf(song) ? `background-color:${tintOf(song)}` : ''].filter(Boolean).join(';');
    return `<span class="k-record${o.mini ? ' mini' : ''}" data-record data-playing="${o.playing ? 1 : 0}" style="${esc(style)}" aria-hidden="true">`
        + `<span class="k-record-disc"><span class="k-record-label"${label ? ` style="${esc(label)}"` : ''}></span></span>`
        + `<span class="k-record-sheen"></span></span>`;
}
export function sleeveHtml(song, opts) {
    var s = song || {}, o = opts || {};
    var sleeve = `<span class="k-sleeve" style="${esc(artStyle(s))}" role="img" aria-label="${esc([s.title, s.artist].filter(Boolean).join(' by '))}"></span>`;
    var body = o.held ? `<span class="k-sleeve-held"${o.size ? ` style="--size:${esc(o.size)}"` : ''}>${recordHtml(s)}${sleeve}</span>` : sleeve;
    if (!o.caption)
        return body;
    return `${body}<span class="k-sleeve-cap"><b>${esc(s.title || '')}</b><span>${esc(s.artist || '')}</span></span>`;
}
var TONEARM = `<svg class="k-tonearm" viewBox="0 0 100 170" aria-hidden="true"><g class="k-tonearm-arm">`
    + `<path class="k-tonearm-rod" d="M83 9 80 20 46 128 Q42 140 30 150"/><rect class="k-tonearm-base" x="78" y="0" width="10" height="9" rx="2" transform="rotate(16 83 4)"/>`
    + `<rect class="k-tonearm-head" x="12" y="146" width="20" height="9" rx="2" transform="rotate(-36 22 150)"/></g>`
    + `<circle class="k-tonearm-base" cx="80" cy="20" r="11"/><circle cx="80" cy="20" r="3.5" fill="currentColor"/></svg>`;
export function deckHtml(song, opts) {
    var o = opts || {};
    return `<div class="k-deck${o.playing ? ' playing' : ''}"${o.size ? ` style="--size:${esc(o.size)}"` : ''}>${recordHtml(song, { playing: o.playing })}${TONEARM}</div>`;
}
export function podiumHtml(songs) {
    var list = songs || [];
    return `<div class="k-podium">${[0, 1, 2].map((i) => {
        var s = list[i];
        return `<div class="k-podium-step${s ? ' filled' : ''}" data-rank="${i + 1}">`
            + (s ? `${sleeveHtml(s, { held: i === 0 })}<span class="k-podium-name"><b>${esc(s.title || '')}</b><span>${esc(s.artist || '')}</span></span>` : '')
            + `<span class="k-podium-plinth" aria-label="Number ${i + 1}">${i + 1}</span></div>`;
    }).join('')}</div>`;
}
export function nowPlayingHtml(song, opts) {
    if (!song)
        return '';
    var o = opts || {}, playing = o.playing !== false;
    var label = `${playing ? 'Playing' : 'Paused'}: ${song.title || ''}${song.artist ? ` by ${song.artist}` : ''}. ${o.panel ? 'Show now playing' : 'Open Music'}`;
    var tag = o.panel ? 'button' : 'a';
    var attrs = o.panel ? ' type="button" aria-haspopup="dialog" aria-expanded="false"' : ` href="${esc(o.href || '/apps/music')}" data-link`;
    return `<${tag} class="k-np${playing ? '' : ' paused'}${o.glyph ? ' glyph' : ''}${o.wide ? ' wide' : ''}${o.tv ? ' tv' : ''}"${attrs} aria-label="${esc(label)}">`
        + `${recordHtml(song, { mini: true, playing: playing })}<span class="k-np-text"><b>${esc(song.title || '')}</b><span>${esc(song.artist || '')}</span></span></${tag}>`;
}
function turn(rec, on) {
    var disc = rec.querySelector('.k-record-disc');
    if (!disc || !disc.animate)
        return;
    if (still()) {
        if (disc.__spin)
            disc.__spin.cancel();
        disc.__spin = null;
        return;
    }
    var a = disc.__spin;
    if (!a) {
        if (!on)
            return;
        a = disc.__spin = disc.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: REV_MS, iterations: Infinity });
        a.playbackRate = 0.001;
    }
    cancelAnimationFrame(disc.__ramp);
    var from = a.playbackRate, to = on ? 1 : 0, ms = on ? SPIN_UP_MS : COAST_MS, t0 = performance.now();
    var step = (t) => {
        var k = Math.min(1, (t - t0) / ms), e = on ? 1 - Math.pow(1 - k, 3) : 1 - Math.pow(1 - k, 2);
        a.playbackRate = Math.max(0.001, from + (to - from) * e);
        if (k < 1)
            disc.__ramp = requestAnimationFrame(step);
        else if (!on)
            a.pause();
    };
    if (on)
        a.play();
    disc.__ramp = requestAnimationFrame(step);
}
export function wireRecords(root) {
    each(root, '[data-record][data-playing="1"]', (r) => turn(r, true));
}
export function setPlaying(root, playing) {
    each(root, '[data-record]', (r) => { r.setAttribute('data-playing', playing ? '1' : '0'); turn(r, playing); });
    each(root, '.k-deck', (d) => d.classList.toggle('playing', playing));
    each(root, '.k-np', (n) => n.classList.toggle('paused', !playing));
    if (root.classList && root.classList.contains('k-deck'))
        root.classList.toggle('playing', playing);
    if (root.classList && root.classList.contains('k-np'))
        root.classList.toggle('paused', !playing);
}
