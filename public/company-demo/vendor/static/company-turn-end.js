import { esc, fmtTime, ICONS } from './ui.js';
import { KIND_ICON } from './ask-kind-icons.js';
const answerWords = (text) => String(text || '').replace(/\n?\[file: [^\]\n]+\]/g, '').replace(/^\[Video preview: [^\r\n]*\]\n?/gm, '').trim();
const ASK_BLOCK = /\n?[ \t]*```ask[ \t]*\r?\n[\s\S]*?\r?\n[ \t]*```[ \t]*/i;
export const withoutAsk = (text) => String(text || '').replace(ASK_BLOCK, '');
const KIND = { decision: 'Decision', approval: 'Approval', task: 'Something to do', signin: 'Sign-in', info: 'Information', free: 'Question' };
const WAKE_MS = 150000, fresh = (at) => Date.now() - Date.parse(at) < 5 * 60000;
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const liveAskFor = (card, items = []) => items.find(i => norm(i.blocked?.question) === norm(card?.question)) || null;
export const currentAsk = (items = []) => items.find(i => i.blocked && !i.closed && !i.done && !i.blocked.answered && !i.blocked.resolved && !i.blocked.later && i.state === 'Waiting on you') || null;
const first = (name) => String(name || '').split(' ')[0] || 'them';
export function askState(card, live) {
    const b = live?.blocked;
    if (!b || norm(b.question) !== norm(card.question))
        return 'earlier';
    if (b.answered)
        return 'answered';
    return b.resolved || live.state === 'Resolved' ? 'settled' : 'open';
}
export function askHtml(card, { name, live = null, ui = {} } = {}) {
    const state = ui.sending ? 'sending' : askState(card, live);
    const b = state === 'earlier' ? card : { ...card, ...live.blocked };
    const who = first(name), open = state === 'open' || state === 'sending', dis = state === 'sending' ? ' disabled' : '';
    const eyebrow = `<p class="k-ask-eyebrow"><span class="k-ask-kind">${KIND_ICON[b.kind] || KIND_ICON.free}${esc(KIND[b.kind] || 'Question')}</span><span>${state === 'open' || state === 'sending' ? 'for you' : state === 'answered' ? 'answered' : state === 'settled' ? 'no longer needs you' : 'asked earlier'}</span></p>`;
    const steps = b.steps?.length ? `<ol class="k-ask-rows">${b.steps.map((s, n) => `<li><div class="k-ask-step"><span class="k-ask-key" aria-hidden="true">${n + 1}</span><span class="k-ask-main">${esc(s)}</span></div></li>`).join('')}</ol>` : '';
    const facts = [b.change && ['What changes', b.change], b.undo && ['How it’s undone', b.undo]].filter(Boolean);
    const factRows = facts.length ? `<ul class="k-ask-rows">${facts.map(([l, v]) => `<li><div class="k-ask-step"><span class="k-ask-main"><small>${esc(l)}</small>${esc(v)}</span></div></li>`).join('')}</ul>` : '';
    const pick = (o) => o.recommended ? `<span class="k-pill sm plain">${esc(who)}’s pick</span>` : '';
    const options = b.options?.length && (open || state === 'earlier') ? `<ul class="k-ask-rows" role="group" aria-label="Answers">${b.options.map((o, n) => `<li><button type="button" class="k-ask-opt" ${open ? `data-ask-pick="${n}" aria-pressed="${ui.choice === n}"` : 'disabled'}${dis}><span class="k-ask-key" aria-hidden="true">${esc(o.key || String(n + 1))}</span><span class="k-ask-main"><b>${esc(o.label)}</b>${o.detail ? `<small>${esc(o.detail)}</small>` : ''}</span>${pick(o)}</button></li>`).join('')}</ul>` : '';
    const btn = (label, attrs, tone = 'outline') => `<button type="button" class="k-btn ${tone}" ${attrs}${dis}>${esc(label)}</button>`;
    const acts = !open ? '' : b.kind === 'approval' ? `<div class="k-ask-acts">${btn('Approve', 'data-ask-act="approve"', 'primary')}${btn('Not now', 'data-ask-box="decline"')}${btn('Ask a question', 'data-ask-box="ask"')}</div>`
        : ['task', 'signin'].includes(b.kind) ? `<div class="k-ask-acts">${b.link ? `<a class="k-btn soft" href="${esc(b.link)}" target="_blank" rel="noopener noreferrer">${b.kind === 'signin' ? 'Open the sign-in page' : 'Open the link'}</a>` : ''}${btn('Done', 'data-ask-act="done"', 'primary')}${btn('Can’t', 'data-ask-box="cant"')}</div>` : '';
    const box = ui.box || (b.kind === 'info' ? 'value' : 'text');
    const hint = { decline: 'Why not now? (optional)', cant: 'What’s in the way? (optional)', ask: 'What do you want to know first?', value: b.field || 'Your answer' }[box] || (b.options?.length ? 'Or answer in your own words' : `Your answer for ${who}`);
    const chosen = Number.isInteger(ui.choice) && b.options?.[ui.choice];
    const showBox = !['approval', 'task', 'signin'].includes(b.kind) || ui.box;
    const reply = open && showBox ? `<form class="k-ask-reply" data-ask-reply data-ask-reply-act="${esc(box)}"><textarea class="k-input" name="text" rows="1" maxlength="1500" aria-label="${esc(hint)}" placeholder="${esc(hint)}"${dis}>${esc(ui.text || '')}</textarea><button class="k-btn primary" type="submit"${dis}>${esc(state === 'sending' ? 'Sending…' : chosen ? `Send ${chosen.key || 'choice'}` : 'Send')}</button></form>` : '';
    const fine = open ? `<p class="k-ask-fine" role="status">${esc(ui.error || `Goes straight to ${who} and wakes them. The same question is in your Inbox; answering either one answers both.`)}</p>` : '';
    const a = b.answered;
    const said = state === 'answered' ? `<div class="k-ask-said"><p>${ICONS.check || ''}${esc(a.by && a.by !== 'kaush' ? `${a.by === 'S59' ? 'The CEO' : a.by} answered` : 'You answered')}${a.at ? ` at ${esc(fmtTime(a.at))}` : ''}${a.via === 'chat' ? ' in this chat' : ''}</p>${answerWords(a.text) ? `<blockquote>${esc(answerWords(a.text))}</blockquote>` : ''}</div>`
        : state === 'settled' ? `<div class="k-ask-said"><p>${esc(`${who} moved on without needing an answer.`)}</p></div>` : '';
    return `<section class="k-ask" data-state="${state}" data-ask data-ask-id="${esc(live?.id || '')}" aria-label="${esc(`${who} asks you`)}">${eyebrow}<h3 class="k-ask-q">${esc(b.question)}</h3>${open ? factRows + steps : ''}${options}${acts}${said}${reply}${fine}</section>`;
}
const go = (label) => `<span class="k-turn-go" aria-hidden="true">${ICONS.open || '↗'}</span><span class="k-sr-only">${esc(label)}</span>`;
export function resumeWords(at, now = Date.now()) {
    const left = Math.ceil((Date.parse(at) + WAKE_MS - now) / 60000);
    return left > 0 ? `Back in ${left} min` : 'Queued to carry on';
}
const continueWords = (at, now, hold) => hold ? `<b>Work paused</b><span class="k-turn-what">${esc(hold.on)} · ${esc(hold.resume)}</span>` : `<b>${resumeWords(at, now)}</b>`;
export function refreshTurnEnds(root, now = Date.now(), hold = null) {
    for (const node of root.querySelectorAll('[data-resume-at]')) {
        if (hold || node.dataset.workHold) {
            const key = hold ? JSON.stringify([hold.on, hold.resume]) : '';
            if (node.dataset.workHold !== key) {
                node.innerHTML = `<i aria-hidden="true"></i>${continueWords(node.dataset.resumeAt, now, hold)}`;
                if (hold)
                    node.dataset.workHold = key;
                else
                    delete node.dataset.workHold;
                node.dataset.state = hold ? 'waiting' : 'continue';
            }
            continue;
        }
        const label = node.querySelector('b'), words = resumeWords(node.dataset.resumeAt, now);
        if (label && label.textContent !== words)
            label.textContent = words;
    }
}
export function finishedHtml(it) {
    return `<p class="k-turn-end" data-state="done"><i aria-hidden="true"></i><b>Done</b><a class="k-turn-link" href="/apps/company/work/${esc(it.request)}" data-link><span class="k-turn-what">${esc(it.title)}</span>${go('Open the ticket')}</a></p>`;
}
export function finishedStackHtml(list) {
    return `<p class="k-turn-end stack" data-state="done"><i aria-hidden="true"></i><b>Done</b><span class="k-turn-rows">${list.map((it) => `<a class="k-turn-link" href="/apps/company/work/${esc(it.request)}" data-link><span class="k-turn-what">${esc(it.title)}</span>${go('Open the ticket')}</a>`).join('')}</span></p>`;
}
export function finishedAnchors(items, index) {
    const out = new Map(), at = (x) => Date.parse(x.at), put = (i, x) => out.set(i, [...(out.get(i) || []), x]);
    const turns = index?.turns || items.map((w, i) => [w, i]).filter(([w]) => w.kind === 'work');
    const last = new Map(items.filter((s) => s.kind === 'shipped').map((s) => [s.request, s]));
    for (const s of items) {
        if (s.kind !== 'shipped' || (s.request != null && last.get(s.request) !== s))
            continue;
        const t = at(s);
        const k = turns.findLastIndex(([w], n) => at(w) - 5000 <= t && t <= Math.min(w.end ? Date.parse(w.end) + 30000 : Infinity, turns[n + 1] ? at(turns[n + 1][0]) - 1 : Infinity));
        if (k >= 0) {
            const [w, wi] = turns[k];
            if (w.active)
                continue;
            const end = Math.min(w.end ? Date.parse(w.end) + 30000 : Infinity, turns[k + 1] ? at(turns[k + 1][0]) - 1 : Infinity);
            const reply = index ? index.lastReply(at(w), end) : items.findLastIndex((x, i) => i > wi && x.kind === 'them' && at(x) >= at(w) && at(x) <= end);
            put(reply > wi ? reply : wi, s);
            continue;
        }
        const reply = index ? index.firstReply(t) : items.findIndex((x) => x.kind === 'them' && at(x) >= t);
        if (reply >= 0 && Number.isFinite(reply))
            put(reply, s);
    }
    return out;
}
export const waitWords = (on) => String(on || '').replace(/\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/gi, '')
    .replace(/(^|[/,;]|\bor\b|\band\b)\s*\(([^()]*)\)/gi, '$1 $2').replace(/\(\s*\)/g, '').replace(/\s+([/,;])/g, ' $1')
    .replace(/\s+/g, ' ').replace(/^[\s/,;:-]+|[\s/,;:-]+$/g, '').trim();
