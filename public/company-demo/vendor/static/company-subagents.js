import { spanOf } from './work-summary.js';
import { textPreview } from './text-preview.js';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const CHEV = '<svg class="k-subagent-chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
export const STATE_WORD = { working: 'Working', waiting: 'Waiting', queued: 'Queued', done: 'Done', failed: 'Failed', stopped: 'Stopped', unknown: 'Unknown' };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const TONE = { working: 'live', waiting: 'idle', queued: 'idle', done: 'ok', failed: 'bad', stopped: 'idle' };
const dot = (state) => TONE[state] ? `<i class="k-subagent-dot" data-tone="${TONE[state]}" aria-hidden="true"></i>` : '';
const pic = (a, mark, withDot = true) => `<span class="k-subagent-pic" data-state="${esc(a.state)}">${a.provider ? mark(a.provider) : ''}${withDot ? dot(a.state) : ''}</span>`;
export function countLine(list = []) {
    const working = list.filter((a) => a.state === 'working').length;
    if (working)
        return { text: `${working} working`, live: true, tone: 'live' };
    const waiting = list.filter(a => a.state === 'waiting' || a.state === 'queued').length;
    if (waiting)
        return { text: `${waiting} waiting`, live: false, tone: 'idle' };
    if (list.some(a => a.state === 'unknown'))
        return { text: 'State unavailable', live: false, tone: 'idle' };
    const failed = list.filter((a) => a.state === 'failed' || a.state === 'stopped').length;
    return { text: failed ? `${failed} didn’t finish` : list.length === 1 ? 'Done' : 'All done', live: false, tone: failed ? (list.some((a) => a.state === 'failed') ? 'bad' : 'idle') : 'ok' };
}
const LIVE = ['working', 'waiting', 'queued'];
const liveSince = a => LIVE.includes(a.state) && Number.isFinite(Date.parse(a.start)) ? a.start : null;
const ticking = (since, ms) => `<span class="k-worked" data-worked="${esc(since)}" data-worked-clock>${esc(spanOf(ms))}</span>`;
const clockHtml = a => liveSince(a) ? ticking(a.start, a.ms) : `<span class="k-worked">${esc(spanOf(a.ms))}</span>`;
function rowHtml(a, mark, finishedTime = null) {
    const finished = !!finishedTime, state = finished && a.state === 'done' ? 'Finished' : STATE_WORD[a.state] || a.state;
    const second = finished ? textPreview(String(a.summary || a.error || a.progress || '').replace(/^[ \t]*NEXT: (?:continue|done|blocked\b[^\n]*)[ \t]*$/gim, ''), 180) : [a.model, a.waitReason || (a.state === 'working' ? a.now || 'Getting started' : a.now ? `Last: ${a.now}` : '')].filter(Boolean).join(' · ');
    const clock = finished ? `<time class="k-worked" datetime="${esc(a.end)}">${esc(finishedTime(a.end))}</time>` : a.ms != null ? clockHtml(a) : '';
    const button = `<button class="k-subagent" type="button" data-subagent="${esc(a.child)}" aria-label="${esc(`${a.title}, ${state}. Open its chat`)}">
    ${pic(a, mark)}<span class="k-subagent-main"><span class="k-subagent-name"><b>${esc(a.title)}</b>${finished && a.state === 'done' ? '' : `<small data-state="${esc(a.state)}">${esc(state)}</small>`}${finished ? `<small>${clock}</small>` : ''}</span>${second ? `<span class="k-subagent-now${a.state === 'working' ? ' k-shimmer' : ''}">${esc(second)}</span>` : ''}</span>
    ${finished ? '' : clock}${CHEV}</button>`;
    return finished ? button : `<li>${button}</li>`;
}
export function subagentFinishedHtml(a, { mark = () => '', time = at => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) } = {}) {
    return rowHtml(a, mark, time);
}
export function cardMoment(items, { turn, reply, start, hidden = new Set() }) {
    const w = items[turn], t = Date.parse(start || w.at), last = w.active ? turn : reply ?? items.length;
    const next = items.findIndex((x, i) => !hidden.has(i) && x.kind !== 'work' && Date.parse(x.at) > t);
    return next < 0 ? last : Math.min(next, last);
}
export function subagentsHtml(list = [], { mark = () => '', open = false, k = '' } = {}) {
    if (!list.length)
        return '';
    const c = countLine(list);
    const took = Math.max(...list.map((a) => a.ms || 0));
    const longest = list.filter(liveSince).sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0];
    return `<details class="k-subagents"${k ? ` data-agents="${esc(k)}"` : ''}${open ? ' open' : ''}>
    <summary class="k-subagents-head"><span class="k-subagents-faces" aria-hidden="true">${list.slice(0, 3).map((a) => pic(a, mark, false)).join('')}</span>
      <span class="k-subagents-title"><b>${esc(plural(list.length, 'subagent'))}</b><small${c.live ? ' class="live"' : ''}>${dot(c.tone === 'live' ? 'working' : c.tone === 'ok' ? 'done' : c.tone === 'bad' ? 'failed' : 'stopped')}${esc(c.text)}</small></span>${longest ? ticking(longest.start, took) : took ? `<span class="k-worked">${esc(spanOf(took))}</span>` : ''}${CHEV}</summary>
    <ul class="k-subagents-list">${list.map((a) => rowHtml(a, mark)).join('')}</ul></details>`;
}
export function subagentChipHtml(h, { mark = () => '', time = '' } = {}) {
    const shown = (h?.providers || []).slice(0, 3), more = Math.max(0, (h?.count || 0) - shown.length);
    return `<span class="ca-subchip" role="img" aria-label="${esc(plural(h?.count || 0, 'subagent'))} working"><span class="k-subagents-faces" aria-hidden="true">${shown.map((p) => `<span class="k-subagent-pic">${p ? mark(p) : ''}</span>`).join('')}${more ? `<span class="k-subagent-pic ca-more">+${more}</span>` : ''}</span><i class="k-subagent-dot" data-tone="live" aria-hidden="true"></i>${time}</span>`;
}
export const allSubagents = (items = []) => items.filter((i) => i.kind === 'work' && i.subagents).flatMap((i) => i.subagents);
const POP = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-8 8M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/></svg>';
const DOCK = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M14.5 4.5v15"/></svg>';
export function subagentChatHtml(d, { parent = '', mark = () => '', md = esc, turnHtml = () => '', popped = null } = {}) {
    const a = d.subagent;
    const dock = popped == null ? '' : `<button class="k-icon-btn" type="button" data-subchat-pop aria-label="${popped ? 'Back to the side' : 'Pop out over the chat'}">${popped ? DOCK : POP}</button>`;
    const head = `<header class="k-subchat-head">${pic(a, mark)}<span class="k-subchat-who"><b>${esc(a.title)}</b>
      <small>${[a.model, STATE_WORD[a.state] || a.state, a.ms != null ? spanOf(a.ms) : ''].filter(Boolean).map(esc).join(' · ')}</small></span>
      ${dock}<button class="k-icon-btn" type="button" data-subchat-close aria-label="Close">${'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'}</button></header>`;
    const body = (d.items || []).map((it) => {
        if (it.kind === 'asked')
            return `<div class="k-subchat-asked"><p class="k-subchat-label">${esc(parent ? `${parent} asked` : 'Asked')}</p><div class="k-subchat-prompt">${md(it.text)}</div></div>`;
        if (it.kind === 'said')
            return `<div class="k-subchat-said">${md(it.text)}</div>`;
        if (it.kind === 'work')
            return `<div class="k-subchat-work">${turnHtml(it)}</div>`;
        return '';
    }).join('');
    const working = a.state === 'working';
    const detail = [a.waitReason, a.progress, a.error].filter(Boolean).map(text => `<p class="k-saved-lines" role="status">${esc(text)}</p>`).join('');
    const result = a.result ? `<details class="k-work"><summary class="k-work-toggle">Task result</summary><div class="k-work-body k-prose">${md(a.result)}</div></details>` : '';
    return `${head}<div class="k-subchat-log" data-subchat-log>${detail}${body || '<p class="k-faint">Nothing recorded yet.</p>'}${result}${working && !(d.items || []).some((i) => i.kind === 'work' && i.active) ? `<div class="k-turn-live"><span class="k-agent-now"><span class="k-agent-label k-shimmer">${esc(a.now || 'Getting started')}</span></span></div>` : ''}</div>
    <p class="k-subchat-foot">${d.questions?.length ? 'Answers go directly to this task' : 'Read-only'} · ${esc(parent ? `${parent}’s subagent` : 'a subagent')}</p>`;
}
