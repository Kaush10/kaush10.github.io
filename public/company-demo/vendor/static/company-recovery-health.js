const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const at = value => value ? new Date(value).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
export function healthDetailHtml(state) {
    const items = state?.items || [];
    const tone = p => ['ok', 'bad'].includes(p.tone) ? p.tone : '';
    const rows = items.map(p => `<li><i class="nw-dot" data-tone="${tone(p)}"></i><span>${esc(p.name)}</span><small>${esc(p.text)}</small></li>`).join('');
    const networkDetails = items.filter(p => p.id === 'network-route' && p.detail).map(p => `<p class="k-popout-say">${esc(p.detail)}</p>`).join('');
    const history = [...(state?.history || []), ...(state?.providerHistory || []).filter(e => ['healed on its own', 'recovered after sign-in', 'recovered', 'limit lifted'].includes(e.event)).map(e => ({ name: e.provider, event: e.event[0].toUpperCase() + e.event.slice(1), at: e.at }))].sort((a, b) => b.at - a.at).slice(0, 8);
    return `<ul class="k-popout-rows">${rows || '<li><span>Waiting for the first recorded check.</span></li>'}</ul><details class="k-fold nw-recoveries" data-health-details><summary>Checks and recoveries</summary>${networkDetails}<ul class="k-popout-rows">${history.map(e => `<li><span>${esc(e.name)} · ${esc(e.event)}</span><small>${esc(at(e.at))}</small></li>`).join('') || '<li><span>No recoveries recorded yet.</span></li>'}</ul></details>`;
}
export function recoveryHealthHtml(state, more = '') {
    const items = state?.items || [];
    const tone = p => ['ok', 'bad'].includes(p.tone) ? p.tone : '';
    const row = p => `<div class="k-row wrap"><span class="k-signal ${tone(p)}">${esc(p.name)}</span><span class="k-row-sub">${esc(p.text)}${p.checkedAt ? ` · checked ${esc(at(p.checkedAt))}` : ''}${p.evidenceAt ? ` · evidence ${esc(at(p.evidenceAt))}` : ''}${p.detail ? ` · ${esc(p.detail)}` : ''}</span></div>`;
    const history = [...(state?.history || []), ...(state?.providerHistory || []).filter(e => ['healed on its own', 'recovered after sign-in', 'recovered', 'limit lifted'].includes(e.event)).map(e => ({ name: e.provider, event: e.event[0].toUpperCase() + e.event.slice(1), at: e.at }))].sort((a, b) => b.at - a.at).slice(0, 8);
    const historyHtml = history.map(e => `<div class="k-row wrap"><span>${esc(e.name)} · ${esc(e.event)} at ${esc(at(e.at))}</span></div>`).join('') || `<p class="k-muted">${items.length ? 'No recoveries recorded yet.' : 'Waiting for the first recorded check.'}</p>`;
    return `<section class="ca-board-sec" aria-labelledby="now-health-title"><div class="k-sec"><h2 id="now-health-title">Health</h2><small>${state?.stale ? 'Check overdue' : state?.checkedAt ? `Checked ${esc(at(state.checkedAt))}` : 'Waiting for first check'}</small></div><div class="cn-health-signals" aria-label="Company health">${items.map(p => `<span class="k-signal ${tone(p)}" aria-label="${esc(`${p.name}: ${p.text}`)}" data-tip="${esc(p.text)}">${esc(p.id === 't3-admin' ? `T3: ${p.tone === 'ok' ? 'admin' : p.tone === 'bad' ? 'not admin' : 'check needed'}` : p.name)}</span>`).join('') || '<span class="k-muted">Health has not been checked yet.</span>'}</div><details class="k-fold" data-health-details><summary>Checks and recoveries</summary><div class="k-list">${items.map(row).join('')}${historyHtml}</div></details>${more}</section>`;
}
