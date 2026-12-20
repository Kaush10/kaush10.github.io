import { api } from './api.js';
import { liveRefresh } from './live.js';
import { avatar, esc, ICONS } from './ui.js';
import { effortName, modelName } from './company.js';
import { barChart } from '/company-demo/vendor/ds/chart.js';
import { stableHTML } from './stable-html.js';
export const REVIEW = '/apps/company/review';
const memory = { data: null, at: 0, open: new Set() };
const fold = (w, key) => ` data-fold="${esc(key)}"${memory.open.has(`${w.week}:${key}`) ? ' open' : ''}`;
const usd = (n) => `$${(n || 0).toLocaleString('en-US', { maximumFractionDigits: n >= 100 ? 0 : 2 })}`;
const day = (d, o = { month: 'short', day: 'numeric' }) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', o);
const range = (w) => `${day(w.from)} – ${w.from.slice(5, 7) === w.to.slice(5, 7) ? day(w.to, { day: 'numeric' }) : day(w.to)}`;
const nextMonday = (w) => { const d = new Date(`${w.to}T12:00:00`); d.setDate(d.getDate() + 1); return d; };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const ROLE = { ceo: 'CEO', builder: 'Builder', 'design-engineer': 'Design', 'lead-engineer': 'Lead engineer', diagnostician: 'Diagnostician', caretaker: 'Caretaker', 'company-auditor': 'Auditor', 'design-auditor': 'Design auditor' };
const PREV = ICONS.back, NEXT = ICONS.chevron;
const model = (s = '') => { const [id, effort] = String(s).split(' '); return id ? `${modelName(id)}${effort ? ` ${effortName(effort)}` : ''}` : ''; };
const weekHref = (d, w) => (w === d.weeks[0] ? REVIEW : `${REVIEW}/${w.week}`);
const spent = (x) => (x.claudeUsd || 0) + (x.codexUsd || 0);
const brain = (p, at) => (p.claudeUsd > p.codexUsd ? 'claude' : p.codexUsd > p.claudeUsd ? 'codex'
    : /claude|opus|sonnet|haiku/i.test(at?.model || '') ? 'claude' : /gpt|sol|luna|astra|codex/i.test(at?.model || '') ? 'codex' : '');