export function turnEndHtml(end, { id = '', name, at, live = null, shipped = null, people = [], hold = null } = {}) {
    const who = first(name);
    let words;
    if (end.state === 'continue') {
        words = continueWords(at, Date.now(), hold);
    }
    else if (end.state === 'blocked') {
        const onYou = !!currentAsk(live ? [live] : []);
        if (onYou)
            words = `<a class="k-turn-link" href="${live?.id ? `/inbox/${encodeURIComponent(live.id)}` : '/inbox'}" data-link data-ask-jump="${esc(live?.id || '')}"><b>Needs you</b>${go(`Answer ${who}`)}</a>`;
        else {
            const mate = people.find((x) => x.id !== 'JANE' && x.id !== id && new RegExp(`\\b${first(x.name).replace(/\W/g, '')}\\b`, 'i').test(end.on || ''));
            const on = String(end.on || 'someone').replace(/\s+/g, ' ');
            words = mate ? `<a class="k-turn-link" href="/apps/company/${esc(mate.id)}" data-link><b>Waiting on ${esc(first(mate.name))}</b>${go(`Open ${first(mate.name)}’s chat`)}</a>`
                : `<b>Waiting</b><span class="k-turn-what">${esc(waitWords(on) || 'an event')}</span>`;
        }
    }
    else {
        words = shipped ? `<b>Done</b><a class="k-turn-link" href="/apps/company/work/${esc(shipped.request)}" data-link><span class="k-turn-what">${esc(shipped.title)}</span>${go('Open the ticket')}</a>` : '<b>Done</b>';
    }
    const state = (end.state === 'continue' && hold || end.state === 'blocked' && !currentAsk(live ? [live] : [])) ? 'waiting' : end.state;
    const resume = end.state === 'continue' ? ` data-resume-at="${esc(at || '')}"${hold ? ` data-work-hold="${esc(JSON.stringify([hold.on, hold.resume]))}"` : ''}` : '';
    return `<p class="k-turn-end" data-state="${esc(state)}"${resume} role="status"><i aria-hidden="true"></i>${words}</p>`;
}
export function endTag(p) {
    const e = p.ended;
    if (p.working || p.status === 'retired')
        return '';
    if (p.waiting && p.wait?.ask)
        return '<span class="k-pill sm wait">Needs you</span>';
    if (!e)
        return '';
    if (e.state === 'blocked' && !p.wait)
        return '';
    const [tone, word] = { continue: ['', fresh(e.at) ? 'Back soon' : 'Queued'], blocked: ['', `Waiting: ${waitWords(p.wait?.on) || 'an event'}`] }[e.state] || [];
    return word ? `<span class="k-pill sm ${tone}">${esc(word)}</span>` : '';
}
