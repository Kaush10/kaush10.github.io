import { api } from './api.js';
import { sheet, esc, ICONS } from './ui.js';
import { dpadHtml } from './dpad.js';
import { mountTvPhone } from './tv-phone.js';
const key = (name, label, icon, visible = label) => `<button class="k-key labelled" type="button" data-tv-key="${name}" aria-label="${label}" disabled>${icon}<span>${visible}</span></button>`;
export function openSamsungRemote(opener) {
    if (!document.querySelector('[data-tv-remote-css]')) {
        const css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = '/company-demo/vendor/static/samsung-remote.css';
        css.dataset.tvRemoteCss = '';
        document.head.append(css);
    }
    let gone = false, timer, reading = false, busy = false, state, appKey = '', keyError = '', stopPhone;
    const modal = sheet('Remote', `<div class="tv-remote">
    <p class="k-muted" role="status" data-tv-status>Reading the TV connection…</p>
    <div class="pc-control-actions"><button class="k-btn primary lg" data-tv-connect disabled>Connect</button></div>
    <div class="tv-remote-controls">${dpadHtml({ label: 'Samsung TV navigation', disabled: true })}
    <div class="tv-remote-row" role="group" aria-label="TV controls">${key('back', 'Return', ICONS.return)}${key('home', 'Home', ICONS.home)}<button class="k-key labelled" data-tv-apps disabled>${ICONS.apps}<span>Apps</span></button></div>
    <div class="tv-remote-row" role="group" aria-label="TV sound">${key('volumeDown', 'Volume down', ICONS.volumeDown, 'Vol −')}${key('mute', 'Mute', ICONS.mute)}${key('volumeUp', 'Volume up', ICONS.volumeUp, 'Vol +')}</div>
    <div class="tv-remote-row two" role="group" aria-label="Playback and input">${key('playPause', 'Play / pause', ICONS.playPause)}${key('source', 'Source', ICONS.source)}</div></div>
    <section class="k-section" data-tv-app-section hidden><h3>On the TV</h3>
      <button class="k-btn soft lg block" data-tv-kaushos disabled>Open KaushOS TV</button>
      <p class="k-muted" data-tv-app-status></p><div class="k-list" data-tv-app-list></div></section>
    <div data-tv-phone></div>
    <details class="k-fold" data-tv-forget-section hidden><summary>Connection</summary>
      <button class="k-btn outline lg" data-tv-disconnect hidden>Disconnect</button>
      <div data-tv-saved hidden><p class="k-muted">Forget removes the saved remote connection from this PC.</p>
      <button class="k-btn outline lg" data-tv-forget>Forget this TV</button></div></details>
    </div>`, { onClose: () => { gone = true; clearTimeout(timer); stopPhone?.(); document.removeEventListener('visibilitychange', visibility); opener?.focus(); } });
    const root = modal.body;
    modal.el.querySelector('[data-close]').focus({ preventScroll: true });
    root.scrollTop = 0;
    stopPhone = mountTvPhone(root.querySelector('[data-tv-phone]'));
    const status = root.querySelector('[data-tv-status]');
    function paint(next) {
        state = next;
        const connected = next.state === 'connected', waiting = ['waiting', 'connecting'].includes(next.state);
        status.textContent = connected ? keyError : next.message;
        const connect = root.querySelector('[data-tv-connect]');
        connect.hidden = connected;
        connect.disabled = waiting || busy;
        connect.textContent = waiting ? 'Connecting…' : next.paired ? 'Reconnect' : 'Connect';
        root.querySelector('[data-tv-disconnect]').hidden = !connected && !waiting;
        for (const button of root.querySelectorAll('[data-tv-disconnect], [data-tv-forget]'))
            button.disabled = busy;
        root.querySelector('[data-tv-forget-section]').hidden = !next.paired && !connected && !waiting;
        root.querySelector('[data-tv-saved]').hidden = !next.paired;
        for (const button of root.querySelectorAll('[data-tv-key], [data-key], [data-tv-apps]'))
            button.disabled = !connected || busy;
        const apps = next.apps || [], nextKey = JSON.stringify(apps);
        if (nextKey !== appKey) {
            appKey = nextKey;
            root.querySelector('[data-tv-app-list]').innerHTML = apps.filter(app => app.id !== 'KaushTv001.Home').map(app => `<button class="k-row" type="button" data-tv-launch="${esc(app.id)}"><span class="k-row-main"><span class="k-row-title">${esc(app.name)}</span></span>${ICONS.chevron}</button>`).join('');
        }
        for (const button of root.querySelectorAll('[data-tv-launch]'))
            button.disabled = !connected || busy;
        root.querySelector('[data-tv-kaushos]').disabled = !connected || busy || !next.homeInstalled;
        root.querySelector('[data-tv-app-status]').textContent = !apps.length ? 'The TV has not returned its apps yet.' : !next.homeInstalled ? 'KaushOS TV is not installed on this TV yet.' : '';
    }
    async function read() {
        clearTimeout(timer);
        if (gone || document.hidden || reading)
            return;
        reading = true;
        try {
            const next = await api('GET', '/api/pc/tv-remote', undefined, { timeoutMs: 5000 });
            if (!gone && !busy)
                paint(next);
        }
        catch (error) {
            if (!gone)
                paint({ state: 'offline', paired: state?.paired, message: error.message, apps: [] });
        }
        finally {
            reading = false;
            if (!gone && !document.hidden)
                timer = setTimeout(read, 2000);
        }
    }
    function visibility() { clearTimeout(timer); if (!document.hidden)
        read(); }
    document.addEventListener('visibilitychange', visibility);
    root.addEventListener('click', async (event) => {
        const button = event.target.closest('[data-tv-connect],[data-tv-disconnect],[data-tv-key],[data-key],[data-tv-apps],[data-tv-launch],[data-tv-kaushos],[data-tv-forget]');
        if (!button || button.disabled || busy)
            return;
        busy = true;
        button.disabled = true;
        let action, body;
        if (button.hasAttribute('data-tv-connect'))
            action = 'connect';
        else if (button.hasAttribute('data-tv-disconnect'))
            action = 'disconnect';
        else if (button.hasAttribute('data-tv-key') || button.hasAttribute('data-key')) {
            action = 'key';
            body = { key: button.dataset.tvKey || button.dataset.key };
        }
        else if (button.hasAttribute('data-tv-apps')) {
            action = 'apps';
            root.querySelector('[data-tv-app-section]').hidden = false;
        }
        else if (button.hasAttribute('data-tv-forget'))
            action = 'forget';
        else {
            action = 'launch';
            body = { id: button.dataset.tvLaunch || 'KaushTv001.Home' };
        }
        const quiet = ['key', 'launch', 'apps'].includes(action);
        if (!quiet)
            status.textContent = action === 'connect' ? 'Connecting to the Samsung TV…' : 'Sending…';
        try {
            const result = await api('POST', '/api/pc/tv-remote/' + action, body || {});
            if (gone)
                return;
            busy = false;
            if (quiet)
                keyError = '';
            paint(result.state ? result : state);
        }
        catch (error) {
            if (!gone) {
                busy = false;
                if (quiet)
                    keyError = error.message;
                if (state)
                    paint(state);
                status.textContent = error.message;
            }
        }
        finally {
            busy = false;
            if (!gone) {
                if (!state)
                    button.disabled = false;
                clearTimeout(timer);
                timer = setTimeout(read, 2000);
            }
        }
    });
    read();
    return modal;
}
