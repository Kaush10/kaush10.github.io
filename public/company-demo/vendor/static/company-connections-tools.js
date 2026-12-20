import { esc } from './ui.js';
const label = { 'needs-signin': 'Needs sign-in', failing: 'Failing', connected: 'Connected', configured: 'Configured' };
const tone = { 'needs-signin': 'warn', failing: 'bad', connected: 'ok', configured: '' };
const time = at => at ? new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Not checked';
const row = (name, value) => `<li><span class="k-ledger-label">${esc(name)}<small>${esc(value)}</small></span></li>`;
export function connectionTools(rows = []) {
    return `<section class="cc-tools k-group" aria-label="Tools beyond the models"><div class="k-group-head"><h2 class="k-eyebrow">Tools beyond the models</h2><span class="k-faint">${rows.filter(r => r.state === 'connected').length} connected</span></div>
    <div class="k-card k-glass"><div class="k-list">${rows.map(r => `<div class="k-row wrap"><details class="k-fold k-row-main" data-keep="tool:${esc(r.id)}"><summary><span class="k-row-main"><span class="k-row-title">${esc(r.name)}</span><span class="k-row-sub">${esc(r.audience || r.providers.join(', '))} · ${esc(r.kind)}</span></span><span class="k-signal ${tone[r.state] || ''}">${esc(label[r.state] || 'Configured')}</span></summary>
      <ul class="k-ledger dense">${row('Evidence', `${r.evidence} · ${time(r.at)}`)}${row('Source', r.source)}${r.version ? row('Version', r.version) : ''}${row('Providers', r.providers.join(', '))}${row('Access', r.access)}</ul>
      <p class="k-muted">${esc(r.accessDetail)}</p>
      ${r.tools.length ? `<details class="k-fold" data-keep="tools:${esc(r.id)}"><summary>${r.tools.length} tools</summary><p class="k-muted">${r.tools.map(esc).join(', ')}</p></details>` : '<p class="k-muted">Tool list has not been checked.</p>'}
      ${r.signin ? `<div class="k-notice"><span><p>${esc(r.signin.message)}</p><a class="k-btn glass tap" href="${esc(r.signin.url)}" target="_blank" rel="noopener noreferrer">${esc(r.signin.label)}</a></span></div>` : ''}
    </details></div>`).join('') || '<p class="k-empty">No tools beyond the models yet.</p>'}</div></div></section>`;
}
