import { api } from './api.js';
import { mountGoogleMail } from './company-google-mail.js';
const ACTIVE = ['starting', 'waiting', 'completing', 'checking'];
const time = at => at ? new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
const cloud = (url, label) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
const googleMark = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.52h3.24c1.89-1.74 2.98-4.31 2.98-7.37ZM12 22c2.7 0 4.96-.9 6.62-2.4l-3.24-2.52c-.9.6-2.05.97-3.38.97-2.6 0-4.81-1.76-5.6-4.13H3.06v2.6A10 10 0 0 0 12 22ZM6.4 13.92a6 6 0 0 1 0-3.84v-2.6H3.06a10 10 0 0 0 0 9.04l3.34-2.6ZM12 5.95c1.47 0 2.79.5 3.83 1.5l2.87-2.88A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.94 5.48l3.34 2.6C7.19 7.71 9.4 5.95 12 5.95Z"/></svg>';
export function googleSetup() {
    return `<section class="cc-google" aria-label="Google connection">
    <div class="k-card k-glass">
      <div class="k-card-head"><span class="k-icon-tile">${googleMark}</span><div><h2 class="k-card-title">Google</h2><p class="k-card-sub" data-google-description>Reading connection status…</p></div><span class="k-signal" data-google-state>Checking…</span></div>
      <ul class="k-ledger" data-google-access hidden>
        <li><span class="k-ledger-label">Gmail<small>Jane can find and read your mail</small></span><span class="k-ledger-value">Read-only</span></li>
        <li><span class="k-ledger-label">Calendar<small>Jane can read your calendars and events</small></span><span class="k-ledger-value">Read-only</span></li>
        <li data-google-home-access hidden><span class="k-ledger-label">Google Home<small>Google Assistant permission</small></span><span class="k-ledger-value">Granted</span></li>
      </ul>
      <p class="k-card-foot" data-google-proof></p>
      <div class="cc-google-actions"><button class="k-btn glass tap" type="button" data-google-verify hidden>Check connection</button><button class="k-btn ghost tap" type="button" data-google-refresh>Refresh status</button></div>
    <details class="k-fold" data-google-manage hidden><summary data-google-manage-label>Connect Google</summary>
    <div data-google-human hidden>
      <details class="k-fold" data-google-instructions><summary>Set up Google from this Mac or iPad</summary>
        <ol class="cc-google-steps">
          <li>Open ${cloud('https://console.cloud.google.com/projectcreate', 'Google Cloud')} and create or choose your personal project.</li>
          <li>In APIs &amp; Services → Library, enable ${cloud('https://console.cloud.google.com/apis/library/gmail.googleapis.com', 'Gmail API')} and ${cloud('https://console.cloud.google.com/apis/library/calendar-json.googleapis.com', 'Google Calendar API')} in that project.</li>
          <li>Open ${cloud('https://console.cloud.google.com/auth/overview', 'Google Auth Platform')}. Set an app name such as Jane. Choose External, keep the app in Testing, and add your own Google email under Audience → Test users. If asked for data access, choose Gmail read-only and Calendar read-only.</li>
          <li>Under Clients, create an OAuth client with application type <strong>Desktop app</strong>. Download its JSON file. Upload it below; you do not need to return to the PC.</li>
          <li>Choose Connect Google below. On Google's page, sign in yourself and grant both read-only permissions. Google also requests basic account identity. In Testing, you may see an unverified personal-app notice. Continue only for the app you created.</li>
          <li>The browser will try to open a localhost address and may say it cannot connect. That is expected on your Mac or iPad. Copy the <strong>whole address from the address bar</strong>, return here and paste it below. Keep that address private.</li>
        </ol>
        <p class="k-muted">Testing access may expire after seven days. Reconnect here if Google asks again. No passwords, return addresses or tokens go to the agents.</p>
      </details>
      <details class="k-fold" data-google-client-fold><summary data-google-client-label>Upload Desktop client JSON</summary>
        <form class="cc-google-form" data-google-client-form>
          <label>Desktop client JSON<input class="k-input" type="file" accept="application/json,.json" data-google-client required></label>
          <label class="k-row" data-google-replace-label hidden><input type="checkbox" data-google-replace><span>Replace saved client (keeps a backup)</span></label>
          <button type="submit" class="k-btn glass tap" data-google-upload>Save client</button>
        </form>
      </details>
      <div class="cc-google-form" data-google-connect hidden>
        <details class="k-fold"><summary>Optional Google Home access</summary><label class="k-row"><input type="checkbox" data-google-home><span>Also allow Google Home commands</span></label><p class="k-muted">This adds Google Assistant permission for Home controls. First enable ${cloud('https://console.cloud.google.com/apis/library/embeddedassistant.googleapis.com', 'Google Assistant API')} in the same project. Leave this off unless you want Home commands.</p></details>
        <div class="cc-google-actions"><button class="k-btn primary tap" type="button" data-google-start>Connect Google</button></div>
      </div>
      <div data-google-wait hidden>
        <p><a class="k-btn primary tap" data-google-link target="_blank" rel="noopener noreferrer">Open Google sign-in</a></p>
        <p class="k-muted">Sign in in that tab, then copy the entire localhost address from its address bar. Return here to finish.</p>
        <form class="cc-google-form" data-google-return-form>
          <label>Return address from Google<input class="k-input" type="password" autocomplete="off" spellcheck="false" data-google-return required placeholder="Paste the complete localhost address"></label>
          <button class="k-btn primary tap" type="submit" data-google-finish>Finish connection</button>
        </form>
      </div>
      <button class="k-btn ghost tap" type="button" data-google-cancel hidden>Cancel sign-in</button>
    </div></details>
    <p class="k-muted" data-google-staff hidden>Kaush connects Google here from his browser.</p>
    <p class="k-muted" role="status" aria-live="polite" data-google-message></p>
    </div>
  </section>`;
}
export function mountCompanyGoogle(root, { request = api, pollMs = 2000, onReady = () => { } } = {}) {
    root.innerHTML = googleSetup();
    let closed = false, busy = false, version = 0, data = null, actionError = '', timer = null, stopMail = null;
    const mailRoot = document.createElement('div');
    root.querySelector('.k-card').append(mailRoot);
    const el = name => root.querySelector(`[data-google-${name}]`);
    const schedule = () => {
        clearTimeout(timer);
        timer = null;
        if (closed || busy || document.hidden || !ACTIVE.includes(data?.signIn?.state))
            return;
        timer = setTimeout(() => { timer = null; void load(); }, pollMs);
    };
    function draw() {
        if (closed || !data)
            return;
        const f = data.signIn || { state: 'idle' }, active = ACTIVE.includes(f.state), connected = data.state === 'connected';
        el('state').textContent = connected ? 'Connected' : data.clientSaved ? 'Needs sign-in' : 'Needs setup';
        el('state').className = `k-signal ${connected ? 'ok' : 'warn'}`;
        el('description').textContent = connected ? 'Jane reads your mail and calendar' : data.clientSaved ? 'Ready for your Google sign-in' : 'Connect your mail and calendar to Jane';
        el('access').hidden = !connected;
        el('home-access').hidden = !connected || data.checks?.home !== true;
        el('proof').textContent = connected ? `Gmail and Calendar checked ${time(data.checkedAt)}.` : '';
        el('verify').hidden = !data.canSignIn || !data.clientSaved || active;
        el('manage').hidden = !data.canSignIn;
        el('manage-label').textContent = connected ? 'Manage connection' : 'Connect Google';
        el('start').textContent = connected ? 'Reconnect Google' : 'Connect Google';
        el('human').hidden = !data.canSignIn;
        el('staff').hidden = data.canSignIn || connected;
        el('connect').hidden = !data.clientSaved || active;
        el('client-fold').hidden = active;
        el('replace-label').hidden = !data.clientSaved;
        el('client-label').textContent = data.clientSaved ? 'Change Desktop client JSON' : 'Upload Desktop client JSON';
        el('wait').hidden = f.state !== 'waiting';
        el('cancel').hidden = !active;
        if (f.state === 'waiting')
            el('link').href = f.url;
        else
            el('link').removeAttribute('href');
        for (const button of root.querySelectorAll('button'))
            button.disabled = busy;
        for (const input of root.querySelectorAll('input'))
            input.disabled = busy;
        if (!active && f.state !== 'idle')
            el('return').value = '';
        const message = { starting: 'Preparing your Google link…', completing: 'Completing Google sign-in…', checking: 'Checking read-only Gmail and Calendar access…', cancelled: 'Sign-in cancelled.' };
        el('message').textContent = actionError || f.message || message[f.state] || '';
    }
    async function load() {
        const mine = ++version;
        try {
            const result = await request('GET', '/api/company/google', undefined, { fresh: true });
            if (closed || mine !== version)
                return;
            const first = !data, wasConnected = data?.state === 'connected';
            if (data?.signIn?.state !== result.signIn?.state)
                actionError = '';
            data = result;
            draw();
            if (data.canSignIn && !stopMail)
                stopMail = mountGoogleMail(mailRoot, { request, pollMs });
            if (first) {
                el('manage').open = data.state !== 'connected';
                el('home').checked = data.checks?.home === true || data.signIn?.home === true;
            }
            if (!wasConnected && data.state === 'connected') {
                el('manage').open = false;
                el('instructions').open = false;
                el('client-fold').open = false;
            }
            if (ACTIVE.includes(data.signIn?.state))
                el('manage').open = true;
            if (first && !data.clientSaved && data.canSignIn) {
                el('instructions').open = true;
                el('client-fold').open = true;
            }
        }
        catch {
            if (!closed && mine === version)
                el('message').textContent = 'Google status could not be read. Try Refresh Google status.';
        }
        finally {
            schedule();
        }
    }
    async function action(url, body = {}) {
        if (busy || closed)
            return;
        busy = true;
        actionError = '';
        ++version;
        draw();
        try {
            await request('POST', `/api/company/google/${url}`, body);
            if (closed)
                return;
            if (url === 'client') {
                el('client').value = '';
                el('client-fold').open = false;
                el('instructions').open = false;
            }
            if (url === 'signin/complete')
                el('return').value = '';
            await load();
        }
        catch (error) {
            if (!closed) {
                actionError = error.status ? error.message : 'Google could not finish that step. Try again.';
                el('message').textContent = actionError;
            }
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
    const submit = async (event) => {
        if (event.target === el('client-form')) {
            event.preventDefault();
            const file = el('client').files?.[0];
            if (!file || file.size > 32000) {
                el('message').textContent = 'Choose the Google Desktop client JSON (under 32 KB).';
                return;
            }
            try {
                await action('client', { client: await file.text(), replace: el('replace').checked });
            }
            catch {
                el('message').textContent = 'The selected JSON could not be read. Choose it again.';
            }
        }
        if (event.target === el('return-form')) {
            event.preventDefault();
            void action('signin/complete', { id: data?.signIn?.id, redirect: el('return').value });
        }
    };
    const click = event => {
        const button = event.target.closest('button');
        if (!button || busy)
            return;
        if (button === el('start'))
            void action('signin', { home: el('home').checked });
        if (button === el('verify'))
            void action('verify');
        if (button === el('cancel'))
            void action('signin/cancel');
        if (button === el('refresh'))
            void load();
    };
    const visibility = () => { clearTimeout(timer); timer = null; if (!document.hidden && !busy && ACTIVE.includes(data?.signIn?.state))
        void load(); };
    document.addEventListener('visibilitychange', visibility);
    root.addEventListener('submit', submit);
    root.addEventListener('click', click);
    void load().finally(() => { if (!closed)
        onReady(); });
    return () => { closed = true; ++version; clearTimeout(timer); stopMail?.(); document.removeEventListener('visibilitychange', visibility); root.removeEventListener('submit', submit); root.removeEventListener('click', click); el('return').value = ''; el('client').value = ''; el('link').removeAttribute('href'); };
}
