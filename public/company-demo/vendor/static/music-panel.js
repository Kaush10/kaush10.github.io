import { linkHref } from './internal-links.js';
import { cornerPanel } from './corner-panel.js';
import { esc, ICONS } from './ui.js';
import { setPlaying } from './music-parts.js';
import { panelWhere as where, panelHead as head, panelDoor as DOOR, panelMainHtml as mainHtml } from './music-panel-parts.js';
export { nowPlayingPanelHtml } from './music-panel-parts.js';
import { liveSong, musicView, onMusic, refreshMusic } from './music-live.js';
import { NO_DEVICE, devicesHtml, listDevices, paintProgress, sendControl, setPlayButton, modeCommand, paintPlayerState, wireSeek } from './music-controls.js';
if (!document.querySelector('link[href="/company-demo/vendor/ds/music.css"],link[href*="music-app.css"]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/company-demo/vendor/ds/music.css';
    document.head.append(link);
}
let open = null;
const shell = () => `<div class="k-panel-head" data-head>${head('Now playing')}</div><section data-body></section>
  <hr class="k-panel-sep">${DOOR()}`;
export const nowPlayingOpen = () => !!open;
export function openNowPlaying(trigger) {
    if (open) {
        open.close();
        return;
    }
    const first = musicView();
    if (!first || !liveSong(first))
        return;
    let view = 'main', songId = '', sending = false, tick = 0, off = () => { }, unseek = () => { };
    const panel = cornerPanel(trigger, { label: 'Now playing', className: 'mu-panel', width: '380px', html: shell(),
        onClose: () => { off(); unseek(); clearInterval(tick); if (open === panel)
            open = null; } });
    open = panel;
    const el = panel.el, headEl = el.querySelector('[data-head]'), body = el.querySelector('[data-body]');
    const say = (text) => { const n = body.querySelector('[data-note]'); if (n)
        n.textContent = text; };
    const paint = (v) => {
        const now = liveSong(v);
        if (!now) {
            panel.close();
            return;
        }
        const playing = !!now.playing;
        if (view !== 'main')
            return;
        if (v.song.id !== songId) {
            songId = v.song.id;
            body.innerHTML = mainHtml(v, playing);
            setPlaying(body, playing);
        }
        else {
            setPlaying(body, playing);
            if (!sending)
                setPlayButton(body.querySelector('.mu-play'), playing);
            const dev = body.querySelector('[data-devices] span');
            if (dev)
                dev.textContent = v.device?.name || 'Choose a device';
        }
        headEl.querySelector('[data-where]').textContent = where(v, playing);
        paintProgress(body);
        paintPlayerState(body, v);
    };
    const show = (next, html, title) => {
        view = next;
        songId = '';
        headEl.innerHTML = head(title, next !== 'main');
        if (next === 'main')
            paint(musicView());
        else
            body.innerHTML = html;
        (body.querySelector('button:not([disabled]),input') || headEl.querySelector('button'))?.focus({ preventScroll: true });
    };
    async function control(payload, button) {
        if (sending)
            return;
        sending = true;
        button?.setAttribute('aria-busy', 'true');
        if (button)
            button.disabled = true;
        say('');
        try {
            await sendControl(payload);
        }
        catch (err) {
            if (view === 'main')
                say(err?.message || 'Spotify didn’t take that. Try again.');
        }
        finally {
            sending = false;
            if (button?.isConnected) {
                button.disabled = false;
                button.removeAttribute('aria-busy');
            }
            if (view === 'main' && musicView())
                paint(musicView());
        }
    }
    async function devices() {
        show('devices', '<div class="k-section" role="status" aria-label="Finding your devices"><span class="k-skeleton"></span><span class="k-skeleton w60"></span></div>', 'Play on');
        let list = null, error = '';
        try {
            list = await listDevices();
        }
        catch (err) {
            error = err?.message || 'Couldn’t list your devices.';
        }
        if (open !== panel || view !== 'devices')
            return;
        if (!list?.length) {
            show('main', '', 'Now playing');
            say(error || NO_DEVICE);
            return;
        }
        body.innerHTML = devicesHtml(list);
        body.querySelector('button:not([disabled])')?.focus({ preventScroll: true });
    }
    async function keep() {
        const song = musicView()?.song;
        if (!song)
            return;
        const { keepPickerHtml, keptNow, wireKeepPicker } = await import('./music-keep-view.js');
        if (open !== panel)
            return;
        const k = await keptNow();
        if (open !== panel)
            return;
        if (!k) {
            say('Your kept songs couldn’t be opened.');
            return;
        }
        show('keep', keepPickerHtml(k, song), 'Keep');
        wireKeepPicker(body, song, () => panel.close());
    }
    el.addEventListener('click', (e) => {
        if (e.target.closest('[data-np-close]')) {
            panel.close();
            return;
        }
        if (e.target.closest('[data-view="main"]')) {
            show('main', '', 'Now playing');
            return;
        }
        const act = e.target.closest('[data-act]');
        if (act) {
            control({ action: act.dataset.act }, act);
            return;
        }
        const mode = e.target.closest('[data-mode]');
        if (mode) {
            control(modeCommand(mode.dataset.mode, musicView()), mode);
            return;
        }
        if (e.target.closest('[data-retry-music]')) {
            refreshMusic();
            return;
        }
        if (e.target.closest('[data-devices]')) {
            devices();
            return;
        }
        const device = e.target.closest('[data-device]');
        if (device && !device.disabled) {
            show('main', '', 'Now playing');
            control({ action: 'transfer', deviceId: device.dataset.device, play: true });
            return;
        }
        if (e.target.closest('[data-keep]')) {
            keep().catch(() => { if (open === panel)
                say('Your kept songs couldn’t be opened.'); });
            return;
        }
        const link = e.target.closest('a[href],a[data-href]');
        if (!link || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
            return;
        e.preventDefault();
        panel.close(linkHref(link));
    });
    el.addEventListener('keydown', (e) => {
        if (e.key !== 'Tab')
            return;
        const items = [...el.querySelectorAll('a[href],a[data-href],button:not([disabled]),input')].filter((n) => n.offsetParent);
        if (e.shiftKey && (document.activeElement === items[0] || document.activeElement === el)) {
            e.preventDefault();
            items.at(-1)?.focus();
        }
        else if (!e.shiftKey && document.activeElement === items.at(-1)) {
            e.preventDefault();
            items[0]?.focus();
        }
    });
    unseek = wireSeek(body, control);
    off = onMusic(paint);
    tick = setInterval(() => { if (view === 'main')
        paintProgress(body); }, 1000);
}
