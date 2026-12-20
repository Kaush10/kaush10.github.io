import { api } from './api.js';
import { live, liveRefresh } from './live.js';
import { stableHTML } from './stable-html.js';
import { waitsHtml } from './company-release-waits.js';
import { mins, pictureHtml } from './company-picture-view.js';
const REFRESH_MS = 10000;
export function mountPicture(root, { request = api } = {}) {
    root.innerHTML = '<div class="cp-room"><h1 class="k-sr-only">Full picture</h1><p class="rl-empty" data-picture-stale hidden></p><div data-picture><span class="k-skel-card" style="--h:220px" aria-hidden="true"></span></div></div>';
    const body = root.querySelector('[data-picture]'), stale = root.querySelector('[data-picture-stale]');
    let gone = false, timer = 0, picture = null, reading = false;
    const render = () => {
        if (gone || !picture)
            return;
        const open = [...body.querySelectorAll('[data-picture-fold][open]')].map(fold => fold.dataset.pictureFold);
        stableHTML(body, pictureHtml(picture, { slots: picture.slots ? waitsHtml(picture.slots) : '' }));
        for (const key of open)
            body.querySelector(`[data-picture-fold="${CSS.escape(key)}"]`)?.setAttribute('open', '');
    };
    const read = async () => {
        if (gone || reading)
            return;
        reading = true;
        try {
            picture = await request('GET', '/api/company/picture', undefined, { fresh: true });
            stale.hidden = true;
            render();
        }
        catch {
            stale.hidden = false;
            stale.dataset.state = 'unknown';
            stale.textContent = picture ? `Can’t read the company right now. This is from ${mins(Date.now() - picture.at)} ago.` : 'Can’t read the company right now.';
            if (!picture)
                body.replaceChildren();
        }
        finally {
            reading = false;
        }
    };
    const tick = () => { if (document.visibilityState === 'visible')
        void read(); };
    void read();
    timer = setInterval(tick, REFRESH_MS);
    document.addEventListener('visibilitychange', tick);
    const offReadings = liveRefresh(read, ['/api/company/ships']), offOpen = live.on('open', read);
    return () => {
        gone = true;
        clearInterval(timer);
        document.removeEventListener('visibilitychange', tick);
        offReadings?.();
        offOpen?.();
    };
}
