import { avatar } from './person-avatar.js';
import { companyEventHtml } from './company-event-view.js';
import { esc, first, why, seatCard, freeCard, BOARD, anchor, span, stateLineHtml, personState } from './company-board-parts.js';
export * from './company-board-parts.js';
const sec = (id, title, sub, body) => `<section class="ca-board-sec" aria-labelledby="board-h-${id}"><div class="k-sec"><h2 id="board-h-${id}">${title}</h2>${sub ? `<small>${sub}</small>` : ''}</div>${body}</section>`;
const quiet = (text) => `<p class="ca-board-none">${esc(text)}</p>`;
const fold = (id, label, body) => `<details class="k-fold" data-board-details="${id}"><summary>${esc(label)}</summary>${body}</details>`;
export const boardNext = (n, now) => ({ href: n.why === 'event' ? `${BOARD}#company-event-title` : `/apps/company/work/${encodeURIComponent(n.ticket?.id || '')}`, title: n.ticket?.title || '', say: `${n.to ? first(n.to) : 'First free seat'} · ${why(n, now)[0]}` });
function nextRow(n, i, o, now) {
    const [label, tone] = why(n, now);
    const to = n.to ? `<span class="ca-board-to">${o.face(n.to, { size: 'sm' })}<span>${esc(first(n.to))}</span></span>` : '<span class="ca-board-to"><span>First free seat</span></span>';
    return `<li class="k-row ca-board-row next"><span class="ca-board-n" aria-hidden="true">${i + 1}</span><a class="ca-board-main" href="${esc(n.why === 'event' ? `${BOARD}#company-event-title` : o.ticketHref(n.ticket?.id))}" data-link><b>${esc(n.ticket?.title)}</b>${n.ticket?.area ? `<small>${esc(n.ticket.area)}</small>` : ''}</a>${to}<span class="k-signal ${tone}">${esc(label)}</span></li>`;
}
function waitRow(w, o, now) {
    const p = w.person, you = w.wake === 'kaush';
    const tail = you ? `<a class="k-btn glass lit sm" style="--lit:var(--k-state-connecting)" href="${esc(w.href || '/inbox')}" data-link>Answer</a>` : '';
    return `<li class="k-row ca-board-row wait${you ? ' you' : ''}" id="${anchor(p.id)}"><a class="ca-board-face" href="${esc(o.personHref(p.id))}" data-link aria-label="Open ${esc(first(p))}’s chat">${o.face(p)}</a><span class="ca-board-main"><b>${esc(p.name)}</b>${stateLineHtml(personState({ waiting: [w] }, p.id), { link: false })}</span>${tail}</li>`;
}
function parkedRow(row, o, now) {
    const age = now - row.since, ageWords = age >= 86400000 ? `${Math.floor(age / 86400000)} d` : span(age);
    return `<li class="k-row ca-board-row parked"><a class="ca-board-main" href="${esc(o.ticketHref(row.ticket.id))}" data-link aria-label="Open ${esc(row.ticket.title)}"><b>${esc(row.ticket.title)}</b><small>${esc(row.reason)}${row.quote ? `: “${esc(row.quote)}”` : ''}</small><small>${esc(row.returns)}</small></a><span class="k-signal plain">${ageWords}</span></li>`;
}
function meter(b) {
    if (!Number.isFinite(b.used))
        return `<div class="k-meter"><div class="k-meter-head"><span>${esc(b.name)}</span><b>–</b></div><p class="k-muted">Can’t read usage right now.</p></div>`;
    const cap = Number.isFinite(b.cap) ? b.cap : 100, used = Math.max(0, b.used);
    const fill = Math.min(100, (used / cap) * 100), reset = b.resets ? ` · resets ${new Date(b.resets).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : '';
    const said = Number.isFinite(b.cap) ? `${Math.round(used)} of ${cap}%${reset}` : `${Math.round(used)}%${reset}`;
    const heat = b.state === 'bad' ? 1 : Math.max(0, Math.min(1, (fill - 60) / 40));
    return `<div class="k-meter heat" style="--heat:${heat.toFixed(2)}"><div class="k-meter-head"><span>${esc(b.name)}</span><b>${esc(said)}</b></div><div class="k-bar"><i style="width:${fill.toFixed(1)}%"></i></div></div>`;
}
function head(st, now, { compact = false } = {}) {
    const crew = (st.seats || []).filter((s) => !s.lead), working = crew.length, stalls = (st.seats || []).filter((s) => s.stall).length;
    const asks = (st.waiting || []).filter((w) => w.wake === 'kaush');
    const say = working === 0 ? 'Nobody is working' : working >= st.crew ? `All ${st.crew} seats working` : `${working} of ${st.crew} seats working`;
    const bits = [
        stalls ? `<span class="k-signal bad">${stalls} stalled</span>` : '',
        `<span class="k-signal plain">${st.next?.length ? `${st.next.length} up next` : 'Nothing waiting for a seat'}</span>`,
        asks.length ? `<a class="k-stateline" data-tone="you" href="${esc(asks[0].href || '/inbox')}" data-link><span><b>${asks.length} need${asks.length > 1 ? '' : 's'} you</b></span></a>` : st.event?.action && st.event.status === 'failed' ? '<a class="k-stateline" data-tone="bad" href="#company-event-title"><span><b>Company event needs attention</b></span></a>' : '<span class="k-stateline" data-tone="done"><span>Nothing needs you</span></span>'
    ].filter(Boolean).join('');
    return `<header class="ca-board-head">${compact ? '' : `<h1 class="k-sr-only">Now</h1><p class="ca-board-say"><span class="k-stateline" data-tone="${stalls ? 'bad' : working ? 'work' : 'done'}" aria-hidden="true"></span>${esc(say)}</p>`}<div class="ca-board-bits">${bits}</div></header>`;
}
export function boardSkeleton(crew = 4) {
    const card = '<div class="k-seatcard k-glass-clear free"><span class="k-avatar" aria-hidden="true"></span><span class="k-seatcard-who"><b><i class="k-skel-t" style="--w:5em"></i></b></span><p class="k-seatcard-what"><i class="k-skel-t" style="--w:90%"></i></p><span class="k-seatcard-when"></span></div>';
    return `<div class="ca-board" data-board data-loading><header class="ca-board-head"><h1 class="k-sr-only">Now</h1><p class="ca-board-say"><i class="k-skel-t" style="--w:9em"></i></p><div class="ca-board-bits"><i class="k-skel-t" style="--w:14em"></i></div></header><div class="ca-board-seats">${card.repeat(crew)}</div></div>`;
}
export function boardHtml(st, { now = st?.at || Date.now(), face = avatar, mark = () => '', release = '', compact = false, heartbeat = '', controls = {}, eventActions = '', ticketHref = (id) => `/apps/company/work/${encodeURIComponent(id || '')}`, personHref = (id) => `/apps/company/${encodeURIComponent(id || '')}` } = {}) {
    if (!st)
        return boardSkeleton();
    const o = { face, mark, ticketHref, personHref };
    const seats = st.seats || [], crew = seats.filter((s) => !s.lead);
    const cards = [...seats.filter((s) => s.lead), ...crew].map((s) => seatCard(s, o, now)).join('') + freeCard().repeat(Math.max(0, (st.crew || 0) - crew.length));
    const waiting = [...(st.waiting || [])].sort((a, b) => (b.wake === 'kaush') - (a.wake === 'kaush'));
    const asks = waiting.filter(w => w.wake === 'kaush'), automatic = waiting.filter(w => w.wake !== 'kaush');
    const waitList = rows => `<ul class="k-list k-card k-glass ca-board-list">${rows.map(w => waitRow(w, o, now)).join('')}</ul>`;
    const held = new Set((['winding', 'ready'].includes(st.event?.status) && (!Number.isFinite(st.event.expires) || st.event.expires > now) ? st.event.held : [])?.map(p => p.id) || []);
    const idle = (st.idle || []).filter(p => !held.has(p.id));
    return `<div class="ca-board" data-board>${head(st, now, { compact })}${heartbeat}
${companyEventHtml(st.event, { now, face, personHref, actions: eventActions })}
${sec('seats', 'Seats', controls.seats || `${crew.length} of ${st.crew}${seats.some((s) => s.lead) ? ' and the lead seat' : ''}`, `<div class="ca-board-seats">${cards}</div>`)}
${sec('next', 'Up next', controls.next || (st.next?.length ? 'in the order seats take them' : ''), st.next?.length ? `<ol class="k-list k-card k-glass ca-board-list">${st.next.map((n, i) => nextRow(n, i, o, now)).join('')}</ol>` : quiet('Nothing is waiting for a seat.'))}
${sec('waiting', 'Waiting', asks.length ? `${asks.length} need${asks.length === 1 ? 's' : ''} you` : '', waiting.length ? (asks.length ? waitList(asks) : '') + (automatic.length ? fold('waiting', `${automatic.length} waking by themselves`, waitList(automatic)) : '') : quiet('Nobody is waiting.'))}
${sec('parked', 'Parked', '', st.parked?.length ? fold('parked', `${st.parked.length} set aside · return conditions and age`, `<ul class="k-list k-card k-glass ca-board-list">${st.parked.map(row => parkedRow(row, o, now)).join('')}</ul>`) : quiet('Nothing is parked.'))}
<div class="ca-board-lanes">${sec('release', 'Release line', controls.release || '', `<div class="ca-board-release" data-board-release>${release}</div>`)}${sec('budgets', 'Weekly usage', '', `<div class="k-card k-glass ca-board-budgets">${(st.budgets || []).map(meter).join('') || quiet('No reading yet.')}</div>`)}</div>
${idle.length ? sec('idle', 'Done, nothing pending', '', `<ul class="ca-board-faces">${idle.map((p) => `<li id="${anchor(p.id)}"><a href="${esc(o.personHref(p.id))}" data-link>${o.face(p, { size: 'sm' })}<span>${esc(first(p))}</span></a></li>`).join('')}</ul>`) : ''}
</div>`;
}
