import { api } from './api.js';
import { esc, fmtCompact, fmtWhen } from './ui.js';
import { stableHTML } from './stable-html.js';
import { effortName } from './company.js';
export const MODELS_PATH = '/apps/company/models';
const money = (n) => (n == null ? null : n > 0 && n < 0.005 ? 'under $0.01' : `$${n < 1 ? n.toFixed(2) : n.toFixed(n < 10 ? 2 : 0)}`);
function ours(o) {
    return [`${o.tickets} ticket${o.tickets === 1 ? '' : 's'}`, `${o.shipRate}% shipped`, o.usdPerShip == null ? null : `${money(o.usdPerShip)} a ship`, o.stuckRate ? `${o.stuckRate}% stuck` : null].filter(Boolean).join(' · ');
}
function effortRow(e, m, top) {
    const picks = m.picks ? [e.effort === m.picks.smartest ? 'smartest' : null, e.effort === m.picks.value && m.picks.value !== m.picks.smartest ? 'best value' : null].filter(Boolean) : [];
    const share = e.intelligence == null || !top ? null : e.intelligence / top;
    return `<li><div class="k-row wrap cm-effort">
    <span class="k-row-main"><span class="k-row-title">${esc(effortName(e.effort))}${picks.length ? ` <span class="cm-pick">${esc(picks.join(' · '))}</span>` : ''}</span>
      <span class="k-row-sub">${e.intelligence == null ? 'Intelligence not listed' : `Intelligence <b class="k-num">${esc(e.intelligence)}</b>`}</span>
      ${share == null ? '' : `<span class="k-rank-bar" aria-hidden="true"><i style="width:${(share * 100).toFixed(1)}%"></i></span>`}
</span>
    <span class="k-rowwhen">${e.costPerTask == null ? '<small>Cost not listed</small>' : `<b>${esc(money(e.costPerTask))}</b><small>a task${e.tokensPerTask == null ? '' : ` · ${esc(fmtCompact(e.tokensPerTask))} tokens`}</small>`}</span>
    ${e.ours ? `<span class="k-row-sub cm-ours">Ours: ${esc(ours(e.ours))}</span>` : ''}
  </div></li>`;
}
function effortsHtml(m, top) {
    const key = (e) => (m.picks && (e.effort === m.picks.smartest || e.effort === m.picks.value)) || e.ours;
    let shown = m.efforts.filter(key);
    if (!shown.length)
        shown = [m.efforts.reduce((a, b) => ((b.intelligence ?? -1) > (a.intelligence ?? -1) ? b : a))];
    const rest = m.efforts.filter((e) => !shown.includes(e));
    const list = (xs) => `<ul class="k-list">${xs.map((e) => effortRow(e, m, top)).join('')}</ul>`;
    return `${list(shown)}${rest.length ? `<details class="k-fold cm-more"><summary>${esc(`${rest.length} more: ${rest.map((e) => effortName(e.effort)).join(', ')}`)}</summary>${list(rest)}</details>` : ''}`;
}
function trimHtml(t) {
    if (!t?.employees?.length)
        return '';
    const top = [...t.employees].sort((a, b) => (b.before ?? 0) - (a.before ?? 0));
    const since = t.days < 0.25 ? 'too early to say' : `since, over ${t.days} day${t.days === 1 ? '' : 's'}`;
    return `<section class="k-card k-glass cm-model cm-trim"><header class="cm-head"><h2 class="k-h3">$ a week per agent</h2>
      <p class="k-faint">The week before the stack trim of ${esc(fmtWhen(t.at))} (Haiku in, Sonnet out, compact at 200K, no wakes for "Shipped" lines) and ${esc(since)}. API-equivalent list prices.</p></header>
    ${trimList(top.slice(0, 6))}${top.length > 6 ? `<details class="k-fold cm-more"><summary>${esc(`${top.length - 6} more agents`)}</summary>${trimList(top.slice(6))}</details>` : ''}</section>`;
}
function trimList(rows) {
    return `<ul class="k-list">${rows.map((r) => `<li><div class="k-row wrap"><span class="k-row-main"><span class="k-row-title">${esc(r.name)}</span></span>
      <span class="k-rowwhen"><b>${esc(money(r.before) || '$0')} → ${r.after == null ? '…' : esc(money(r.after) || '$0')}</b><small>a week</small></span></div></li>`).join('')}</ul>`;
}
export function modelsHtml(d) {
    const src = d.source;
    const groups = new Map();
    for (const m of d.models) {
        const lab = m.lab || 'Other models';
        if (!groups.has(lab))
            groups.set(lab, []);
        groups.get(lab).push(m);
    }
    const when = src ? `Scores of ${fmtWhen(src.catalogFetchedAt)}, checked ${fmtWhen(src.importedAt)}. ` : '';
    const credit = `<p class="k-faint cm-credit">${esc(when)}${esc(d.credit.text)} ${d.credit.links.map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noreferrer">${esc(t)}</a>`).join(' · ')}</p>`;
    if (!d.models.some((m) => m.efforts.length))
        return `<p class="k-muted">No model data yet: it's fetched once a day.</p>${credit}`;
    const top = Math.max(0, ...d.models.flatMap((m) => m.efforts.map((e) => e.intelligence ?? 0)));
    return `${src && !src.ok ? `<p class="k-notice bad" role="alert"><span>The last scores check failed: ${esc(src.error)}</span></p>` : ''}
    ${phone() && groups.size > 1 ? `<nav class="k-seg well cm-labs" role="group" aria-label="Provider">${[...groups.keys()].map((lab, i) => `<button type="button" data-cm-lab="${i}" aria-pressed="${i === labShown}">${esc(lab)}</button>`).join('')}</nav>` : ''}
    ${[...groups].map(([lab, models], i) => `<section class="cm-provider" aria-label="${esc(lab)}"${phone() && groups.size > 1 && i !== labShown ? ' hidden' : ''} data-cm-i="${i}"><h2 class="k-eyebrow">${esc(lab)}</h2><div class="cm-models">${models.map((m) => `<section class="k-card k-glass cm-model">
      <header class="cm-head"><h2 class="k-h3">${esc(m.name)}</h2>
        <p class="k-faint">${esc([m.usageTurns30d == null ? null : `${fmtCompact(m.usageTurns30d)} turns in T3 Code in 30 days`].filter(Boolean).join(' · '))}</p></header>
      ${m.efforts.length ? effortsHtml(m, top) : '<p class="k-faint">Not listed by Slopalytics yet.</p>'}
      ${m.unknownEffort ? `<p class="k-faint cm-older">${esc(ours(m.unknownEffort))} from before effort was recorded</p>` : ''}
    </section>`).join('')}</div></section>`).join('')}
    ${trimHtml(d.trim)}
    ${credit}`;
}
const skelEffort = (name, ours) => `<li><div class="k-row wrap cm-effort"><span class="k-row-main"><span class="k-row-title"><i class="k-skel-t" style="--w:${name}"></i></span>
      <span class="k-row-sub"><i class="k-skel-t" style="--w:6.5em"></i></span><span class="k-rank-bar"></span></span>
    <span class="k-rowwhen"><b><i class="k-skel-t" style="--w:2.6em"></i></b><small><i class="k-skel-t" style="--w:6.5em"></i></small></span>
    <span class="k-row-sub cm-ours"><i class="k-skel-t" style="--w:${ours}"></i></span></div></li>`;
