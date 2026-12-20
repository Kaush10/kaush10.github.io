import { STEP_GLYPH, stepKind } from './jane-steps.js';
import { spanOf, workSentence, workedClock } from './work-summary.js';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const LABEL_KIND = { 'Running a command': 'run', 'Editing files': 'edit', 'Running checks': 'check', 'Checking the interface': 'look', 'Using a tool': 'step', Thinking: 'think' };
const DONE = {
    'Running a command': ['Ran a command', (n) => `Ran ${n} commands`],
    'Editing files': ['Made an edit', (n) => `Made ${n} edits`],
    'Running checks': ['Ran a check', (n) => `Ran ${n} checks`],
    'Checking the interface': ['Looked at the screen', (n) => `Looked at the screen ${n} times`],
    'Using a tool': ['Used a tool', (n) => `Used ${n} tools`],
};
const KIND_GROUP = { edit: 'Editing files', check: 'Running checks', ship: 'Running checks', look: 'Checking the interface' };
const groupOf = (s) => KIND_GROUP[s.kind] || (/screenshot|screen/i.test(s.label || '') ? 'Checking the interface'
    : ['run', 'save', 'ticket', 'mail', 'read', 'search', 'system', 'web'].includes(s.kind) ? 'Running a command' : s.kind ? 'Using a tool' : s.label);
