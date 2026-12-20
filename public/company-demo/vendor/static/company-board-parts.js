import { avatar } from './person-avatar.js';
import { areaWords } from './area-words.js';
export const BOARD = '/apps/company/now';
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const first = (p) => String(p?.name || '').split(' ')[0] || 'Someone';
const anchor = (id) => `board-${String(id || '').replace(/[^\w-]/g, '')}`;
export const boardHref = (id) => `${BOARD}#${anchor(id)}`;
export const span = (ms) => {
    const s = Math.max(0, Math.round(ms / 1000));
    if (s < 60)
        return `${s} s`;
    if (s < 3600)
        return `${Math.round(s / 60)} min`;
    return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')} min`;
};
const day = (ms, now) => {
    const d = new Date(ms), sameDay = new Date(now).toDateString() === d.toDateString();
    const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    return sameDay ? time : `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${time}`;
};
const WHY = { event: ['Event ready', 'plain'], kaush: ['You asked', 'plain you'], urgent: ['Urgent', 'bad'], failed: ['Release failed', 'bad'], reply: ['Reply came', 'work'], priority: ['Your priority', 'plain'], continue: ['Carrying on', 'plain'] };
const why = (n, now) => WHY[n.why] || [`Waited ${span(now - (n.readySince || now))}`, 'plain'];
const waitOn = w => w.wake === 'release' || /^release result\b/i.test(w.on || '') ? 'the release result' : w.on;
const wakes = (w, now) => ({
    reply: 'Wakes when it arrives',
    reset: w.at ? `Wakes ${day(w.at, now)}` : 'Wakes at the reset',
    device: `Wakes when ${w.on || 'it'} connects`,
    game: 'Wakes when your game closes',
    release: 'Wakes if the release fails',
    capacity: 'Wakes when capacity is free', time: w.at ? `Wakes ${day(w.at, now)}` : 'Wakes at its saved time',
    hold: w.resume || 'Resumes automatically when this hold clears'
})[w.wake] || 'Wakes by itself';
export function personState(state, id, { now = state?.at || Date.now() } = {}) {
    if (!state || !id)
        return null;
    const href = boardHref(id), is = (p) => p?.id === id;
    const seat = (state.seats || []).find((s) => is(s.person));
    if (seat?.stall)
        return { tone: 'bad', text: `Stalled: ${seat.stall.cause}`, href };
    if (seat)
        return { tone: 'work', text: `Working on ${seat.ticket?.title || 'a ticket'}`, at: seat.since, href };
    const event = state.event;
    if (['winding', 'ready'].includes(event?.status) && event.held?.some(is) && (!Number.isFinite(event.expires) || event.expires > now))
        return { tone: 'wait', text: `Waiting for ${event.title} · Resumes when it ends`, href: `${BOARD}#company-event-title` };
    const wait = (state.waiting || []).find((w) => is(w.person));
    if (wait?.wake === 'kaush')
        return { tone: 'you', text: `Waiting on you: ${wait.on}`, href: wait.href || href };
    if (wait?.wake === 'hold')
        return { tone: 'wait', text: `Paused: ${wait.on} · ${wakes(wait, now)}`, href: wait.href || href };
    if (wait)
        return { tone: 'wait', text: `Waiting on ${waitOn(wait)} · ${wakes(wait, now)}`, href, ...(wait.wake === 'reset' && wait.at ? { resetAt: wait.at } : {}) };
    const i = (state.next || []).findIndex((n) => is(n.to));
    if (i >= 0) {
        const ahead = [...new Set(state.next.slice(0, i).flatMap(n => n.to?.name ? [first(n.to)] : []))];
        const behind = ahead.length ? ` · behind ${ahead.join(', ')}` : '';
        return { tone: 'next', text: (i === 0 ? `Next for a seat: ${state.next[i].ticket?.title}` : `In line for a seat (${i + 1}): ${state.next[i].ticket?.title}`) + behind, href };
    }
    if ((state.idle || []).some(is))
        return { tone: 'done', text: 'Done, nothing pending', href };
    return null;
}
const ORB_TONE = { work: 'working', you: 'needs', bad: 'blocked', wait: 'blocked', next: 'queued', done: 'idle' };
export function stateLineHtml(s, { link = true, now = Date.now(), orb = false } = {}) {
    if (!s)
        return '';
    const tag = link ? 'a' : 'span', at = s.at ? ` <time data-board-since="${s.at}">${span(now - s.at)}</time>` : '';
    const ball = orb ? `<span class="k-state-orb" data-orb-state="${ORB_TONE[s.tone] || 'idle'}" aria-hidden="true"></span>` : '';
    return `<${tag} class="k-stateline${orb ? ' has-orb' : ''}" data-tone="${s.tone}"${link ? ` href="${esc(s.href)}" data-link` : ''} aria-label="${esc(s.text)}" data-tip="${esc(s.text)}">${ball}<span>${esc(s.text)}</span>${at}</${tag}>`;
}
const G = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const FG = {
    ticket: G('<path d="M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4z"/>'), mail: G('<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>'),
    line: G('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'), you: G('<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>'),
    stall: G('<path d="M12 4 2.5 20h19z"/><path d="M12 10v4M12 17h.01"/>'), wait: G('<path d="M9 6v12M15 6v12"/>'),
};
export { areaWords };
const WAKE = { reset: 'Limit', game: 'Game', device: 'Device', release: 'Release', event: 'Event' };
export function personFocus(state, id) {
    if (!state || !id)
        return null;
    const is = (p) => p?.id === id;
    const seat = (state.seats || []).find((s) => is(s.person));
    if (seat?.stall)
        return { kind: 'stall', cause: seat.stall.cause, ticket: seat.ticket };
    if (seat)
        return { kind: 'work', ticket: seat.ticket };
    const stateLine = personState(state, id);
    if (stateLine?.href === `${BOARD}#company-event-title`)
        return { kind: 'wait', wake: 'event', on: state.event.title, description: stateLine.text };
    const wait = (state.waiting || []).find((w) => is(w.person));
    if (wait)
        return { kind: 'wait', wake: wait.wake, on: waitOn(wait), description: personState(state, id)?.text,
            ...(wait.wake === 'hold' ? { resume: wait.resume, href: wait.href } : {}) };
    const i = (state.next || []).findIndex((n) => is(n.to));
    return i >= 0 ? { kind: 'next', n: i + 1, ticket: state.next[i].ticket,
        ...(state.next[i].why === 'event' ? { href: `${BOARD}#company-event-title` } : {}), description: personState(state, id)?.text } : null;
}
export function focusLineHtml(s) {
    if (!s?.kind)
        return '';
    if (s.wake === 'kaush' && /^(kaush|you)?$/i.test(s.on || ''))
        return '';
    const chip = (tone, glyph, words) => `<span class="k-focus-chip" data-tone="${tone}">${glyph}<span>${esc(words)}</span></span>`;
    const t = s.ticket, mail = !t?.id;
    const lead = s.kind === 'work' ? (mail ? chip('work', FG.mail, 'Mail') : chip('work', FG.ticket, t.area ? areaWords(t.area) : 'Ticket'))
        : s.kind === 'stall' ? chip('bad', FG.stall, 'Stalled')
            : s.kind === 'next' ? chip('next', FG.line, s.n === 1 ? 'Next' : `In line · ${s.n}`)
                : s.wake === 'kaush' ? chip('you', FG.you, 'Your call') : chip('wait', FG.wait, s.wake === 'hold' ? 'Paused' : WAKE[s.wake] || 'Waiting');
    let title = s.kind === 'work' ? (mail ? 'Mail and replies' : t.title) : s.kind === 'next' ? t?.title : '';
    const words = s.wake === 'hold' ? `${s.on} · ${s.resume || 'Resumes automatically when this hold clears'}` : '';
    if (!title)
        title = s.kind === 'stall' ? s.cause : s.kind === 'wait' && !/^(kaush|you)$/i.test(s.on || '') ? s.on : '';
    const tip = s.description || words || title;
    return `<span class="k-focus${s.wake === 'hold' ? ' wrap' : ''}"${s.wake === 'hold' ? ' data-work-hold' : ''}${tip ? ` aria-label="${esc(tip)}" data-tip="${esc(tip)}"` : ''}>${lead}${words ? `<span class="k-focus-text">${esc(words)}</span>` : ''}</span>`;
}
const wakeAt = (iso, now = new Date()) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime()))
        return '';
    const t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), day = 864e5;
    const same = (a, b) => a.toDateString() === b.toDateString();
    return same(d, now) ? t : same(d, new Date(now.getTime() + day)) ? `tomorrow ${t}` : `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${t}`;
};
export const WAKE_MAX = 24;
const firstName = n => { const s = String(n || '').trim().split(/\s+/)[0]; return /^[\p{L}][\p{L}'-]{0,11}$/u.test(s) ? s : ''; };
export function wakeWords(w, overdue = false, now = new Date()) {
    if (!w?.on)
        return '';
    const at = w.at ? wakeAt(w.at, now) : '', today = /^\d/.test(at);
    if (overdue)
        return today ? `Overdue since ${at}` : 'Overdue';
    switch (w.on) {
        case 'time': return !at ? 'Back on a timer' : today ? `Back at ${at}` : `Back ${at}`;
        case 'person': {
            const name = firstName(w.who?.name);
            return name ? `Waiting on ${name}` : 'Waiting on a colleague';
        }
        case 'pc-free': return 'When the PC is free';
        case 'test-slot': return 'When the test slot opens';
        case 'reset': return 'After a limit resets';
        case 'release': return 'After a release';
        case 'helpers': return 'After helpers finish';
        case 'game': return 'When your game closes';
        case 'away': return 'When you’re away';
        default: return 'Waiting';
    }
}
export function wakeLineHtml(w, overdue = false, now = new Date()) {
    const words = w?.on === 'you' ? '' : wakeWords(w, overdue, now);
    if (!words)
        return '';
    const what = String(w.what || '').trim(), at = w.at ? wakeAt(w.at, now) : '';
    const tip = [words, what, at && !words.includes(at) ? at : ''].filter(Boolean).join(' · ');
    return `<span class="k-focus" aria-label="${esc(tip)}" data-tip="${esc(tip)}"><span class="k-focus-chip" data-tone="${overdue ? 'bad' : 'wait'}">${overdue ? FG.stall : FG.line}<span>${esc(words)}</span></span></span>`;
}
const WAIT_WORDS = { reset: 'Waiting on a limit', game: 'Waiting on your game', device: 'Waiting on a device', release: 'Waiting on a release' };
const NOW_ORB = { work: 'working', bad: 'blocked', next: 'queued', you: 'needs', wait: 'blocked' };
export function nowCardHtml(state, id, { now = Date.now(), ticketHref = (t) => `/apps/company/work/${encodeURIComponent(t)}` } = {}) {
    const st = personState(state, id), f = personFocus(state, id);
    if (!st || !f)
        return '';
    const t = f.ticket, mail = f.kind === 'work' && !t?.id;
    const tone = f.kind === 'work' ? 'work' : f.kind === 'stall' ? 'bad' : f.kind === 'next' ? 'next' : f.wake === 'kaush' ? 'you' : 'wait';
    const eyebrow = { work: 'Working on', bad: 'Stalled', next: f.n === 1 ? 'Next for a seat' : `In line · ${f.n}`, you: 'Waiting on you', wait: f.wake === 'hold' ? 'Work paused' : WAIT_WORDS[f.wake] || 'Waiting on' }[tone];
    const title = f.kind === 'wait' ? (/^(kaush|you)$/i.test(f.on || '') ? 'Your answer, in Inbox' : String(f.on || '').replace(/^\w/, (c) => c.toUpperCase())) : mail ? 'Mail and replies' : t?.title || 'A ticket';
    const since = st.at ? ` · <time data-board-since="${st.at}">${span(now - st.at)}</time>` : '';
    const area = t?.area ? `<span class="k-focus-chip" data-tone="${tone === 'work' ? 'work' : 'wait'}">${FG.ticket}<span>${esc(areaWords(t.area))}</span></span>`
        : mail ? `<span class="k-focus-chip" data-tone="work">${FG.mail}<span>Mail</span></span>` : '';
    const lit = tone === 'work' || tone === 'you';
    const reset = f.resume ? `<span class="k-nowcard-sub">${esc(f.resume)}</span>` : st.resetAt ? `<span class="k-nowcard-sub">Wakes ${esc(day(st.resetAt, now))}</span>` : '';
    return `<a class="k-nowcard k-glass${lit ? ' lit' : ''}" data-tone="${tone}" href="${esc(f.href || (t?.id ? ticketHref(t.id) : st.href))}" data-link data-jump aria-label="${esc(`${eyebrow}: ${title}`)}"><span class="k-state-orb" data-orb-state="${NOW_ORB[tone]}" aria-hidden="true"></span><span class="k-nowcard-main"><span class="k-nowcard-eyebrow">${esc(eyebrow)}${since}</span><b class="k-nowcard-title">${esc(title)}</b>${reset}${f.kind === 'stall' ? `<span class="k-nowcard-sub">${esc(f.cause)}</span>` : ''}${area ? `<span class="k-nowcard-meta">${area}</span>` : ''}</span><span class="k-nowcard-go" aria-hidden="true">›</span></a>`;
}
export function tickBoard(root, now = Date.now()) {
    for (const t of root.querySelectorAll('[data-board-since]')) {
        const v = span(now - Number(t.dataset.boardSince));
        if (t.textContent !== v)
            t.textContent = v;
    }
}
export const plainTitle = (title) => String(title || '').replace(/\s*\b\d{4}-\d{2}-\d{2}-[a-z0-9-]+…?/g, '').replace(/\s+(by|from|in|see|on)$/i, '').trim() || String(title || '');
function seatCard(s, o, now) {
    if (s.ticket)
        s = { ...s, ticket: { ...s.ticket, title: plainTitle(s.ticket.title) } };
    const p = s.person;
    const when = s.stall ? `<span>Stalled ${span(now - (s.stall.since || s.since))}: ${esc(s.stall.cause)}</span>` : `<time data-board-since="${s.since}">${span(now - s.since)}</time>`;
    return `<a class="k-seatcard k-lit-glass${s.stall ? ' stall' : ''}${s.lead ? ' lead' : ''}${s.provider === 'claude' ? ' provider-claude' : ''}" id="${anchor(p.id)}" href="${esc(o.ticketHref(s.ticket?.id))}" data-link aria-label="${esc(`${p.name}${s.stall ? ' stalled' : ' working'} on ${s.ticket?.title || 'a ticket'}`)}">${o.face(p)}<span class="k-seatcard-who"><b>${esc(p.name)}</b><small>${s.lead ? 'Lead seat' : esc(p.area || '')}</small></span><span class="k-seatcard-mark">${o.mark(s.provider)}</span><p class="k-seatcard-what">${esc(s.ticket?.title || '')}</p><span class="k-seatcard-when">${when}</span></a>`;
}
const freeCard = () => `<div class="k-seatcard k-glass-clear free"><span class="k-avatar" aria-hidden="true"></span><span class="k-seatcard-who"><b>Free seat</b></span><p class="k-seatcard-what" aria-hidden="true"></p><span class="k-seatcard-when"></span></div>`;
export const seatCardHtml = (s, { now = Date.now(), face = avatar, mark = () => '', ticketHref = () => '#' } = {}) => (s ? seatCard(s, { face, mark, ticketHref }, now) : freeCard());
export { esc, first, why, seatCard, freeCard, anchor };
