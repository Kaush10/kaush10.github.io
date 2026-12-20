import { api } from './api.js';
export function mountGoogleMail(root, { request = api, pollMs = 2000 } = {}) {
    root.classList.add('cc-google');
    root.innerHTML = `<details class="k-fold" data-mail-permission><summary>Optional Gmail actions</summary>
    <p>Archive, star and mark read/unread in Gmail when you choose an action in Mail. Pins, snooze and reminders stay on this PC.</p>
    <p class="k-muted">Adds Google's <code>gmail.modify</code> permission for the same connected account. Google also permits sending with this grant; Here Mail uses only these three manual label changes. Sending stays off unless you turn it on for an account in Mail's settings; deletion and automatic actions stay unavailable.</p>
    <p class="k-muted">Your read connection stays in place if you cancel or Google declines. “Use local actions” stops future Gmail changes here; it does not revoke Google's saved grant or undo earlier changes.</p>
    <p role="status" aria-live="polite" data-mail-permission-status>Reading permission…</p>
    <div class="cc-google-actions"><button class="k-btn tap" data-mail-consent-start>Allow Gmail actions</button><button class="k-btn tap" data-mail-consent-local hidden>Use local actions</button><button class="k-btn tap" data-mail-consent-refresh>Refresh status</button></div>
    <div data-mail-consent-wait hidden><p><a class="k-btn primary tap" data-mail-consent-link target="_blank" rel="noopener noreferrer">Open Google permission</a></p>
    <form class="cc-google-form" data-mail-consent-return><label>Return address from Google<input class="k-input" type="password" autocomplete="off" spellcheck="false" required></label><button class="k-btn tap" type="submit">Finish permission</button></form></div>
    <button class="k-btn tap" data-mail-consent-cancel hidden>Cancel permission</button></details>`;
    let closed = false, busy = false, data, timer, version = 0;
    const el = name => root.querySelector(`[data-mail-consent-${name}]`), status = root.querySelector('[data-mail-permission-status]');
    const active = () => ['starting', 'waiting', 'completing', 'checking'].includes(data?.signIn?.state);
    const schedule = () => { clearTimeout(timer); if (!closed && !document.hidden && active())
        timer = setTimeout(load, pollMs); };
    function draw() {
        const flow = data.signIn || {}, connected = data.state === 'connected';
        status.textContent = flow.message || ({ starting: 'Preparing permission…', waiting: 'Finish in your Google tab.', completing: 'Completing permission…', checking: 'Checking the granted scope and matching account…', cancelled: 'Permission cancelled. Your read connection is unchanged.', failed: 'Permission did not finish. Your read connection is unchanged.' })[flow.state] || (connected ? 'Gmail actions enabled. Originals remain in All Mail.' : 'Local actions available. Gmail changes need your optional permission.');
        el('start').hidden = connected || active();
        el('start').textContent = data.canEnable ? 'Enable saved Gmail permission' : 'Allow Gmail actions';
        el('local').hidden = !connected;
        el('wait').hidden = flow.state !== 'waiting';
        el('cancel').hidden = !active();
        if (flow.state === 'waiting') {
            el('link').href = flow.url;
            root.querySelector('details').open = true;
        }
        else {
            el('link').removeAttribute('href');
            el('return').querySelector('input').value = '';
        }
        for (const control of root.querySelectorAll('button,input'))
            control.disabled = busy;
    }
    async function load() {
        const mine = ++version;
        try {
            const value = await request('GET', '/api/company/google/mail');
            if (closed || mine !== version)
                return;
            data = value;
            draw();
        }
        catch (error) {
            if (!closed && mine === version) {
                status.textContent = error.status === 403 ? 'Kaush can enable Gmail actions from his private session.' : 'Permission status is unavailable. Local Mail actions still work.';
                el('start').hidden = true;
            }
        }
        finally {
            schedule();
        }
    }
    async function action(route, body = {}) {
        if (busy || closed)
            return;
        busy = true;
        ++version;
        if (data)
            draw();
        try {
            await request('POST', `/api/company/google/mail/${route}`, body);
            await load();
        }
        catch (error) {
            if (!closed)
                status.textContent = error.status ? error.message : 'This step could not finish. Refresh permission status.';
        }
        finally {
            busy = false;
            if (!closed) {
                for (const control of root.querySelectorAll('button,input'))
                    control.disabled = false;
                schedule();
            }
        }
    }
    const click = event => {
        if (event.target.closest('[data-mail-consent-start]'))
            void action(data?.canEnable ? 'enable' : 'signin');
        if (event.target.closest('[data-mail-consent-local]'))
            void action('disable');
        if (event.target.closest('[data-mail-consent-cancel]'))
            void action('cancel');
        if (event.target.closest('[data-mail-consent-refresh]'))
            void load();
    };
    const submit = event => { if (event.target === el('return')) {
        event.preventDefault();
        const input = el('return').querySelector('input'), redirect = input.value;
        input.value = '';
        void action('complete', { id: data?.signIn?.id, redirect });
    } };
    const visibility = () => { clearTimeout(timer); if (!document.hidden && active())
        void load(); };
    root.addEventListener('click', click);
    root.addEventListener('submit', submit);
    document.addEventListener('visibilitychange', visibility);
    void load();
    return () => { closed = true; ++version; clearTimeout(timer); el('return').querySelector('input').value = ''; el('link').removeAttribute('href'); root.removeEventListener('click', click); root.removeEventListener('submit', submit); document.removeEventListener('visibilitychange', visibility); };
}
