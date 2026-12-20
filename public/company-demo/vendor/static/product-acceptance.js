import { api } from './api.js';
import { esc, fmtWhen } from './ui.js';
import { stableHTML } from './stable-html.js';
import { settingsGroupHtml, settingRowHtml } from './settings-parts.js';
const current = state => { const age = Date.now() - Date.parse(state?.at); return Number.isFinite(age) && age >= -60000 && age <= 600000; };
const failed = state => current(state) && state?.checks?.some(row => row.status === 'failed');
const label = (row, state) => !current(state) ? state?.at ? 'Out of date' : 'Not checked'
    : row.status === 'out-of-date' ? 'Out of date' : row.status === 'failed' ? 'Failed' : row.ok === true ? 'Pass' : 'Not checked';
const summary = state => !current(state) ? state?.at ? 'Checks are out of date' : 'Waiting for a check'
    : state.ok ? 'Basics are working' : failed(state) ? 'Basics need attention' : 'Some checks need updating';
export function productAcceptanceHtml(state, { privateView = false } = {}) {
    const status = summary(state);
    return `<section class="k-group" aria-label="Mail basics" data-product-acceptance><h3 class="k-eyebrow">Mail basics</h3>
    <p class="mail-settings-say">${esc(status)}${state?.at ? ` · Checked ${esc(fmtWhen(state.at))}` : ''}</p>
    <ul class="k-ledger">${(state?.checks || []).map(row => `<li class="k-row wrap"><span class="k-row-main"><span class="k-row-title">${esc(row.name)}</span><span class="k-row-sub">${esc(row.detail)}</span>${privateView && row.accounts ? row.accounts.map(account => `<span class="k-row-sub">Account ${esc(account.account)}: ${esc(account.detail || account.state || 'Unmeasured')}${account.at ? ` · ${esc(fmtWhen(account.at))}` : ''}</span>`).join('') : ''}</span><span class="k-pill sm">${label(row, state)}</span></li>`).join('')}</ul>
    ${privateView ? '<button type="button" class="k-btn tap" data-acceptance-check>Check Mail basics</button>' : '<a class="k-btn tap" href="/apps/mail/" data-link>Open Mail</a>'}</section>`;
}
export function mountMailAcceptance(root, { settings = false } = {}) {
    let alive = true, busy = false, value = null, error = '';
    function draw() {
        if (!alive)
            return;
        stableHTML(root, settings ? `<section class="k-settings-group" data-product-acceptance><div class="k-settings-group-body">${settingRowHtml({ kind: 'status', id: 'acceptance', label: 'Check Mail basics', sub: error || summary(value), state: busy ? 'checking' : error || failed(value) ? 'warn' : current(value) && value.ok ? 'ok' : 'off', disabled: busy }).replace('data-setting-action="acceptance"', 'data-acceptance-check')}</div></section>` + (value?.checks?.length ? settingsGroupHtml({ heading: 'Mail basics', rows: value.checks.map(row => ({ kind: 'info', label: row.name, sub: row.detail, value: label(row, value) })) }) : '') : productAcceptanceHtml(value, { privateView: true }) + (error ? `<p role="status" class="mail-settings-say">${esc(error)}</p>` : ''));
        const button = root.querySelector('[data-acceptance-check]');
        button.disabled = busy;
        if (!settings)
            button.textContent = busy ? 'Checking Mail basics…' : 'Check Mail basics';
    }
    async function read(run = false) {
        if (busy)
            return;
        busy = true;
        error = '';
        draw();
        try {
            value = await api(run ? 'POST' : 'GET', run ? '/api/mail/acceptance/check' : '/api/mail/acceptance', run ? {} : undefined);
        }
        catch {
            error = 'Mail checks are unavailable. Try again when this PC is connected.';
        }
        finally {
            busy = false;
            draw();
        }
    }
    const click = event => { if (event.target.closest('[data-acceptance-check]'))
        void read(true); };
    root.addEventListener('click', click);
    void read();
    return { redraw() { }, destroy() { alive = false; root.removeEventListener('click', click); root.remove(); } };
}