const SAY = [
    ['run', (n) => `ran ${n === 1 ? 'a command' : `${n} commands`}`],
    ['read', (n) => `read ${n === 1 ? 'a file' : `${n} files`}`],
    ['search', (n) => `searched ${n === 1 ? 'once' : `${n} times`}`],
    ['edit', (n) => `made ${n === 1 ? 'an edit' : `${n} edits`}`],
    ['check', (n) => `ran ${n === 1 ? 'a check' : `${n} checks`}`],
    ['web', (n) => `looked online ${n === 1 ? 'once' : `${n} times`}`],
    ['mail', (n) => `sent ${n === 1 ? 'a mail' : `${n} mails`}`],
    ['ticket', (n) => `filed ${n === 1 ? 'a ticket' : `${n} tickets`}`],
];
const named = (label) => Number(String(label || '').match(/\b(\d+) (?:files|images|times|things)\b/)?.[1]) || 1;
export function kindSentence(steps = []) {
    const plain = steps.filter((s) => !s.agent && !s.error && s.kind !== 'think');
    if (!plain.length || plain.some((s) => !s.kind))
        return '';
    const counts = new Map();
    for (const s of plain)
        counts.set(s.kind, (counts.get(s.kind) || 0) + named(s.label));
    const parts = SAY.filter(([k]) => counts.get(k)).map(([k, say]) => [counts.get(k), say(counts.get(k))]).sort((a, b) => b[0] - a[0]).map(([, t]) => t);
    const known = new Set(SAY.map(([k]) => k));
    const more = [...counts.keys()].some((k) => !known.has(k)) || parts.length > 4;
    const shown = parts.slice(0, 4);
    if (!shown.length)
        return '';
    if (steps.some((s) => s.error))
        shown.push('hit an error');
    else if (more)
        shown.push('more');
    const text = shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : shown[0];
    return text[0].toUpperCase() + text.slice(1);
}
export const kindOf = (s) => (s.agent ? 'agent' : s.kind && STEP_GLYPH[s.kind] ? s.kind : LABEL_KIND[s.group] || LABEL_KIND[s.label] || stepKind(s.label));
const line = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const SAID = line('<path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 17h-8l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 5Z"/>');
const BRAIN = line('<path d="M9.5 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5.2A3.2 3.2 0 0 0 6.5 18a2.8 2.8 0 0 0 5.5.5V6.5A2.5 2.5 0 0 0 9.5 4Z"/><path d="M14.5 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5.2 3.2 3.2 0 0 1-2 5.8 2.8 2.8 0 0 1-5.5.5"/>');
const CHEV = line('<path d="m9 6 6 6-6 6"/>');
const GLYPHS = { ...STEP_GLYPH, say: SAID };
const glyph = (kind, live = '') => live ? `<span class="k-step-g live" data-kind="${kind}" aria-hidden="true">${GLYPHS[kind] || STEP_GLYPH.step}</span>` : `<span class="k-step-g" data-kind="${kind}" aria-hidden="true">${GLYPHS[kind] || STEP_GLYPH.step}</span>`;
export const usd = (n) => (n == null || !Number.isFinite(n) ? '' : n > 0 && n < 0.005 ? 'under $0.01' : `$${n < 10 ? n.toFixed(2) : n.toFixed(0)}`);
export const tokens = (n) => (n == null || !Number.isFinite(n) ? '' : n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
const effortWord = (e) => (e ? String(e)[0].toUpperCase() + String(e).slice(1) : '');
export function groupSteps(steps = []) {
    const out = [];
    for (const s of steps) {
        const last = out.at(-1);
        const plain = !s.detail && !s.agent;
        if (last && plain && last.plain && last.label === s.label && !!last.error === !!s.error) {
            last.n += 1;
            last.end = s.at;
            continue;
        }
        out.push({ ...s, n: 1, plain });
    }
    return out;
}
const pastLabel = (g) => (DONE[g.label] ? (g.n > 1 ? DONE[g.label][1](g.n) : DONE[g.label][0]) : g.n > 1 ? `${g.label} ×${g.n}` : g.label);
export function helperReport(text) {
    const s = String(text || '');
    const at = s.search(/The report follows:\s*\n/);
    if (!/^\s*\[Subagent hand-back\]/.test(s) || at < 0)
        return s.trim();
    const body = s.slice(s.indexOf('\n', at) + 1).split('\n');
    const pad = Math.min(...body.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
    return body.map((l) => l.slice(Number.isFinite(pad) ? pad : 0)).join('\n').trim();
}
function agentBody(a) {
    const facts = [spanOf(a.ms), a.tokens ? `${tokens(a.tokens)} tokens` : '', usd(a.usd)].filter(Boolean).join(' · ');
    return `<span class="k-step"><span><b class="k-step-who">${esc(a.model || 'A helper')}</b>${a.task ? ` · ${esc(a.task)}` : ''}</span>${facts ? `<span class="k-step-detail">${esc(facts)}</span>` : ''}${helperReport(a.result) ? `<details class="k-step-thought"><summary>What it brought back</summary><p>${esc(helperReport(a.result))}</p></details>` : ''}</span>`;
}
export function turnMeta(it) {
    const parts = [esc(it.model || ''), esc(effortWord(it.effort)), esc(spanOf(it.duration)), esc(usd(it.usd)),
        it.contextTokens ? `<span>${esc(tokens(it.contextTokens))} context</span>` : '',
        Number.isSafeInteger(it.tokens) && it.tokens >= 0 ? `${it.tokens.toLocaleString('en-US')} tokens` : '',
        Number.isFinite(it.tps) && it.tps >= 0 ? `${it.tps.toLocaleString('en-US', { maximumFractionDigits: 1 })} a second` : ''].filter(Boolean);
    return parts.length ? `<p class="k-work-meta">${parts.join(' · ')}</p>` : '';
}
const thoughtText = (g) => String(g.thought || g.detail || '').trim();
function newestThought(groups) {
    const g = groups.findLast((x) => x.kind === 'think' && thoughtText(x));
    if (!g)
        return '';
    const text = g.active && g.detail ? String(g.detail).trim() : thoughtText(g);
    return `<div class="ca-thought" data-key="thought:${esc(text.slice(0, 32))}"><span class="ca-thought-g">${BRAIN}</span><i class="ca-thought-line" aria-hidden="true"><b><svg><line x1="11" x2="11" y1="1" y2="100%"/></svg></b></i><p>${text.split(/\s+/).map((word, i) => `<span style="--i:${Math.min(i, 40)}">${esc(word)}</span>`).join(' ')}</p></div>`;
}
function liveHtml(it, { said: updates = [], expandLive = false } = {}) {
    const groups = groupSteps(it.steps);
    const now = groups.at(-1);
    const label = it.label || it.waitReason || (it.compacting ? 'Compacting' : !now ? (expandLive ? 'Thinking' : Date.now() - Date.parse(it.at) > 30000 ? 'Working' : 'Getting started') : now.agent ? `${now.agent.model || 'A helper'} · ${now.agent.task || 'working'}` : now.label);
    const mind = !it.waitReason && !it.compacting && now?.kind === 'think' && now.active;
    const trail = groups.slice(0, -1).filter((g) => g.kind !== 'think').slice(-3).reverse().map((g, i) => `<li data-key="${i}">${glyph(kindOf(g))}<span>${esc(pastLabel(g))}</span></li>`).join('');
    const said = newestThought(groups);
    const since = it.compacting || it.at, took = Number.isFinite(Date.parse(since)) ? `<span class="k-worked" data-worked="${esc(since)}" data-worked-clock>${workedClock(since)}</span>` : it.duration == null ? '' : `<span class="k-worked">${esc(spanOf(it.duration))}</span>`;
    const current = `${mind ? '<span class="k-orb xs" data-state="thinking" aria-hidden="true"><i></i></span>' : it.compacting ? '<span class="k-step-g live" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m3 6 6 6-6 6m18-12-6 6 6 6"/></svg></span>' : glyph(now ? kindOf(now) : 'think', it.waitReason ? '' : 'live')}<span class="k-agent-label${it.waitReason ? '' : ' k-shimmer'}">${esc(label)}</span>${took}`;
    if (expandLive)
        return `<div class="k-work-current">${said || ''}<details class="k-work ca-turn k-turn-live" data-tone="${it.tone === 'warn' ? 'warn' : 'neutral'}" data-k-disclosure data-key="live-work">
    <summary class="k-agent-now k-work-toggle">${current}<span class="k-work-chev" aria-hidden="true"></span></summary>
    <div class="k-work-body">${groups.length || updates.length ? `<div class="ca-wk">${turnRead(it, groups, updates)}</div>` : `<p class="k-faint">${esc(it.waitReason || 'Waiting for the first update.')}</p>`}${turnMeta(it)}</div>
  </details><ol class="k-agent-trail">${trail}</ol></div>`;
    return `<div class="k-turn-live" role="status" aria-live="polite">
    ${said || '<div class="ca-thought" data-key="thought:" aria-hidden="true"></div>'}<span class="k-agent-now">${current}</span>
    <ol class="k-agent-trail">${trail}</ol>
  </div>`;
}
const stepWord = (g) => `<span>${GLYPHS[kindOf(g)] || STEP_GLYPH.step}${esc(pastLabel(g))}</span>`;
function stepRun(run, i, stopped) {
    const dot = '<i aria-hidden="true">·</i>';
    return `<details class="ca-wk-run${stopped ? ' stopped' : ''}" style="--i:${i}"><summary><span class="ca-wk-words">${run.slice(0, 3).map(stepWord).join(dot)}${run.length > 3 ? `${dot}<span>${run.length - 3} more</span>` : ''}</span>${CHEV}</summary><ul>${run.map((g) => `<li>${GLYPHS[kindOf(g)] || STEP_GLYPH.step}<span>${esc(pastLabel(g))}</span>${g.detail ? `<code>${esc(g.detail)}</code>` : ''}</li>`).join('')}</ul></details>`;
}
const at = (x) => { const t = Date.parse(x.at); return Number.isFinite(t) ? t : null; };
function turnRead(it, groups, said) {
    const rows = [...groups.map((g) => ({ g, at: g.at }))];
    for (const s of said) {
        let n = rows.findIndex((r) => at(r) != null && at(s) != null && at(r) > at(s));
        if (n < 0)
            n = rows.length;
        rows.splice(n, 0, s);
    }
    const out = [];
    let run = [];
    const flush = (stopped = false) => { if (run.length)
        out.push(stepRun(run, out.length, stopped)); run = []; };
    rows.forEach((r, n) => {
        const g = r.g;
        if (g && g.kind !== 'think' && !g.agent) {
            run.push(g);
            return;
        }
        flush();
        const i = `style="--i:${out.length}"`;
        if (g?.agent)
            out.push(`<div class="ca-wk-ev" ${i}>${agentBody(g.agent)}</div>`);
        else if (g)
            out.push(`<div class="ca-thought ca-wk-think" ${i}><span class="ca-thought-g">${BRAIN}</span><p>${esc(thoughtText(g) || 'Thought')}</p></div>`);
        else if (r.kind === 'say')
            out.push(`<div class="ca-thought ca-wk-say" ${i}><span class="ca-thought-g">${SAID}</span><div>${r.html}</div></div>`);
        else
            out.push(`<div class="ca-wk-ev" ${i}>${r.html}</div>`);
    });
    flush(it.state === 'error');
    return out.join('');
}
export function turnHtml(it, { said = [], expandLive = false } = {}) {
    if (it.active)
        return liveHtml(it, { said, expandLive });
    const steps = Array.isArray(it.steps) ? it.steps : [];
    const groups = groupSteps(steps);
    const kinds = [];
    const updates = said.filter((s) => s.kind === 'say').length;
    if (updates)
        kinds.push('say');
    for (const g of groups) {
        const k = kindOf(g);
        if (k !== 'think' && !kinds.includes(k))
            kinds.push(k);
    }
    const strip = `${kinds.slice(0, 4).map((k) => glyph(k)).join('')}${kinds.length > 4 ? `<span class="k-step-g more" aria-hidden="true">+${kinds.length - 4}</span>` : ''}`;
    const took = spanOf(it.duration);
    const head = it.failed ? (took ? `Didn’t finish after ${took}` : 'Didn’t finish') : it.state === 'error' ? (took ? `Stopped after ${took}` : 'Stopped') : took ? `Worked ${took}` : 'Worked';
    const agents = groups.filter((g) => g.agent).length;
    const sentence = it.sentence || kindSentence(steps) || workSentence(steps.filter((s) => !s.agent && s.kind !== 'think').map((s) => (s.group ? s : { ...s, group: groupOf(s) })));
    const rest = [updates ? `${updates} update${updates === 1 ? '' : 's'}` : '', sentence ? sentence[0].toLowerCase() + sentence.slice(1) : '', agents ? `${agents} helper${agents === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
    const line = `<b>${esc(head)}</b>${rest ? ` · ${esc(rest)}` : ''}`;
    return `${expandLive ? '<div class="k-work-current">' : ''}<details class="k-work ca-turn${it.state === 'error' ? ' stopped' : ''}"${expandLive ? ' data-k-disclosure data-key="live-work"' : ''}>
    <summary class="k-work-toggle">${strip ? `<span class="k-work-glyphs" aria-hidden="true">${strip}</span>` : ''}<span class="k-work-label">${line}</span><span class="k-work-chev" aria-hidden="true"></span></summary>
    <div class="k-work-body">${groups.length || said.length ? `<div class="ca-wk">${turnRead(it, groups, said)}</div>` : '<p class="k-faint">No steps recorded.</p>'}${turnMeta(it)}</div>
  </details>${expandLive ? '</div>' : ''}`;
}
const gist = (t) => String(t || '').replace(/^- \[[^\]]*\][^,:]*(?:, \d{1,2}:\d{2} ?[AP]M)?:\s*/, '').replace(/\s+/g, ' ').trim().slice(0, 40).toLowerCase();
export function dropEchoes(items) {
    const his = items.filter((i) => i.kind === 'kaush').map((i) => gist(i.text));
    return items.filter((i) => !(i.kind === 'mail-in' && /^kaush$/i.test(i.from || '') && his.some((g) => g && (g === gist(i.title) || g === gist(i.text)))));
}
