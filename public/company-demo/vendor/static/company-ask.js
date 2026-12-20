import { api } from './api.js';
import { avatar, esc } from './ui.js';
import { navigate } from './router.js';
import { findPlaces, placeNameMatches } from './launcher-places.js';
import { appIcon } from './app-icons.js';
import { deskName } from './desk.js';
import { cache as company, loadPeople, personHref } from './session-activity.js';
import { modelLine, placePill as glide, statusLine } from './native-parts.js';
import { handleJaneAction } from './jane-actions.js';
import { currentJaneSubject, onJaneSubjectChanged } from './jane-page-subject.js';
import { openAskDialog } from './ask-jane-dialog.js';
const RECENT_KEY = 'kaushos.ask.recent';
const CHOICE_KEY = 'kaushos.ask.brain';
export const ASK_DEFAULT = { model: 'claude-opus-5-5', label: 'Opus 5.5', effort: 'medium' };
const picked = () => { try {
    return JSON.parse(globalThis.localStorage?.getItem(CHOICE_KEY) || 'null');
}
catch {
    return null;
} };
const brainNow = () => picked() || ASK_DEFAULT;
const SUGGESTED = ['What shipped today?', 'What is waiting on me?', 'Who is working on what right now?', 'What changed in Company this week?'];
const svg = (b, w = 1.7) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${b}</svg>`;
const G = {
    spark: svg('<path d="M12 4l1.6 5.4L19 11l-5.4 1.6L12 18l-1.6-5.4L5 11l5.4-1.6z"/>'),
    recent: svg('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2"/>'),
    ticket: svg('<path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/>', 2),
    commit: svg('<circle cx="12" cy="12" r="3.5"/><path d="M3 12h5.5M15.5 12H21"/>', 2),
    person: svg('<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1.3-3.5 4-5 7-5s5.7 1.5 7 5"/>', 2),
    doc: svg('<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>'),
    work: svg('<rect x="5" y="4" width="14" height="16" rx="3"/><path d="M9 9h6M9 13h6M9 17h3"/>'),
    check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 2.2),
    up: svg('<path d="M12 19V5M6 11l6-6 6 6"/>', 2.2),
    plus: svg('<path d="M12 5v14M5 12h14"/>', 2),
    stop: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2.5"/></svg>',
    retry: svg('<path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5"/>'),
    open: svg('<path d="M7 17L17 7M9 7h8v8"/>'),
};
const glyph = kind => ({ request: G.ticket, ticket: G.ticket, commit: G.commit, release: G.commit, person: G.person, staff: G.person, doc: G.doc, library: G.doc })[kind] || G.doc;
const when = value => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
const clock = value => when(value).replace(/^.*?, /, '');
const short = (s, n = 34) => (s = String(s || '')).length > n ? `${s.slice(0, n - 1)}…` : s;
const rv = (i, cls = '') => `class="aj-rv${cls ? ` ${cls}` : ''}" style="--i:${i}"`;
const orbHtml = (state, size = 22, attr = '') => `<span class="k-orb" data-orb="${state}" style="--size:${size}px"${attr}><i></i></span>`;
export const vague = q => { const t = q.trim(); return !t.includes('?') && t.split(/\s+/).length < 2 && t.length < 14; };
const QUESTION = /\?\s*$|^(what|who|whom|whose|why|how|when|where|which|is|are|was|were|can|could|did|does|do|should|will|would|has|have|tell|show|summari[sz]e|explain|list)\b/i;
export function recent(store = globalThis.localStorage) { try {
    return JSON.parse(store.getItem(RECENT_KEY) || '[]').slice(0, 3);
}
catch {
    return [];
} }
const keepable = r => r && ['answered', 'limited', 'needs-research'].includes(r.state) && (r.paragraphs || []).length
    ? { state: r.state, at: r.at || r.checkedAt, reason: r.reason, subject: r.subject || null, paragraphs: r.paragraphs, sources: r.sources || [] } : null;
export function remember(q, result = null, store = globalThis.localStorage) {
    try {
        const all = JSON.parse(store.getItem(RECENT_KEY) || '[]'), prior = all.find(r => r.q === q);
        store.setItem(RECENT_KEY, JSON.stringify([{ q, at: new Date().toISOString(), answer: keepable(result) || prior?.answer || null }, ...all.filter(r => r.q !== q)].slice(0, 3)));
    }
    catch { }
}
const chip = (s, pop = false) => { const name = s.label || s.title || s.id || 'Record'; return `<a class="aj-chip${pop ? ' pop' : ''}" href="${esc(s.href || '#')}" data-link>${glyph(s.kind)}<span>${esc(short(name))}</span></a>`; };
const SECTION = { place: 'Places', person: 'Agents', work: 'Work' };
const WORK_LABEL = { request: 'Ticket', ticket: 'Ticket', mail: 'Mail', note: 'Note', doc: 'Document', game: 'Game run' };
export function rowsFor(q, { recentList = [], suggested = SUGGESTED, places = [], people = [], work = [] } = {}) {
    const t = q.trim();
    const kept = recentList.map((r, i) => ({ key: `recent:${r.q}`, kind: 'recent', label: r.q, right: clock(r.at), open: i }));
    const ideas = suggested.filter(s => !recentList.some(r => r.q.toLowerCase() === s.toLowerCase())).map(s => ({ key: `suggest:${s}`, kind: 'suggest', label: s }));
    const head = (list, label) => list.map((r, i) => ({ ...r, head: i ? '' : label }));
    if (!t)
        return [...head(kept, 'Recent'), ...head(ideas, 'Suggested')];
    const words = t.toLowerCase().split(/\s+/);
    const questions = head([...kept, ...ideas].filter(r => words.every(w => r.label.toLowerCase().includes(w))), 'Questions');
    const found = [
        ...places.slice(0, 4).map(p => ({ key: `place:${p.id}`, kind: 'place', place: p, label: p.name, sub: p.description || '', right: 'Open', href: p.path })),
        ...people.slice(0, 3).map(p => ({ key: `person:${p.id}`, kind: 'person', person: p, label: p.name, sub: p.id === 'JANE' ? 'Assistant' : deskName(p.role), right: 'Chat', href: personHref(p) })),
        ...work.slice(0, 3).map(w => ({ key: `work:${w.href}`, kind: 'work', label: w.title, sub: WORK_LABEL[w.source] || 'Conversation', right: 'Open', href: w.href })),
    ];
    const sections = list => list.map((r, i) => ({ ...r, head: i && list[i - 1].kind === r.kind ? '' : SECTION[r.kind] }));
    const ask = { key: 'ask', kind: 'ask', label: t, right: '⇥' };
    const asksFirst = !found.length || !places.some(p => placeNameMatches(t, p)) && (QUESTION.test(t) || t.split(/\s+/).length > 3);
    if (asksFirst)
        return [ask, ...questions, ...sections(found)];
    return [{ ...found[0], head: 'Top hit' }, ask, ...questions, ...sections(found.slice(1))];
}
const mark = (label, q) => {
    const w = q.trim().split(/\s+/)[0] || '', i = w ? label.toLowerCase().indexOf(w.toLowerCase()) : -1;
    return i < 0 ? esc(label) : `${esc(label.slice(0, i))}<mark>${esc(label.slice(i, i + w.length))}</mark>${esc(label.slice(i + w.length))}`;
};
const tile = r => r.kind === 'place' ? appIcon(r.place.glyph || r.place.parent || r.place.id, { fallback: r.place.icon, size: 'xs', extra: 'aj-icon' })
    : r.kind === 'person' ? (r.person.id === 'JANE' ? `<span class="aj-tile bare">${orbHtml('breathing', 24)}</span>` : `<span class="aj-tile bare">${avatar(r.person)}</span>`)
        : r.kind === 'ask' ? `<span class="aj-tile bare">${orbHtml('breathing', 22)}</span>`
            : `<span class="aj-tile">${r.kind === 'recent' ? G.recent : r.kind === 'suggest' ? G.spark : G.work}</span>`;
const title = (r, q) => r.kind === 'ask' ? `Ask Jane <em>“<span data-q>${esc(r.label)}</span>”</em>` : r.kind === 'place' || r.kind === 'person' ? mark(r.label, q) : esc(r.label);
export const rowHtml = (r, i, q) => `<button type="button" class="aj-row" data-key="${esc(r.key)}" data-i="${i}">${tile(r)}<span class="aj-rt"><b>${title(r, q)}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span><span class="aj-rr">${esc(r.right || '')}</span></button>`;
export const idleHtml = (list = recent(), suggested = SUGGESTED) => listHtml(rowsFor('', { recentList: list, suggested }), '');
function listHtml(rows, q) {
    let n = 0;
    return `<div class="aj-list" role="listbox" aria-label="Ask Jane or go to"><i class="aj-sel k-select-pill" aria-hidden="true"></i>${rows.map((r, i) => `${r.head ? `<div ${rv(n++, 'aj-h')} data-key="h:${esc(r.head)}">${esc(r.head)}</div>` : ''}${rowHtml(r, i, q).replace('class="aj-row"', `class="aj-row aj-rv" style="--i:${n++}"`)}`).join('')}</div>
    <div class="aj-foot aj-keys"><span class="aj-hints"><span><kbd>↑↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>⇥</kbd> ask Jane</span></span>${modelBtn(brainNow())}</div>`;
}
export function clarifyHtml(suggested = SUGGESTED) {
    return `<div class="aj-ans"><p ${rv(0, 'aj-lead')}>Tell me what you’d like to know, and I’ll look it up.</p><p ${rv(1)}>I can answer about agents, tickets, releases, apps and what changed. For example:</p></div>
    <div ${rv(2, 'aj-next')}>${suggested.slice(0, 3).map(q => `<button type="button" data-ask-pick="${esc(q)}">${esc(q)}</button>`).join('')}</div>`;
}
const errorHtml = reason => `<div class="aj-ans"><p ${rv(0, 'aj-lead')}>${esc(reason || 'The answer couldn’t be read.')}</p><p ${rv(1)}>Your question is kept.</p></div>
  <div ${rv(2, 'aj-foot')}><span></span><button type="button" class="aj-ghost" data-ask-retry>${G.retry}Try again</button></div>`;
const modelBtn = brain => brain?.model ? `<button type="button" class="aj-model-btn" data-ask-model aria-haspopup="menu" aria-expanded="false">${modelLine(brain)}</button>` : '';
export function companyAnswerHtml(result, { past = false } = {}) {
    if (!result)
        return '';
    const sources = result.sources || [], byId = new Map(sources.map(s => [s.id, s]));
    if (result.research)
        return `<div class="aj-hand"><span class="aj-tile">${G.check}</span><span><b>Research started</b><small>${esc(result.research.title || 'Its owner has it')}. The answer comes to your Inbox.</small></span></div>`;
    if (result.state === 'waiting')
        return `<div class="aj-status k-status-line"><span class="now">Every answer slot is busy. I’ll ask again in a minute.</span></div>`;
    if (result.state === 'error')
        return errorHtml(result.reason);
    const paras = result.paragraphs || [], limited = ['limited', 'needs-research'].includes(result.state) && !result.saved;
    const body = paras.map((p, i) => `<p ${past ? `class="${i ? '' : 'aj-lead'}"` : rv(i, i ? '' : 'aj-lead')}>${esc(p.text)}${(p.citations || []).map(id => byId.get(id)).filter((s, k, all) => s && all.findIndex(o => o?.title === s.title) === k).map(s => chip(s)).join('')}</p>`).join('');
    const lead = paras.length ? '' : `<p ${rv(0, 'aj-lead')}>I couldn’t establish that from the records.</p>`;
    if (past)
        return `<div class="aj-ans">${body}</div>`;
    const n = paras.length + 1, owner = result.handoff?.owner;
    const why = limited && result.reason ? `<p ${rv(n)}>${esc(result.reason)}</p>` : '';
    const hand = limited ? `<div ${rv(n + 1, 'aj-hand')}><span class="aj-tile">${G.person}</span><span><b>Hand it to ${esc(owner?.name || 'the area’s owner')} to research</b><small>${esc(result.handoff?.project ? `${result.handoff.project} · ` : '')}the answer comes to your Inbox</small></span>
      <button type="button" class="aj-primary" data-ask-handoff>Start research</button></div><p class="aj-note" role="status" data-handoff-status></p>` : '';
    const next = (result.suggestions || []).length ? `<div ${rv(n + 2, 'aj-next')}>${result.suggestions.slice(0, 3).map(s => `<button type="button" data-ask-follow="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : '';
    const facts = [when(result.at || result.checkedAt) && `Checked ${when(result.at || result.checkedAt)}`, sources.length && `${sources.length} ${sources.length === 1 ? 'record' : 'records'}`].filter(Boolean).join(' · ');
    const again = result.saved && result.question ? `<button type="button" class="aj-ghost" data-ask-pick="${esc(result.question)}">${G.retry}Ask again</button>` : '';
    const carry = result.openInJane && !result.saved ? `<button type="button" class="aj-ghost" data-ask-carry>${G.open}Open in Jane</button>` : '';
    const follow = result.saved ? '' : `<form ${rv(n + 3, 'aj-follow')} data-ask-followform><input placeholder="Ask a follow-up" aria-label="Ask a follow-up" enterkeyhint="send" autocomplete="off" maxlength="1000"><button type="submit" class="aj-key" aria-label="Ask">${G.up}</button></form>`;
    return `<div class="aj-ans">${lead}${body}${why}</div>${hand}${next}${follow}<div ${rv(n + 4, 'aj-foot')}><span>${esc(facts)}</span>${again}${carry}${modelBtn(result.brain)}</div>`;
}
export function streamHtml(text, cites = new Map(), done = false, from = Infinity) {
    let at = 0;
    const parts = String(text).split(/\n{2,}/).filter(Boolean);
    const html = parts.map((p, i) => {
        const start = String(text).indexOf(p, at);
        at = start + p.length;
        const out = p.split(/(\[\d{1,2}\])/).map((seg, j, all) => {
            const off = start + all.slice(0, j).join('').length, fresh = off + seg.length > from;
            const m = /^\[(\d{1,2})\]$/.exec(seg);
            if (m)
                return cites.has(+m[1]) ? chip(cites.get(+m[1]), fresh) : '';
            if (!fresh)
                return esc(seg);
            const cut = Math.max(0, from - off);
            return esc(seg.slice(0, cut)) + seg.slice(cut).split(/(\s+)/).map(w => !w || /^\s+$/.test(w) ? w : `<span class="aj-w">${esc(w)}</span>`).join('');
        }).join('');
        return `<p class="${i ? '' : 'aj-lead'}">${out}${!done && i === parts.length - 1 ? '<span class="aj-tcaret" aria-hidden="true"></span>' : ''}</p>`;
    }).join('');
    return `<div class="aj-ans" aria-busy="${!done}">${html || '<p class="aj-lead"><span class="aj-tcaret" aria-hidden="true"></span></p>'}</div>`;
}
async function stream(question, requestId, on, signal, followUpOf = null, brain = null, subject = null) {
    let res;
    try {
        res = await fetch('/api/company/ask/stream', { method: 'POST', headers: { 'X-KaushOS': '1', 'content-type': 'application/json', accept: 'text/event-stream' }, body: JSON.stringify({ question, requestId, subject, ...(followUpOf ? { followUpOf } : {}), ...(brain ? { model: brain.model, effort: brain.effort } : {}) }), signal });
    }
    catch (e) {
        if (e.name === 'AbortError')
            throw e;
        return null;
    }
    if (!res.ok) {
        if ([404, 405, 501].includes(res.status))
            return null;
        const error = await res.json().catch(() => ({}));
        return { state: 'error', reason: error.error || 'The answer could not be loaded. Try again.' };
    }
    if (!/event-stream/.test(res.headers.get('content-type') || ''))
        return null;
    const reader = res.body.getReader(), dec = new TextDecoder();
    let buf = '', final = null;
    for (;;) {
        const { value, done } = await reader.read();
        if (done)
            break;
        buf += dec.decode(value, { stream: true });
        let cut;
        while ((cut = buf.indexOf('\n\n')) >= 0) {
            const block = buf.slice(0, cut);
            buf = buf.slice(cut + 2);
            const type = /^event: ?(.*)$/m.exec(block)?.[1]?.trim() || 'message', data = block.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n');
            let payload;
            try {
                payload = JSON.parse(data);
            }
            catch {
                continue;
            }
            if (type === 'done')
                final = payload;
            else
                on(type, payload);
        }
    }
    return final || { state: 'error', reason: 'The answer stopped before it finished.' };
}
export function openCompanyAsk(trigger, modal = openAskDialog(trigger)) {
    if (!modal?.open)
        return;
    const phone = modal.phone;
    let closed = false, ctrl = null, retry = 0, tick = 0, view = { kind: modal.input.value ? 'search' : 'idle' }, sel = 0, rows = [], turns = [], work = { q: '', items: [] }, workTimer = 0;
    let page = currentJaneSubject(), subjectRemoved = false, chainSubject = page?.subject || null;
    let offSubject = () => { };
    const restore = () => {
        if (closed)
            return;
        closed = true;
        ctrl?.abort();
        clearTimeout(retry);
        clearInterval(tick);
        clearTimeout(workTimer);
        offSubject();
        removeEventListener('keydown', key, true);
    };
    modal.onClose(restore);
    modal.onCancel(() => {
        if (modal.el.querySelector('.aj-menu')) {
            modal.el.querySelector('.aj-menu').remove();
            return true;
        }
        return stepBack();
    });
    const root = modal.el, card = root.querySelector('.aj-card'), form = root.querySelector('.aj-bar'), input = form.querySelector('input');
    const body = root.querySelector('.aj-body'), sheet = root.querySelector('[data-ask-sheet]'), right = root.querySelector('[data-ask-right]'), orb = root.querySelector('[data-ask-orb]');
    sheet.addEventListener('animationend', e => e.target.classList.remove('aj-rv', 'pop', 'aj-w'));
    if (!company.people)
        loadPeople().then(() => { if (view.kind === 'search')
            paintList(); }).catch(() => { });
    const busy = () => ['thinking', 'streaming'].includes(view.kind);
    const merged = () => !['idle', 'search'].includes(view.kind);
    const morph = fill => {
        const h0 = body.getBoundingClientRect().height;
        fill();
        const h1 = sheet.getBoundingClientRect().height;
        if (!h0 || Math.abs(h1 - h0) < 1 || matchMedia('(prefers-reduced-motion: reduce)').matches)
            return;
        body.style.height = `${h0}px`;
        body.getBoundingClientRect();
        body.style.height = `${h1}px`;
        clearTimeout(body._t);
        body._t = setTimeout(() => { body.style.height = ''; }, 380);
    };
    const paintBar = () => {
        if (closed)
            return;
        const holder = root.querySelector('[data-ask-subject]');
        const subject = merged() ? chainSubject : page?.subject;
        const label = merged() ? chainSubject?.label || page?.label : page?.label;
        holder.hidden = !subject;
        holder.innerHTML = subject ? `<span class="k-pill sm"><span>About ${esc(label || 'this page')}</span></span><button type="button" class="k-icon-btn muted" data-ask-unscoped aria-label="Remove page context" ${busy() ? 'disabled' : ''}>${svg('<path d="m7 7 10 10M17 7 7 17"/>')}</button>` : '';
        orb.dataset.orb = { search: 'listening', thinking: 'working', streaming: 'composing', error: 'shaping' }[view.kind] || 'breathing';
        card.classList.toggle('merged', merged());
        form.classList.toggle('k-working', busy());
        card.classList.toggle('empty', view.kind === 'search' && !rows.length);
        input.readOnly = merged();
        const r = busy() ? 'busy' : merged() ? 'new' : input.value ? 'typing' : 'empty';
        if (right.dataset.r !== r) {
            right.dataset.r = r;
            right.innerHTML = r === 'busy' ? `<span class="aj-time" data-ask-time>0.0 s</span><button type="button" class="aj-key" data-ask-stop aria-label="Stop">${G.stop}</button>`
                : r === 'new' ? `<button type="button" class="aj-key" data-ask-new aria-label="New question">${G.plus}</button>` : r === 'empty' && !phone ? '<kbd>esc</kbd>' : '';
        }
    };
    const sources = q => {
        const t = q.trim().toLowerCase();
        const people = t ? (company.people || []).filter(p => p.status !== 'retired' && [p.name, p.id === 'JANE' ? 'jane assistant' : deskName(p.role)].some(s => String(s || '').toLowerCase().split(/\s+/).some(w => w.startsWith(t.split(/\s+/)[0])))) : [];
        return { recentList: recent(), places: t ? findPlaces(t) : [], people, work: work.q === q.trim() ? work.items : [] };
    };
    const paintList = () => {
        const q = input.value;
        rows = rowsFor(q, sources(q));
        let list = sheet.querySelector(':scope > .aj-list');
        if (!list) {
            morph(() => { sheet.innerHTML = listHtml(rows, q); });
            list = sheet.querySelector('.aj-list');
        }
        else
            morph(() => syncList(list, q));
        paintBar();
        placePill(list);
    };
    const syncList = (list, q) => {
        const have = new Map([...list.querySelectorAll(':scope > [data-key]')].map(n => [n.dataset.key, n]));
        let prev = list.querySelector('.aj-sel'), n = 0;
        const keep = new Set(), put = (key, make, update) => {
            let node = have.get(key);
            if (node)
                update?.(node);
            else {
                const t = document.createElement('template');
                t.innerHTML = make().trim();
                node = t.content.firstElementChild;
                node.classList.add('aj-rv');
                node.style.setProperty('--i', n);
            }
            keep.add(key);
            n++;
            if (prev.nextElementSibling !== node)
                prev.after(node);
            prev = node;
        };
        rows.forEach((r, i) => {
            if (r.head)
                put(`h:${r.head}`, () => `<div class="aj-h" data-key="h:${esc(r.head)}">${esc(r.head)}</div>`);
            put(r.key, () => rowHtml(r, i, q), node => {
                node.dataset.i = i;
                if (r.kind === 'ask') {
                    const span = node.querySelector('[data-q]');
                    if (span.textContent !== r.label)
                        span.textContent = r.label;
                    return;
                }
                const b = node.querySelector('b'), want = title(r, q);
                if (b.innerHTML !== want)
                    b.innerHTML = want;
            });
        });
        for (const [k, node] of have)
            if (!keep.has(k))
                node.remove();
    };
    const placePill = (list = sheet.querySelector('.aj-list')) => {
        if (!list)
            return;
        sel = Math.min(sel, Math.max(0, rows.length - 1));
        const pill = list.querySelector('.aj-sel'), row = list.querySelector(`.aj-row[data-i="${sel}"]`);
        for (const r of list.querySelectorAll('.aj-row'))
            r.classList.toggle('sel', r === row);
        if (!row) {
            glide(pill, null);
            return;
        }
        glide(pill, row);
        const top = row.offsetTop, bottom = top + row.offsetHeight;
        if (top < sheet.scrollTop)
            sheet.scrollTop = top - 8;
        else if (bottom > sheet.scrollTop + sheet.clientHeight)
            sheet.scrollTop = bottom - sheet.clientHeight + 8;
    };
    const findWork = () => {
        clearTimeout(workTimer);
        const q = input.value.trim();
        if (q.length < 3 || QUESTION.test(q)) {
            work = { q, items: [] };
            return;
        }
        workTimer = setTimeout(async () => {
            try {
                const d = await api('GET', '/api/company/search?q=' + encodeURIComponent(q));
                if (closed || input.value.trim() !== q || view.kind !== 'search')
                    return;
                work = { q, items: (d.items || []).filter(w => w.href && w.title) };
                paintList();
            }
            catch { }
        }, 260);
    };
    const toSearch = () => { clearTimeout(retry); page = subjectRemoved ? null : currentJaneSubject(); chainSubject = page?.subject || null; view = { kind: input.value ? 'search' : 'idle' }; sel = 0; turns = []; paintList(); };
    const stepBack = () => {
        if (merged()) {
            ctrl?.abort();
            clearInterval(tick);
            toSearch();
            input.focus();
            input.select();
            return true;
        }
        if (input.value) {
            input.value = '';
            toSearch();
            return true;
        }
        return false;
    };
    const close = () => modal.close();
    const go = href => { if (!href)
        return; navigate(href); };
    const activate = (i = sel) => {
        const r = rows[i];
        if (!r || r.kind === 'ask')
            return ask(input.value.trim());
        if (r.kind === 'recent')
            return reread(r.open);
        if (r.kind === 'suggest')
            return ask(r.label);
        return go(r.href);
    };
    const reread = i => {
        const r = recent()[i];
        if (!r)
            return;
        input.value = r.q;
        if (!r.answer) {
            toSearch();
            input.focus();
            return;
        }
        chainSubject = r.answer.subject || null;
        show({ kind: 'answered', result: { ...r.answer, question: r.q, saved: true } });
    };
    const pastHtml = () => turns.map(t => `${t.q ? `<div class="aj-turn">${esc(t.q)}</div>` : ''}${companyAnswerHtml(t.result, { past: true })}`).join('');
    const show = next => {
        view = next;
        paintBar();
        const out = view.kind === 'clarify' ? clarifyHtml()
            : view.kind === 'thinking' ? `<div class="aj-status k-status-line"><span class="now">${esc(view.status || 'Reading the company')}</span></div><div class="aj-reading" data-ask-reading></div>`
                : view.kind === 'error' ? errorHtml(view.result?.reason) : companyAnswerHtml(view.result);
        morph(() => { sheet.innerHTML = `${pastHtml()}${view.followQ ? `<div class="aj-turn">${esc(view.followQ)}</div>` : ''}${out}`; });
        if (turns.length)
            sheet.scrollTop = sheet.scrollHeight;
    };
    const status = label => statusLine(sheet.querySelector('.aj-status'), label);
    let shown = 0;
    const streamPaint = (text, cites) => {
        const prev = sheet.querySelector('.aj-ans[aria-busy]');
        const html = streamHtml(text, cites, false, shown);
        if (!prev)
            morph(() => { sheet.querySelector('.aj-status')?.remove(); sheet.querySelector('.aj-reading')?.remove(); sheet.insertAdjacentHTML('beforeend', html); });
        else
            morph(() => { prev.outerHTML = html; });
        shown = text.length;
        if (sheet.scrollHeight - sheet.scrollTop - sheet.clientHeight < 80)
            sheet.scrollTop = sheet.scrollHeight;
    };
    let actionPending = false;
    async function ask(question, { follow = false } = {}) {
        question = String(question || '').trim();
        if (!question || busy() || actionPending) {
            input.focus();
            return;
        }
        actionPending = true;
        try {
            if ((await handleJaneAction(question, { source: 'ask', onMatched: close })).handled)
                return;
        }
        catch (error) {
            return show({ kind: 'error', result: { reason: error.message } });
        }
        finally {
            actionPending = false;
        }
        if (!follow) {
            input.value = question;
            turns = [];
        }
        if (vague(question) && !follow && !chainSubject)
            return show({ kind: 'clarify' });
        ctrl?.abort();
        ctrl = new AbortController();
        clearTimeout(retry);
        const prior = view.result;
        const followUpOf = follow && prior && !prior.saved ? prior.requestId : null;
        if (follow && prior)
            turns.push({ q: view.followQ || '', result: prior });
        const subject = structuredClone(chainSubject), requestId = crypto.randomUUID(), signal = ctrl.signal;
        const t0 = performance.now();
        shown = 0;
        show({ kind: 'thinking', status: 'Reading the company', followQ: follow ? question : '' });
        clearInterval(tick);
        tick = setInterval(() => { const el = root.querySelector('[data-ask-time]'); if (el)
            el.textContent = `${((performance.now() - t0) / 1000).toFixed(1)} s`; }, 100);
        const slow = setTimeout(() => { if (view.kind === 'thinking')
            status('Still reading. Big questions take up to a minute.'); }, 9000);
        try {
            const cites = new Map();
            let text = '';
            const streamed = await stream(question, requestId, (type, e) => {
                if (closed || signal.aborted)
                    return;
                if (type === 'progress' && view.kind === 'thinking')
                    status(e.label);
                if (type === 'cite') {
                    cites.set(e.n, e);
                    if (view.kind === 'thinking')
                        sheet.querySelector('[data-ask-reading]')?.insertAdjacentHTML('beforeend', chip(e, true));
                }
                if (type === 'token') {
                    text += e.text;
                    if (view.kind !== 'streaming') {
                        view = { ...view, kind: 'streaming' };
                        paintBar();
                    }
                    streamPaint(text, cites);
                }
            }, signal, followUpOf, picked(), subject);
            let result = streamed;
            if (!result) {
                const pick = picked();
                result = await api('POST', '/api/company/ask', { question, requestId, subject, ...(followUpOf ? { followUpOf } : {}), ...(pick ? { model: pick.model, effort: pick.effort } : {}) });
                while (result.state === 'answering') {
                    await new Promise(r => setTimeout(r, 900));
                    if (signal.aborted || closed)
                        return;
                    result = await api('GET', '/api/company/ask/' + encodeURIComponent(requestId));
                }
            }
            else if (text && !result.paragraphs) {
                result = { ...result, paragraphs: text.split(/\n{2,}/).filter(Boolean).map(t => ({ text: t.replace(/\s*\[\d{1,2}\]/g, '').replace(/\*\*/g, ''), citations: [...t.matchAll(/\[(\d{1,2})\]/g)].map(m => cites.get(+m[1])?.id).filter(Boolean) })), sources: [...cites.values()] };
            }
            if (signal.aborted || closed)
                return;
            clearInterval(tick);
            if (result.state === 'clarify')
                return show({ kind: 'answered', result: { ...result, paragraphs: [{ text: result.reason || 'Which record do you mean?', citations: [] }], sources: [] } });
            chainSubject = result.subject === undefined ? subject : result.subject;
            if (result.state === 'waiting')
                retry = setTimeout(() => ask(question, { follow }), Math.max(60000, result.retryAfterMs || 0));
            if (!follow)
                remember(question, result);
            const done = { ...result, question, requestId: result.requestId || requestId };
            if (sheet.querySelector('.aj-ans[aria-busy]') && result.state !== 'error') {
                view = { kind: 'answered', result: done, followQ: view.followQ };
                paintBar();
                morph(() => {
                    sheet.innerHTML = `${pastHtml()}${view.followQ ? `<div class="aj-turn">${esc(view.followQ)}</div>` : ''}${companyAnswerHtml(done)}`;
                    for (const p of sheet.querySelectorAll('.aj-ans:last-of-type .aj-rv'))
                        p.classList.remove('aj-rv');
                });
            }
            else
                show({ kind: result.state === 'error' ? 'error' : 'answered', result: done, followQ: view.followQ });
        }
        catch (e) {
            clearInterval(tick);
            if (e.name === 'AbortError' || closed)
                return;
            show({ kind: 'error', result: { state: 'error', reason: navigator.onLine === false ? 'You’re offline, so I can’t reach the company records.' : 'I can’t reach the company records right now.' } });
        }
        finally {
            clearTimeout(slow);
        }
    }
    form.addEventListener('submit', e => { e.preventDefault(); if (!merged())
        activate(); });
    input.addEventListener('input', () => { if (merged())
        return; view = { kind: input.value ? 'search' : 'idle' }; sel = 0; paintList(); findWork(); });
    function key(e) {
        if (closed)
            return;
        if (document.activeElement !== input || merged())
            return;
        if (e.key === 'Tab' && input.value.trim()) {
            e.preventDefault();
            ask(input.value.trim());
            return;
        }
        if (!['ArrowDown', 'ArrowUp'].includes(e.key) || !rows.length)
            return;
        e.preventDefault();
        sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
        placePill();
    }
    addEventListener('keydown', key, true);
    root.addEventListener('submit', e => {
        const f = e.target.closest('[data-ask-followform]');
        if (!f)
            return;
        e.preventDefault();
        const q = f.querySelector('input').value.trim();
        if (q)
            ask(q, { follow: true });
    });
    let models = null;
    const brainList = () => models ||= api('GET', '/api/company/controls/models').then(d => {
        const all = (d.providers || []).flatMap(p => (p.catalog || []).map(m => ({ provider: p.id, ...m })));
        const sol = all.find(m => m.provider === 'codex' && /sol/i.test(`${m.id} ${m.name}`));
        const ver = id => String(id).replace(/^claude-fable-?/, '').split('-').map(Number);
        const fable = all.filter(m => m.provider === 'claudeAgent' && /^claude-fable-\d/.test(m.id))
            .sort((a, b) => { const x = ver(a.id), y = ver(b.id); for (let i = 0; i < Math.max(x.length, y.length); i++)
            if ((x[i] || 0) !== (y[i] || 0))
                return (y[i] || 0) - (x[i] || 0); return 0; })[0];
        return [...all.filter(m => m.provider === 'claudeAgent' && m.id === 'claude-opus-5-5'), ...(fable ? [fable] : []), ...(sol ? [sol] : [])];
    }).catch(() => { models = null; return []; });
    const shortName = m => String(m.name || m.id).replace(/^Claude\s+/i, '');
    const LEVELS = { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra', max: 'Max' };
    const levels = m => (m?.efforts || []).filter(f => LEVELS[f.id]);
    const keep = next => {
        try {
            const same = next.model === ASK_DEFAULT.model && next.effort === ASK_DEFAULT.effort;
            if (same)
                localStorage.removeItem(CHOICE_KEY);
            else
                localStorage.setItem(CHOICE_KEY, JSON.stringify(next));
        }
        catch { }
    };
    const closeMenu = () => { card.querySelector('.aj-menu')?.remove(); for (const b of root.querySelectorAll('[data-ask-model]'))
        b.setAttribute('aria-expanded', 'false'); };
    const brainMenu = async (btn) => {
        if (card.querySelector('.aj-menu'))
            return closeMenu();
        const list = await brainList();
        if (closed)
            return;
        const menu = document.createElement('div');
        menu.className = 'aj-menu';
        menu.setAttribute('role', 'menu');
        menu.setAttribute('aria-label', 'Jane answers with');
        const paintMenu = () => {
            const now = brainNow(), sel = list.find(m => m.id === now.model);
            menu.innerHTML = list.length ? `<h4>Jane answers with</h4>${list.map(m => `<button type="button" class="aj-m" role="menuitemradio" aria-checked="${m.id === now.model}" data-brain="${esc(m.id)}"><span>${esc(shortName(m))}</span>${m.id === ASK_DEFAULT.model ? '<small>default</small>' : ''}</button>`).join('')}
        ${levels(sel).length ? `<h4>Thinking</h4><div class="aj-effort" role="group" aria-label="Thinking">${levels(sel).map(f => `<button type="button" data-effort="${esc(f.id)}" aria-pressed="${f.id === now.effort}" aria-label="${esc(f.name)}">${LEVELS[f.id]}</button>`).join('')}</div>` : ''}
        <p>For your next questions, on this device.${picked() ? ' <button type="button" class="aj-reset" data-brain-reset>Back to the default</button>' : ''}</p>` : '<p>The models couldn’t load. Try again in a moment.</p>';
        };
        paintMenu();
        card.append(menu);
        const r = btn.getBoundingClientRect(), c = card.getBoundingClientRect();
        menu.style.right = `${Math.max(0, c.right - r.right)}px`;
        if (r.bottom + menu.offsetHeight + 12 < innerHeight)
            menu.style.top = `${r.bottom - c.top + 6}px`;
        else
            menu.style.bottom = `${c.bottom - r.top + 6}px`;
        btn.setAttribute('aria-expanded', 'true');
        menu.addEventListener('click', e => {
            e.stopPropagation();
            const now = brainNow(), mb = e.target.closest('[data-brain]'), fb = e.target.closest('[data-effort]');
            if (mb) {
                const m = list.find(x => x.id === mb.dataset.brain), f = levels(m).find(x => x.id === now.effort) || levels(m).find(x => x.id === 'medium') || levels(m)[0];
                keep({ model: m.id, label: shortName(m), effort: f?.id || '' });
            }
            if (fb)
                keep({ ...now, effort: fb.dataset.effort });
            if (e.target.closest('[data-brain-reset]'))
                keep(ASK_DEFAULT);
            paintMenu();
            const foot = sheet.querySelector('.aj-keys [data-ask-model]');
            if (foot) {
                foot.outerHTML = modelBtn(brainNow());
                sheet.querySelector('.aj-keys [data-ask-model]')?.setAttribute('aria-expanded', 'true');
            }
        });
    };
    root.addEventListener('click', async (e) => {
        if (e.target.closest('[data-ask-unscoped]') && !busy()) {
            subjectRemoved = true;
            page = null;
            chainSubject = null;
            toSearch();
            input.focus();
            return;
        }
        if (!e.target.closest('.aj-menu') && !e.target.closest('[data-ask-model]'))
            closeMenu();
        const modelKey = e.target.closest('[data-ask-model]');
        if (modelKey)
            return brainMenu(modelKey);
        const row = e.target.closest('.aj-row');
        if (row)
            return activate(+row.dataset.i);
        const followUp = e.target.closest('[data-ask-follow]');
        if (followUp)
            return ask(followUp.dataset.askFollow, { follow: true });
        const pick = e.target.closest('[data-ask-pick]');
        if (pick)
            return ask(pick.dataset.askPick);
        if (e.target.closest('[data-ask-new]')) {
            input.value = '';
            stepBack();
            input.focus();
            return;
        }
        if (e.target.closest('[data-ask-stop]')) {
            ctrl?.abort();
            clearInterval(tick);
            stepBack();
            input.focus();
            return;
        }
        if (e.target.closest('[data-ask-retry]'))
            return ask(input.value.trim() || view.result?.question);
        const carry = e.target.closest('[data-ask-carry]');
        if (carry) {
            carry.disabled = true;
            const label = carry.innerHTML;
            carry.textContent = 'Opening…';
            try {
                const r = await api('POST', '/api/company/ask/open-in-jane', { requestId: view.result?.requestId });
                if (closed)
                    return;
                go(r.href);
            }
            catch (err) {
                carry.disabled = false;
                carry.innerHTML = label;
                carry.insertAdjacentHTML('afterend', `<span class="aj-carry-note" role="status">${esc(err?.message || 'Jane couldn’t open it. Try again.')}</span>`);
            }
            return;
        }
        const hand = e.target.closest('[data-ask-handoff]');
        if (hand) {
            const result = view.result, note = sheet.querySelector('[data-handoff-status]');
            hand.disabled = true;
            if (note)
                note.textContent = 'Starting research…';
            try {
                result.research = await api('POST', '/api/company/ask/handoff', { requestId: result.requestId, confirm: true });
                if (view.result === result)
                    show(view);
            }
            catch {
                hand.disabled = false;
                if (note)
                    note.textContent = 'Research couldn’t be started. Try again.';
            }
            return;
        }
        if (e.target.closest('a[data-link]'))
            close();
    });
    offSubject = onJaneSubjectChanged(() => { if (!closed && !merged() && !subjectRemoved) {
        page = currentJaneSubject();
        chainSubject = page?.subject || null;
        paintBar();
    } });
    paintList();
    if (input.value)
        findWork();
    modal.ready();
}