function pager(d, w) {
    const i = d.weeks.indexOf(w), older = d.weeks[i + 1], newer = d.weeks[i - 1];
    const step = (x, icon, label) => (x ? `<a class="k-icon-btn" href="${weekHref(d, x)}" data-link aria-label="${label}">${icon}</a>`
        : `<span class="k-icon-btn" aria-hidden="true">${icon}</span>`);
    const sub = w.partial ? 'This week so far' : w.reviewed ? `Reviewed ${day(w.reviewed, { weekday: 'long', month: 'short', day: 'numeric' })}` : 'Rebuilt from tickets and usage logs';
    return `<nav class="k-pager cr-pager" aria-label="Weeks">${step(older, PREV, 'The week before')}
    <div class="k-pager-title"><h2>Week of ${esc(range(w))}</h2><small>${esc(sub)}</small></div>${step(newer, NEXT, 'The week after')}</nav>`;
}
function numbers(w, prev) {
    const t = w.totals, all = spent(t);
    const delta = (now, then, money) => {
        if (then == null || now === then)
            return '';
        const up = now > then, text = money ? usd(Math.abs(now - then)) : Math.abs(now - then);
        return `<span class="k-stat-delta${up && !money ? '' : ' down'}">${up ? '+' : '−'}${text}</span>`;
    };
    const stat = (value, label, extra = '') => `<div class="k-stat"><div class="k-stat-value">${value}${extra}</div><div class="k-stat-label">${label}</div></div>`;
    const split = w.costKnown && all ? `<div class="k-stack cr-split" role="img" aria-label="Claude ${usd(t.claudeUsd)}, ChatGPT ${usd(t.codexUsd)}">
      ${t.claudeUsd ? `<i style="--c:var(--k-claude);width:${(t.claudeUsd / all * 100).toFixed(2)}%"></i>` : ""}${t.codexUsd ? `<i style="--c:var(--k-codex);width:${(t.codexUsd / all * 100).toFixed(2)}%"></i>` : ""}</div>
    <ul class="k-stack-key cr-key"><li style="--c:var(--k-claude)"><span>Claude</span><b>${usd(t.claudeUsd)}</b></li><li style="--c:var(--k-codex)"><span>ChatGPT</span><b>${usd(t.codexUsd)}</b></li></ul>` : '';
    return `<section class="cr-numbers" aria-label="The week in numbers"><div class="k-stat-row">
      ${stat(t.shipped, 'Shipped', w.partial ? '' : delta(t.shipped, prev?.totals.shipped))}
      ${stat(w.costKnown ? usd(all) : '–', 'Spent', w.partial || !w.costKnown ? '' : delta(all, prev?.costKnown ? spent(prev.totals) : null, true))}
      ${stat(w.stuck.length, 'Changed hands or paused')}
      ${stat(t.onStaff, 'Agents')}</div>
    ${split}
    <p class="k-muted cr-other">${w.costKnown ? `${t.otherClaudeUsd + t.otherCodexUsd ? `Plus ${usd(t.otherClaudeUsd + t.otherCodexUsd)} for Jane and scheduled jobs. ` : ''}API-equivalent usage, not a bill.` : 'Usage is unavailable for this week.'}</p></section>`;
}
function trend(d, w) {
    const t = d.trend;
    if (t.length < 2)
        return '';
    const at = t.findIndex((x) => x.week === w.week);
    return `<section class="cr-trend" aria-label="Week by week"><div class="cr-trend-head"><h3 class="k-eyebrow">Week by week</h3><ul class="k-stack-key compact" aria-label="Chart providers"><li style="--c:var(--k-claude)">Claude</li><li style="--c:var(--k-codex)">ChatGPT</li></ul></div>
    ${barChart({ label: 'What the company spent each week', height: 132, axis: (n) => (n ? `$${Math.round(n)}` : '$0'), marks: at >= 0 ? [at] : [],
        bars: t.map((x) => {
            const known = d.weeks.find((week) => week.week === x.week)?.costKnown !== false;
            return { label: `Week of ${day(x.week)}${x.partial ? ' (so far)' : ''}`, value: known ? usd(spent(x)) : 'Usage unavailable', gap: !known,
                rows: [...(known ? [{ label: 'Claude', value: usd(x.claudeUsd), tone: 'claude' }, { label: 'ChatGPT', value: usd(x.codexUsd), tone: 'codex' }] : []), { label: 'Shipped', value: String(x.shipped) },
                    { label: 'Changed hands or paused', value: String(x.stuck) }, ...(x.memoryOver != null ? [{ label: 'Memory needs trimming', value: String(x.memoryOver) }] : [])],
                parts: known ? [{ y: x.codexUsd, tone: 'codex' }, { y: x.claudeUsd, tone: 'claude' }] : [] };
        }) })}</section>`;
}
function personHtml(p, w, pit, most) {
    const at = pit?.people.find((x) => x.id === p.id);
    const sub = [ROLE[p.role] || p.role, model(at?.model), p.status === 'retired' ? 'retired this week' : ''].filter(Boolean).map(esc).join(' · ');
    const cost = spent(p), tint = brain(p, at);
    const flags = [p.stuck && `${plural(p.stuck, 'ticket')} changed hands or paused`, at?.memory?.length && 'memory needs trimming', at?.queue?.overADay && `${at.queue.overADay} waiting over a day`].filter(Boolean);
    const share = most ? (p.shipped.length / most) * 100 : 0;
    return `<li data-key="${esc(p.id)}"><details class="cr-person" data-person="${esc(p.id)}"${fold(w, `person:${p.id}`)}><summary>${avatar(p)}
      <span class="cr-who"><span class="cr-name"><b>${esc(p.name)}</b><small>${sub}</small></span>
        <span class="k-bar share"${tint ? ` style="--c:var(--k-${tint})"` : ''}><i style="width:${share.toFixed(1)}%"></i></span>
        ${flags.length ? `<small class="cr-flag">${esc(flags.join(' · '))}</small>` : ''}</span>
      <span class="cr-nums"><b>${p.shipped.length}</b><small>${w.costKnown ? cost ? usd(cost) : 'no spend' : 'usage unavailable'}</small></span></summary>
    <div class="cr-detail">
      ${w.costKnown && cost ? `<p>API-equivalent usage: <span class="ch-claude">Claude</span> ${usd(p.claudeUsd)} · <span class="ch-codex">ChatGPT</span> ${usd(p.codexUsd)}</p>` : ''}
      ${at ? `<p>Queue now ${at.queue.open}${at.queue.open ? ` (oldest ${at.queue.oldestH} h)` : ''} · active ${at.daysOnStaff - at.idleDays} of ${at.daysOnStaff} days</p>` : ''}
      ${p.shipped.length ? `<div class="k-ledger cr-shipped">${p.shipped.map((s) => `<a href="/apps/company/work/${esc(s.id)}" data-link><span class="k-ledger-label">${esc(s.title)}</span>${s.usd != null ? `<span class="k-ledger-value">${usd(s.usd)}</span>` : ''}</a>`).join('')}</div>` : '<p class="k-faint">Nothing shipped this week.</p>'}
    </div></details></li>`;
}
function people(w, pit) {
    const most = Math.max(0, ...w.people.map((p) => p.shipped.length));
    const now = w.people.filter((p) => p.status === 'active'), gone = w.people.filter((p) => p.status !== 'active');
    return `<section class="k-group cr-people-sec" aria-labelledby="review-people"><div class="k-group-head"><h2 class="k-eyebrow" id="review-people" tabindex="-1">Who carried the week</h2></div>
    <ul class="cr-people">${now.map((p) => personHtml(p, w, pit, most)).join('')}</ul>
    ${gone.length ? `<details class="k-fold cr-gone"${fold(w, 'retired')}><summary>${plural(gone.length, 'more who retired this week', 'more who retired this week')}</summary><ul class="cr-people">${gone.map((p) => personHtml(p, w, pit, most)).join('')}</ul></details>` : ''}</section>`;
}
const LOOK_SHOWN = 6;
function look(w, pit) {
    const who = (id) => pit?.people.find((p) => p.id === id)?.name || w.people.find((p) => p.id === id)?.name || id;
    const over = (m) => { const p = Math.round((m.bytes - m.budget) / m.budget * 100); return p < 1 ? 'at its limit' : `${p}% over its limit`; };
    const unowned = pit?.unowned || [], files = pit?.memory || [], count = unowned.length + files.length;
    const links = unowned.map((u) => `<a href="/apps/company/work/${esc(u.id)}" data-link><span class="k-ledger-label">${esc(u.title)}<small>Nobody holds it · waiting ${u.waitH} h</small></span></a>`);
    const rows = files.map((m) => `<li><details class="k-fold"${fold(w, `memory:${m.path}`)}><summary>${m.kind === 'card' ? `Role card: ${esc(m.path.replace(/^roles\/|\.md$/g, '').replaceAll('-', ' '))}` : `${esc(who(m.owner))}'s memory`} · ${over(m)}</summary><p class="k-muted">${esc(m.path)}</p></details></li>`);
    const list = (items, tag) => items.length ? `<${tag} class="k-ledger cr-look">${items.join('')}</${tag}>` : '';
    const shown = links.slice(0, LOOK_SHOWN), shownFiles = rows.slice(0, Math.max(0, LOOK_SHOWN - shown.length));
    return `<section class="k-group cr-look-sec" aria-labelledby="review-attention"><div class="k-group-head"><h2 class="k-eyebrow" id="review-attention" tabindex="-1">Needs a look</h2>${count ? `<span class="k-faint">${count}</span>` : ''}</div>
    ${pit && !w.partial ? `<p class="k-muted cr-asof">At the ${w.reviewed ? esc(day(w.reviewed)) : 'weekly'} review</p>` : ''}
    ${count ? `${list(shown, 'div')}${list(shownFiles, 'ul')}${count > LOOK_SHOWN ? `<details class="k-fold"${fold(w, 'attention')}><summary>${plural(count - LOOK_SHOWN, 'more', 'more')}</summary>${list(links.slice(shown.length), 'div')}${list(rows.slice(shownFiles.length), 'ul')}</details>` : ''}` : `<p class="cr-calm k-muted">${pit ? 'Nothing without an owner and no memory over its limit.' : 'No queue or memory snapshot for this week.'}</p>`}</section>`;
}
function handovers(w) {
    if (!w.stuck.length)
        return '';
    return `<section class="k-group cr-events-sec"><details class="k-fold"${fold(w, 'handovers')}><summary>Changed hands or paused this week · ${w.stuck.length}</summary><div class="k-ledger">
${w.stuck.map((s) => `<a href="/apps/company/work/${esc(s.id)}" data-link><span class="k-ledger-label">${esc(s.title)}<small>${esc(day(s.day))}${s.from ? ` · ${esc(s.from)} to ${esc(s.to || '?')}` : ''} · ${esc(s.why)}</small></span></a>`).join('')}
</div></details></section>`;
}
function notes(w) {
    const ceo = w.people.find((p) => p.role === 'ceo') || { id: 'S59', name: 'Claude' };
    const body = w.notes.length ? w.notes.map((n) => {
        const li = (l) => `<li>${esc(l)}</li>`;
        return `<article class="cr-note"><header>${avatar(ceo)}<span><b>${esc(ceo.name)}</b><small>${esc(day(n.date, { weekday: 'long', month: 'short', day: 'numeric' }))}${n.label ? ` · ${esc(n.label)}` : ''}</small></span></header>
      <ul>${n.lines.slice(0, 4).map(li).join('')}</ul>${n.lines.length > 4 ? `<details class="k-fold cr-more"${fold(w, `note:${n.date}:${n.label || ''}`)}><summary>${plural(n.lines.length - 4, 'more line')}</summary><ul>${n.lines.slice(4).map(li).join('')}</ul></details>` : ''}</article>`;
    }).join('') : `<p class="cr-calm">${w.partial ? `The CEO writes this week's notes on Monday, ${esc(nextMonday(w).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}.` : 'No notes for this week.'}</p>`;
    return `<section class="k-group cr-notes-sec" aria-labelledby="review-notes"><div class="k-group-head"><h2 class="k-eyebrow" id="review-notes" tabindex="-1">The CEO's notes</h2></div>${body}</section>`;
}
function moves(w) {
    if (!w.hires.length && !w.retirements.length)
        return '';
    const group = (list, word) => (list.length ? `<details class="k-fold"${fold(w, word)}><summary>${plural(list.length, word)}</summary><ul class="k-ledger cr-moves">${list.map((e) => `<li><span class="k-ledger-label">${esc(e.name)}<small>${esc(ROLE[e.role] || e.role)}${e.reason ? ` · ${esc(e.reason)}` : ''}</small></span><span class="k-ledger-value">${esc(day(new Date(e.at).toLocaleDateString('en-CA')))}</span></li>`).join('')}</ul></details>` : '');
    return `<section class="k-group cr-moves-sec"><div class="k-group-head"><h2 class="k-eyebrow">Hires and retirements</h2></div>${group(w.hires, 'hire')}${group(w.retirements, 'retirement')}</section>`;
}
function weekHtml(d, w) {
    const pit = w.snapshot || w.now;
    const prev = d.weeks[d.weeks.indexOf(w) + 1];
    return `<div data-week="${esc(w.week)}" data-key="${esc(w.week)}">${pager(d, w)}
    <nav class="k-subnav k-bar-glass cr-jumps" aria-label="Review sections"><a href="#review-overview" data-review-jump="review-overview" aria-current="page">Overview</a><a href="#review-attention" data-review-jump="review-attention">Needs a look</a><a href="#review-people" data-review-jump="review-people">Agents</a><a href="#review-notes" data-review-jump="review-notes">Notes</a></nav>
    <div id="review-overview" tabindex="-1">
    <div class="cr-glance">${numbers(w, prev)}${trend(d, w)}</div>
    </div><div class="cr-cols">${look(w, pit)}${people(w, pit)}<aside class="cr-context">${handovers(w)}${notes(w)}${moves(w)}</aside></div></div>`;
}
export function mountReview(root, [week = ''] = []) {
    let gone = false, pane = null, frame = 0, resize = null, current = 'review-overview', preferred = current;
    const choose = (id) => {
        current = id;
        const nav = root.querySelector('.cr-jumps');
        if (!nav)
            return;
        for (const a of nav.querySelectorAll('[data-review-jump]')) {
            if (a.dataset.reviewJump !== id) {
                if (a.hasAttribute('aria-current'))
                    a.removeAttribute('aria-current');
                continue;
            }
            if (a.getAttribute('aria-current') !== 'page')
                a.setAttribute('aria-current', 'page');
            const r = a.getBoundingClientRect(), n = nav.getBoundingClientRect();
            if (r.left < n.left)
                nav.scrollLeft += r.left - n.left;
            else if (r.right > n.right)
                nav.scrollLeft += r.right - n.right;
        }
    };
    const track = () => {
        frame = 0;
        if (gone)
            return;
        const nav = root.querySelector('.cr-jumps');
        if (!nav)
            return;
        const height = `${nav.offsetHeight}px`;
        if (root.style.getPropertyValue('--cr-jump-h') !== height)
            root.style.setProperty('--cr-jump-h', height);
        const edge = nav.getBoundingClientRect().bottom + parseFloat(getComputedStyle(nav).getPropertyValue('--k-s5')) + 2;
        const sections = [...nav.querySelectorAll('[data-review-jump]')].map(a => ({ id: a.dataset.reviewJump, top: root.querySelector(`#${a.dataset.reviewJump}`).getBoundingClientRect().top }));
        if (pane.scrollTop > 0 && pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 2) {
            choose(sections.at(-1).id);
            return;
        }
        const passed = sections.filter(s => s.top <= edge);
        const top = passed.length ? Math.max(...passed.map(s => s.top)) : sections[0].top;
        const nearest = (passed.length ? passed : sections).filter(s => Math.abs(s.top - top) < 2);
        choose((nearest.find(s => s.id === preferred) || nearest.find(s => s.id === current) || nearest[0]).id);
    };
    const schedule = () => { if (pane && !frame)
        frame = requestAnimationFrame(track); };
    const navigation = () => {
        const nav = root.querySelector('.cr-jumps');
        if (!nav)
            return;
        if (!pane) {
            for (let node = root; node; node = node.parentElement)
                if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) {
                    pane = node;
                    break;
                }
            pane ||= document.scrollingElement;
            pane.addEventListener('scroll', schedule, { passive: true });
            resize = new ResizeObserver(schedule);
            resize.observe(body);
            window.addEventListener('resize', schedule);
        }
        schedule();
    };
    if (!document.getElementById('ch-css'))
        document.head.append(Object.assign(document.createElement('link'), { id: 'ch-css', rel: 'stylesheet', href: '/company-demo/vendor/ds/company-history.css' }));
    root.innerHTML = `<div class="cr"><h1 class="k-sr-only">Weekly review</h1>
    <div data-body><div data-loading role="status" aria-label="Reading weekly review"><nav class="k-pager cr-pager" aria-hidden="true"><span class="k-icon-btn"></span><div class="k-pager-title"><h2><i class="k-skel-t" style="--w:12em"></i></h2><small><i class="k-skel-t" style="--w:9em"></i></small></div><span class="k-icon-btn"></span></nav><div class="cr-glance" aria-hidden="true"><span class="k-skel-card" style="--h:200px"></span><span class="k-skel-card" style="--h:200px"></span></div><div class="cr-cols" aria-hidden="true"><div class="cr-main">${Array.from({ length: 5 }, () => '<span class="k-skel-card" style="--h:100px"></span>').join('')}</div><aside class="cr-side"><span class="k-skel-card" style="--h:260px"></span></aside></div></div></div></div>`;
    const body = root.querySelector('[data-body]');
    const draw = (d) => {
        if (gone)
            return;
        const w = d.weeks.find((x) => x.week === week) || d.weeks[0];
        if (!w) {
            stableHTML(body, '<p class="k-muted">No weeks yet.</p>');
            return;
        }
        stableHTML(body, weekHtml(d, w));
        navigation();
    };
    if (memory.data && Date.now() - memory.at < 60000)
        draw(memory.data);
    const load = () => api('GET', '/api/company/review').then((d) => { memory.data = d; memory.at = Date.now(); draw(d); }, (err) => { if (!gone && !memory.data)
        body._viewHTML = null, body.innerHTML = `<p class="k-notice bad" role="alert"><span>The review couldn’t load. ${esc(err.message)}</span></p>`; });
    load();
    const stop = liveRefresh(load, '/api/company/review');
    const onToggle = (e) => { const p = e.target, w = p.closest?.('[data-week]')?.dataset.week; if (w && p.dataset.fold) {
        const key = `${w}:${p.dataset.fold}`;
        p.open ? memory.open.add(key) : memory.open.delete(key);
        schedule();
    } };
    const onJump = (e) => { const a = e.target.closest?.('[data-review-jump]'), target = a && root.querySelector(`#${a.dataset.reviewJump}`); if (!target)
        return; e.preventDefault(); preferred = a.dataset.reviewJump; choose(preferred); target.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); if (e.detail === 0 && document.documentElement.dataset.kInput !== 'pointer')
        target.focus({ preventScroll: true }); };
    root.addEventListener('toggle', onToggle, true);
    root.addEventListener('click', onJump);
    return () => { stop(); gone = true; root.removeEventListener('toggle', onToggle, true); root.removeEventListener('click', onJump); pane?.removeEventListener('scroll', schedule); resize?.disconnect(); if (frame)
        cancelAnimationFrame(frame); if (pane)
        window.removeEventListener('resize', schedule); };
}