const skelModel = (name, sub) => `<section class="k-card k-glass cm-model"><header class="cm-head"><h2 class="k-h3"><i class="k-skel-t" style="--w:${name}"></i></h2><p class="k-faint"><i class="k-skel-t" style="--w:${sub}"></i></p></header>
    <ul class="k-list">${skelEffort('2.2em', '15em')}${skelEffort('2.8em', '16em')}${skelEffort('2em', '14em')}</ul><details class="k-fold cm-more"><summary><i class="k-skel-t" style="--w:7.5em"></i></summary></details>
    <p class="k-faint cm-older"><i class="k-skel-t" style="--w:17em"></i> <i class="k-skel-t" style="--w:9em"></i></p></section>`;
const MODELS_SKEL = `<div data-loading aria-hidden="true" inert><section class="cm-provider"><h2 class="k-eyebrow"><i class="k-skel-t" style="--w:3.6em"></i></h2><div class="cm-models">${skelModel('6em', '16em')}${skelModel('6.6em', '15em')}</div></section></div>
  <p class="k-sr-only" role="status">Reading model data</p>`;
let labShown = 0;
const phone = () => !!globalThis.document?.body?.classList.contains('ph');
export function mountModels(root) {
    root.addEventListener('click', (e) => {
        const b = e.target.closest('[data-cm-lab]');
        if (!b)
            return;
        labShown = +b.dataset.cmLab;
        for (const x of root.querySelectorAll('[data-cm-lab]'))
            x.setAttribute('aria-pressed', String(x === b));
        for (const sec of root.querySelectorAll('[data-cm-i]'))
            sec.hidden = +sec.dataset.cmI !== labShown;
    });
    let gone = false;
    root.innerHTML = `<div class="cr cm"><header class="cw-title"><h1 class="k-sr-only">Models</h1><a class="k-btn glass" href="/apps/company/settings/models" data-link>Model settings</a></header><div data-body aria-busy="true">${MODELS_SKEL}</div></div>`;
    const body = root.querySelector('[data-body]');
    api('GET', '/api/company/models').then((d) => { if (!gone) {
        body.removeAttribute('aria-busy');
        stableHTML(body, modelsHtml(d));
    } }, (err) => { if (!gone) {
        body.removeAttribute('aria-busy');
        stableHTML(body, `<p class="k-notice bad" role="alert"><span>Model data couldn’t load. ${esc(err.message)}</span></p>`);
    } });
    return () => { gone = true; };
}
