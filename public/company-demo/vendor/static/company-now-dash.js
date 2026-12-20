import { boardNext, seatCardHtml, boardHref } from './company-board.js';
import { companyEventHtml } from './company-event-view.js';
import { eventStop } from './company-event-card.js';
import { healthDetailHtml } from './company-recovery-health.js';
import { improvementContents } from './company-improvement.js';
import { avatar } from './person-avatar.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clockAt = ms => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const day = ms => new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const when = ms => `${day(ms)}, ${clockAt(ms)}`;
const BACK = new Set(['rolled back', 'failed', 'phone check failed']);
const first = p => String(p?.name || '').split(' ')[0];
const chatHref = id => `/apps/company/${encodeURIComponent(id || '')}`;
const answer = href => `<a class="k-btn glass lit sm nw-answer" href="${esc(href || '/inbox')}" data-link>Answer</a>`;
const popKey = (key, open) => `data-pop="${esc(key)}" aria-haspopup="dialog" aria-expanded="${open === key}"`;
const waitSay = w => (w.wake === 'hold' ? `Paused: ${w.on} · ${w.resume}` : w.wake === 'kaush' ? w.on : w.wake === 'reset' ? `Back when ${w.on} resets` : `Waiting on ${w.on}`);
const face = (p, size = 'sm') => avatar(p, { size });
const waitRow = ([w, i], open) => `<li id="${esc(boardHref(w.person.id).split('#')[1])}"><button type="button" class="nw-row"${w.wake === 'hold' ? ' data-work-hold' : ''} ${popKey(`wait:${i}`, open)}>${face(w.person)}<span><b>${esc(first(w.person))}</b><small>${esc(waitSay(w))}</small></span></button>${w.wake === 'kaush' ? answer(w.href) : ''}</li>`;
function waitingCard(st, open) {
    const all = (st.waiting || []).map((w, i) => [w, i]), asks = all.filter(([w]) => w.wake === 'kaush'), rest = all.filter(([w]) => w.wake !== 'kaush');
    if (!all.length)
        return '<section class="nw-card nw-waiting k-glass" aria-label="Waiting"><header class="nw-head nw-flat"><h2>Waiting</h2></header><p class="nw-quiet">Nobody is waiting.</p></section>';
    const rows = list => `<ul class="nw-rows">${list.map(row => waitRow(row, open)).join('')}</ul>`;
    const fold = rest.length ? `<button type="button" class="nw-wakefold" ${popKey('waking', open)}><span class="nw-faces">${rest.slice(0, 4).map(([w]) => face(w.person)).join('')}</span><span><b>Will wake by themselves</b><small>${rest.length} waiting on something</small></span></button>` : '';
    return `<section class="nw-card nw-waiting k-glass${asks.length ? ' lit' : ''}${asks.length ? '' : ' nw-onlywake'}" aria-label="Waiting">${asks.length ? `<header class="nw-head"><h2>Needs you</h2><small>${asks.length}</small></header>${rows(asks)}` : ''}${rest.length ? `<div class="nw-wakelist"><header class="nw-head${asks.length ? ' nw-subhead' : ''}"><h3>Will wake by themselves</h3><small>${rest.length}</small></header>${rows(rest)}</div>${fold}` : ''}</section>`;
}
const nextRow = (n, i, now) => { const { href, title, say } = boardNext(n, now); return `<li><a class="nw-row" href="${esc(href)}" data-link><span class="nw-n">${i + 1}</span><span><b>${esc(title)}</b><small>${esc(say)}</small></span></a></li>`; };
const nextCard = (st, now, canOrder) => `<section class="nw-card k-glass" aria-label="Up next"><header class="nw-head${st.next?.length ? '' : ' nw-tight'}"><h2>Up next</h2><small>${st.next?.length || ''}</small><span class="k-spacer"></span><button type="button" class="k-btn glass tap" data-now-order aria-haspopup="dialog"${canOrder ? '' : ' disabled'}>Order</button></header>${st.next?.length ? `<ol class="nw-rows">${st.next.map((n, i) => nextRow(n, i, now)).join('')}</ol>` : '<p class="nw-quiet">Nothing is waiting for a seat.</p>'}</section>`;
const seats = (st, { now, mark, speed }) => {
    const list = st.seats || [], crew = list.filter(s => !s.lead), lead = list.filter(s => s.lead);
    const cards = [...lead, ...crew].map(s => seatCardHtml(s, { face: avatar, mark, now, ticketHref: id => `/apps/company/work/${encodeURIComponent(id || '')}` })).join('');
    const free = Array.from({ length: Math.max(0, (speed?.crew ?? st.crew ?? 0) - list.length) }, () => seatCardHtml(null)).join('');
    return `<section class="nw-seats" aria-label="Seats"><header class="nw-head"><h2>Seats</h2><a class="nw-see" href="/apps/company/picture" data-link aria-label="See everything running and waiting">${list.length} working</a><span class="k-spacer"></span><span class="nw-dial"><span>${speed?.crew ?? st.crew} at once</span>${speed ? '<span class="k-seats sm" aria-label="Crew size" data-now-seats data-k-own></span>' : ''}</span></header><div class="nw-seatgrid">${cards}${free}</div></section>`;
};
const gaugeTone = b => (b.state === 'bad' ? 'stall' : b.used >= 75 ? 'slow' : 'idle');
const budget = b => {
    if (!Number.isFinite(b.used))
        return `<li><span>${esc(b.name)}</span><b>–</b><small>Can’t read usage right now.</small></li>`;
    const cap = Number.isFinite(b.cap) ? b.cap : 100, used = Math.max(0, b.used);
    return `<li><span>${esc(b.name)}</span><b>${Math.round(used)}%</b><span class="k-gauge" data-tone="${gaugeTone({ ...b, used })}" style="--v:${Math.min(100, used / cap * 100).toFixed(3)}"><i></i></span><small>${b.resets ? `Resets ${esc(new Date(b.resets).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}` : ''}</small></li>`;
};
const checkedWords = health => (health?.stale ? 'Check overdue' : health?.checkedAt ? `Checked ${clockAt(health.checkedAt)}` : 'Waiting for first check');
const healthCard = (health, open) => `<button type="button" class="nw-card nw-tilebtn k-glass" ${popKey('health', open)}><span class="nw-head"><span class="nw-title">Health</span><small>${esc(checkedWords(health))}</small></span><span class="nw-dots">${(health?.items || []).map(p => `<i data-tone="${['ok', 'bad'].includes(p.tone) ? p.tone : ''}"></i>`).join('')}</span></button>`;
const budgetCard = st => `<section class="nw-card k-glass" aria-label="Weekly usage"><header class="nw-head"><h2>Weekly usage</h2></header>${st.budgets?.length ? `<ul class="nw-budgets">${st.budgets.map(budget).join('')}</ul>` : '<p class="nw-quiet">No reading yet.</p>'}</section>`;
const betterCard = (improvement, open) => { const share = improvement?.summary?.companyShare; return `<button type="button" class="nw-card nw-tilebtn k-glass" ${popKey('better', open)}><span class="nw-head nw-flat"><span class="nw-title">Getting better</span><small>${esc(share == null ? 'Collecting evidence' : `${share}% found by the company`)}</small></span></button>`; };
const tile = (key, title, value, say, open) => `<button type="button" class="nw-tile nw-tilebtn k-glass" ${popKey(key, open)}><span class="nw-tile-t">${esc(title)}</span>${value}<small>${esc(say)}</small></button>`;
const idleOf = st => { const held = new Set((['winding', 'ready'].includes(st.event?.status) ? st.event.held : [])?.map(p => p.id) || []); return (st.idle || []).filter(p => !held.has(p.id)); };
const lineMode = speed => speed?.releaseMode || (speed?.releaseBatching ? 'batch' : speed?.releaseBatching === false ? 'open' : '');
const lineWords = speed => ({ batch: 'Releases wait and go together', open: 'Each release goes when it’s ready' })[lineMode(speed)] || '';
const system = (st, { speed, disabled, open }) => {
    const idle = idleOf(st);
    return `<div class="nw-system">
  ${tile('parked', 'Parked', `<b>${st.parked?.length || 0}</b>`, 'set aside', open)}
  <section class="nw-tile k-glass" aria-label="Release line"><span class="nw-tile-t">Release line</span><span class="k-seg well" role="group" aria-label="Release gates">${[['open', 'Open'], ['batch', 'Batch']].map(([value, label]) => `<button type="button" data-now-gates="${value}" aria-pressed="${lineMode(speed) === value}"${disabled}>${label}</button>`).join('')}</span><small>${esc(lineWords(speed))}</small></section>
  ${tile('idle', 'Nothing pending', `<span class="nw-faces">${idle.slice(0, 5).map(p => face(p)).join('')}</span>`, `${idle.length} ${idle.length === 1 ? 'person' : 'people'}`, open)}
</div>`;
};
const quietCard = (title, widths) => `<section class="nw-card k-glass" aria-hidden="true"><header class="nw-head"><h2>${title}</h2></header>${widths.map(w => `<p class="nw-quiet"><i class="k-skel-t" style="--w:${w}"></i></p>`).join('')}</section>`;
export const nowSkeleton = () => `<div class="nw" data-loading role="status" aria-label="Reading Now"><div class="nw-ship"><div class="k-release" aria-hidden="true"><span class="k-release-head"><i class="k-skel-t" style="--w:9em"></i></span></div></div><div class="nw-cols"><div class="nw-main"><section class="nw-pulse k-glass" aria-hidden="true"><header class="nw-head"><h2>Heartbeat</h2></header><div class="nw-track-rest"></div></section></div><div class="nw-side">${quietCard('Waiting', ['60%'])}${quietCard('Up next', ['70%', '52%'])}${quietCard('Weekly usage', ['64%'])}</div></div></div>`;
export function nowDashHtml(st, { now = Date.now(), speed = null, release = '', health = null, improvement = null, saving = false, mark = () => '', eventActions = '', open = '', quietAction = '' } = {}) {
    if (!st)
        return nowSkeleton();
    const disabled = !speed?.canSave || saving ? ' disabled' : '';
    return `<div class="nw" data-now>
  ${release ? `<div class="nw-ship">${release}</div>` : ''}
  <div class="nw-cols"><div class="nw-main"><section class="nw-pulse k-glass" aria-label="Heartbeat"><header class="nw-head" data-pulse-head data-k-own></header><div class="nw-track" data-pulse-track data-k-own tabindex="0" aria-label="Heartbeat history. Drag or scroll sideways.">${st.heartbeat ? '' : '<p class="nw-quiet">Heartbeat records are not available yet.</p>'}</div>${quietAction}</section>${seats(st, { now, mark, speed })}</div>
  <div class="nw-side">${waitingCard(st, open)}${nextCard(st, now, speed?.canSave === true && !saving)}${healthCard(health, open)}${budgetCard(st)}${betterCard(improvement, open)}</div></div>
  ${companyEventHtml(st.event, { now, face: avatar, personHref: chatHref, actions: eventActions })}
  ${system(st, { speed, disabled, open })}
</div>`;
}
export function nowPop(key, { state: st, health, improvement, lineChart, hb }) {
    const [kind, n] = key.split(':');
    if (kind === 'wait') {
        const w = st?.waiting?.[+n];
        if (!w)
            return null;
        const yours = w.wake === 'kaush', later = w.at > st.at;
        return { title: w.person.name, right: yours ? 'Needs you' : w.wake === 'hold' ? 'Work paused' : w.wake === 'reset' ? 'On a limit' : 'Waiting for a reply', body: `<p class="k-popout-say">${esc(waitSay(w))}</p><ul class="k-popout-rows"><li><span>${later ? 'Wakes' : 'Since'}</span><small>${esc(when(w.at))}</small></li></ul><div class="nw-popkeys"><a class="k-btn ghost sm" href="${esc(chatHref(w.person.id))}" data-link>Open chat</a>${yours ? answer(w.href) : ''}</div>` };
    }
    if (kind === 'ship') {
        const s = hb?.ships?.[+n];
        if (!s)
            return null;
        return { title: BACK.has(s.outcome) ? 'Came back' : 'Shipped', right: when(s.at), body: `<p class="k-popout-say">${esc(s.title || 'A release')}</p><div class="nw-popkeys"><a class="k-btn ghost sm" href="/apps/company/releases" data-link>Open in Releases</a></div>` };
    }
    if (kind === 'waking') {
        const rest = (st?.waiting || []).map((w, i) => [w, i]).filter(([w]) => w.wake !== 'kaush');
        return { title: 'Will wake by themselves', right: `${rest.length}`, body: `<ul class="nw-rows">${rest.map(([w]) => `<li><a class="nw-row" href="${esc(chatHref(w.person.id))}" data-link>${face(w.person)}<span><b>${esc(first(w.person))}</b><small>${esc(waitSay(w))}</small></span></a></li>`).join('')}</ul>` };
    }
    if (kind === 'evstop')
        return eventStop(st?.event, +n);
    if (kind === 'health')
        return { title: 'Health', right: checkedWords(health), body: healthDetailHtml(health) };
    if (kind === 'better')
        return { title: 'Getting better', right: 'Last 7 days', wide: true, body: improvementContents(improvement, { lineChart, bare: true }) };
    if (kind === 'parked')
        return { title: 'Parked', right: `${st?.parked?.length || 0} set aside`, wide: true, body: st?.parked?.length ? `<ul class="k-popout-rows nw-parked">${st.parked.map(p => `<li><a href="/apps/company/work/${encodeURIComponent(p.ticket.id)}" data-link><b>${esc(p.ticket.title)}</b><small>${esc(p.reason)}${p.quote ? `: “${esc(p.quote)}”` : ''}</small><small>${esc(p.returns)}</small></a></li>`).join('')}</ul>` : '<p class="k-popout-say">Nothing is parked.</p>' };
    if (kind === 'idle') {
        const idle = idleOf(st || {});
        return { title: 'Nothing pending', right: `${idle.length} ${idle.length === 1 ? 'person' : 'people'}`, body: `<ul class="k-popout-rows">${idle.map(p => `<li><a class="nw-idle" href="${esc(chatHref(p.id))}" data-link>${face(p, 'xs')}<span>${esc(p.name)}</span></a><small>${esc(p.area || '')}</small></li>`).join('')}</ul>` };
    }
    return null;
}
