import { api } from './api.js';
import { esc } from './ui.js';
import { stableHTML } from './stable-html.js';
const githubMark = `<svg class="cg-mark" viewBox="0 0 24 24" width="32" height="32" fill="currentColor" aria-hidden="true"><path d="M12 .297C5.37.297 0 5.67 0 12.297c0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.043-1.61-4.043-1.61-.546-1.387-1.333-1.756-1.333-1.756-1.09-.745.083-.729.083-.729 1.205.084 1.838 1.237 1.838 1.237 1.07 1.835 2.809 1.305 3.495.998.108-.776.418-1.305.762-1.605-2.665-.3-5.466-1.334-5.466-5.931 0-1.31.469-2.381 1.236-3.221-.124-.303-.536-1.523.117-3.176 0 0 1.008-.323 3.301 1.23a11.52 11.52 0 0 1 3.003-.404c1.02.005 2.047.138 3.006.404 2.291-1.553 3.297-1.23 3.297-1.23.655 1.653.243 2.873.119 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.805 5.628-5.479 5.924.43.372.823 1.102.823 2.222 0 1.606-.015 2.898-.015 3.293 0 .322.216.694.825.576C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>`;
const time = at => at ? new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
const n = value => Number(value).toLocaleString();
const external = (url, label, classes = '') => `<a${classes ? ` class="${classes}"` : ''} href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
const row = (label, value, detail = '') => `<li><span class="k-ledger-label">${esc(label)}${detail ? `<small>${esc(detail)}</small>` : ''}</span><span class="k-ledger-value">${value}</span></li>`;
function signIn(data, busy) {
    const flow = data.signIn || { state: 'idle' };
    if (!data.canSignIn)
        return '<p class="k-muted">Kaush can sign in from his own Settings.</p>';
    if (flow.state === 'waiting')
        return `<div class="k-card k-glass-clear" data-key="device"><h3 class="k-card-title">Finish signing in</h3><ol><li>Open ${external('https://github.com/login/device', 'github.com/login/device')}.</li><li>Enter <strong class="cg-device-code">${esc(flow.code)}</strong> yourself.</li><li>Approve the connection on GitHub.</li></ol><p class="k-muted">This code expires ${esc(time(flow.endsAt))}. This room will update when you finish.</p><button type="button" class="k-btn tap ghost" data-github-cancel${busy ? ' disabled' : ''}>Cancel sign-in</button></div>`;
    if (flow.state === 'starting')
        return `<p role="status">Starting GitHub sign-in…</p><button type="button" class="k-btn tap ghost" data-github-cancel${busy ? ' disabled' : ''}>Cancel sign-in</button>`;
    return `<div class="k-card k-glass-clear" data-key="device"><h3 class="k-card-title">Sign in to GitHub</h3><p>${esc(flow.message || 'Get a one-time code, then enter it yourself on GitHub. Your sign-in stays in GitHub CLI on this PC.')}</p><button type="button" class="k-btn tap primary" data-github-signin${busy ? ' disabled' : ''}>${busy ? 'Starting…' : 'Sign in to GitHub'}</button></div>`;
}
export function githubView(data, { busy = false } = {}) {
    const { account, repository: repo, lastPush, attempt, pending, scope } = data;
    const signedIn = account.state === 'signed-in';
    const headline = signedIn ? account.login : account.state === 'signed-out' ? 'Not signed in' : 'Account unavailable';
    const signal = attempt.state === 'failed' ? ['bad', 'Backup needs attention'] : attempt.state === 'passed' ? ['ok', 'Last backup succeeded'] : ['', 'No backup result'];
    let html = `<div class="cg-account" data-key="account">${githubMark}<div><h3 class="k-h2">${esc(headline)}</h3><p class="k-muted">${signedIn ? 'Signed in on this PC' : esc(account.message || '')}</p></div><button type="button" class="k-btn tap ghost" data-github-refresh${busy ? ' disabled' : ''}>Refresh</button></div>`;
    if (!signedIn && account.state === 'signed-out')
        html += `<section class="k-section" data-key="signin">${signIn(data, busy)}</section>`;
    html += `<section class="k-group" data-key="backup"><div class="k-group-head"><h3 class="k-eyebrow">Backup</h3><span class="k-signal ${signal[0]}">${signal[1]}</span></div>`;
    if (attempt.failure)
        html += `<p class="cg-reason">${Number.isSafeInteger(attempt.failedNights) && attempt.failedNights > 0 ? `<b>${n(attempt.failedNights)} failed ${attempt.failedNights === 1 ? 'night' : 'nights'}.</b> ` : ''}${esc(attempt.failure.message)}</p>`;
    html += `<ul class="k-ledger">${lastPush ? row('Last successful push', esc(time(lastPush.at)) + (lastPush.url ? `<br>${external(lastPush.url, lastPush.hash.slice(0, 12))}` : '')) : '<li>No successful push is recorded yet.</li>'}
    ${repo ? row('Repository', external(repo.url, repo.name), repo.visibility === 'private' ? 'Private repository' : repo.visibility === 'public' ? 'Public repository — backup must stay private' : 'Privacy could not be checked') + row('Branch', esc(repo.branch)) : '<li>Backup repository could not be read. Try Refresh.</li>'}
    ${attempt.at ? row('Latest attempt', esc(time(attempt.at)), attempt.state === 'failed' ? 'Failed' : attempt.state === 'passed' ? 'Succeeded' : '') : ''}</ul></section>`;
    html += `<section class="k-group" data-key="pending"><div class="k-group-head"><h3 class="k-eyebrow">Not yet pushed</h3></div><ul class="k-ledger">
    ${row('Committed work', pending.ahead === null ? 'Could not compare' : `${n(pending.ahead)} ${pending.ahead === 1 ? 'commit' : 'commits'}`, pending.comparisonSource)}
    ${pending.fileCount !== null ? row('Files changed', n(pending.fileCount), 'In those commits; excluded files are omitted') : ''}
    ${pending.behind ? row('Newer work on GitHub', `${n(pending.behind)} ${pending.behind === 1 ? 'commit' : 'commits'}`, 'The backup will not replace newer work') : ''}
    ${pending.uncommitted ? row('Uncommitted files', n(pending.uncommitted.tracked + pending.uncommitted.untracked), 'These changes need a commit before they can be backed up') : ''}</ul>
    ${pending.commits.length ? `<details class="k-fold" data-key="commits" data-github-fold="commits"><summary>Latest ${pending.commits.length}${pending.ahead > pending.commits.length ? ` of ${n(pending.ahead)}` : ''} pending commits</summary><ul class="k-ledger">${pending.commits.map(c => row(c.subject, `<code>${esc(c.hash.slice(0, 12))}</code>`, time(c.at))).join('')}</ul></details>` : ''}
    ${pending.files.length ? `<details class="k-fold" data-key="files" data-github-fold="files"><summary>Changed files${pending.fileCount > pending.files.length ? ` (first ${pending.files.length})` : ''}</summary><ul class="k-ledger">${pending.files.map(f => `<li>${esc(f)}</li>`).join('')}</ul></details>` : ''}</section>
    <section class="k-section" data-key="scope"><details class="k-fold" data-github-fold="scope"><summary>What this backup includes</summary><p>${esc(scope.description)}</p><p class="k-muted">${esc(scope.excluded)}</p></details></section>`;
    return html;
}
export function mountCompanyGitHub(body, status, { request = api, pollMs = 2000, onValue = () => { } } = {}) {
    let closed = false, version = 0, timer = null, data = null, busy = false;
    body.setAttribute('aria-busy', 'true');
    status.setAttribute('data-loading', '');
    status.setAttribute('role', 'status');
    status.textContent = 'Checking GitHub…';
    const draw = () => {
        if (!data || closed)
            return;
        const folds = new Map([...body.querySelectorAll('[data-github-fold]')].map(el => [el.dataset.githubFold, el.open]));
        stableHTML(body, githubView(data, { busy }));
        for (const el of body.querySelectorAll('[data-github-fold]'))
            if (folds.has(el.dataset.githubFold))
                el.open = folds.get(el.dataset.githubFold);
        body.removeAttribute('aria-busy');
        status.removeAttribute('data-loading');
    };
    const schedule = () => {
        clearTimeout(timer);
        if (closed)
            return;
        const signing = ['starting', 'waiting'].includes(data?.signIn?.state);
        if (signing)
            timer = setTimeout(() => { timer = null; if (!document.hidden)
                void load(true);
            else
                schedule(); }, pollMs);
    };
    async function load(flowOnly = false) {
        const mine = ++version;
        try {
            const result = await request('GET', flowOnly ? '/api/company/github/signin' : '/api/company/github');
            if (closed || mine !== version)
                return;
            if (flowOnly) {
                data = { ...data, signIn: result };
                if (result.state === 'completed') {
                    await load();
                    return;
                }
            }
            else
                data = result;
            draw();
            onValue(data);
            status.textContent = `Checked ${time(data.checkedAt)}`;
        }
        catch (error) {
            if (!closed && mine === version) {
                body.removeAttribute('aria-busy');
                status.removeAttribute('data-loading');
                status.textContent = data ? `GitHub could not be checked. Readings from ${time(data.checkedAt)} are out of date. Try Refresh.` : 'GitHub could not be checked. Try Refresh.';
                if (!data)
                    stableHTML(body, '<button type="button" class="k-btn tap ghost" data-github-refresh>Refresh</button>');
            }
        }
        finally {
            if (!closed && mine === version)
                schedule();
        }
    }
    const click = async (event) => {
        const target = event.target.closest('[data-github-refresh], [data-github-signin], [data-github-cancel]');
        if (!target || busy || closed)
            return;
        if (target.hasAttribute('data-github-refresh')) {
            busy = true;
            draw();
            await load();
            busy = false;
            draw();
            return;
        }
        busy = true;
        ++version;
        clearTimeout(timer);
        draw();
        try {
            const result = await request('POST', target.hasAttribute('data-github-cancel') ? '/api/company/github/signin/cancel' : '/api/company/github/signin', {});
            if (!closed) {
                data = { ...data, signIn: result };
                status.textContent = '';
            }
        }
        catch (error) {
            if (!closed)
                status.textContent = error.message || 'GitHub sign-in could not start. Try Refresh.';
        }
        finally {
            busy = false;
            if (!closed) {
                draw();
                schedule();
            }
        }
    };
    body.addEventListener('click', click);
    void load();
    return () => { closed = true; ++version; clearTimeout(timer); body.removeEventListener('click', click); };
}
