import { api, companyTap, onCompanyTaps } from './api.js';
import { tapTicket } from './company-tap-device.js';
import { provideJaneSubject, refreshJaneSubject } from './jane-page-subject.js';
import { avatar, esc, fmtDay, fmtTime, ICONS, sheet, toast, workedTag } from './ui.js';
import { liveRefresh } from './live.js';
import { bindRate, rateHtml, rating } from './rate.js';
import { autoLoad, listEnd } from './auto-load.js';
import { glyph } from './app-icons.js';
import { captureList } from './motion.js';
import { stableHTML } from './stable-html.js';
import { pcMark } from './client-act.js';
import { mountShips } from './company-release-status.js';
import { pickMenu } from './pick-menu.js';
import { shipmentModelTag, shipmentModelName, shipmentModelChoices, shipmentModelOrder } from './shipment-model.js';
import { navigate } from './router.js';
import { intakeHtml, causeReportsHtml } from './work-intake.js';
import { shipmentText } from './shipment-text.js';
import { md } from './md.js';
import { createWorkPages } from './work-pages.js';
import { plainTitle } from './company-board.js';
export const WORK = '/apps/company/work';
export const AREA_ICON = { Jane: ICONS.mic, App: ICONS.apps, Games: ICONS.games, PC: ICONS.pc, Company: ICONS.company };
const STAGES = [['needs', 'Needs you', 'needs'], ['line', 'Next', ''], ['working', 'Building', 'live'], ['shipped', 'Shipped<span class="k-flow-more"> today</span>', 'done']];
const steerable = (t) => ['next', 'queued', 'started'].includes(t.state);
const memory = { data: null, stage: '', f: { who: '', area: '', status: '', time: '', model: '' }, sort: 'recent', q: '', searchIds: null, searchStatus: '', shown: 0, scroll: 0, detail: new Map(), comments: new Map(), openDays: null, dayShown: new Map(), replyTo: new Map(), tview: new Map(), idea: '', ideaError: '', ideaSending: false };
memory.intake = { open: false, loading: false, data: null, error: '', filers: new Set(), shown: new Map() };
memory.causesOpen = new Set();
memory.proofOpen = new Set();
memory.causesShown = new Map();
const page = () => (document.body.classList.contains('ph') ? 3 : 8);
const lineCount = () => (document.body.classList.contains('ph') ? 3 : 10);
const dayRows = () => (memory.stage === 'shipped' || !document.body.classList.contains('ph') ? 20 : 5);
const dayPics = () => (memory.stage === 'shipped' || !document.body.classList.contains('ph') ? 10 : 4);
const shot = (src) => `/api/shots?f=${encodeURIComponent(src)}`;
const when = (iso) => { if (!iso)
    return ''; const d = fmtDay(iso); return `${d === 'Today' ? '' : `${d === 'Yesterday' ? 'yesterday' : d} `}${fmtTime(iso)}`; };
const first = (p) => String(p?.name || '').split(' ')[0];
export function fromHtml(s = {}) {
    const word = s.kind === 'you' ? 'From you' : s.kind === 'jane' ? 'Via Jane' : s.kind === 'system' ? s.name : s.by?.id === 'S59' ? `From ${first(s.by)}` : `Filed by ${first(s.by) || s.name || 'someone'}`;
    const mark = s.kind === 'you' ? '<span class="k-from-mark you" aria-hidden="true">K</span>' : s.kind === 'jane' ? '<span class="k-orb" data-orb="breathing" aria-hidden="true"><i></i></span>'
        : s.kind === 'system' ? `<span class="k-from-mark sys" aria-hidden="true">${ICONS.settings}</span>` : s.by ? avatar(s.by, { size: 'sm' }) : `<span class="k-from-mark sys" aria-hidden="true">${esc((s.name || '?')[0])}</span>`;
    return `<span class="k-from">${mark}<span>${esc(word)}</span></span>`;
}
const PRI = { urgent: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.2 2.5 5 13.6h5.6L9.8 21.5 18 10.4h-5.6z"/></svg>',
    low: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 10 6 6 6-6"/></svg>' };
export const priHtml = (t) => (PRI[t.level] ? `<span class="k-pri ${esc(t.level)}" role="img" aria-label="${t.level === 'urgent' ? 'Urgent' : 'Low priority'}">${PRI[t.level]}</span>` : '');
const slot = (rest, acts) => `<span class="k-slot"><span class="k-slot-rest">${rest}</span><span class="k-slot-acts">${acts}</span></span>`;
const FILTER_KEY = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>';
const fromShort = (s) => s.kind === 'you' ? 'from you' : s.kind === 'jane' ? 'via Jane' : s.kind === 'system' ? `by ${s.name.replace(/^The /, 'the ')}` : `filed by ${s.name}`;
const CLOSED_STATES = ['shipped', 'sentback', 'cancelled', 'parked'];
const CARD_TONE = (p) => (CLOSED_STATES.slice(0, 2).includes(p.state) ? 'ok' : p.state === 'needs' ? 'warn' : ['working', 'started'].includes(p.state) ? 'work' : 'line');
const tidy = (s) => String(s || '').replace(/^S\d+(?:\s*\([^)]*\))?(?:\s+\d{1,2}-\d{1,2})?(?:\s+\d{1,2}:\d{2}Z?)?\s*:\s*/, '').replace(/\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/gi, '').replace(/\((?:release )?healthy\)/gi, '').replace(/\((?:\s|[,;:·]|in|at|on|commit|release)*\)/gi, '')
    .replace(/\s+([:;,.])/g, '$1').replace(/([:;,])(?:\s*[:;,])+/g, '$1').replace(/\s+/g, ' ').replace(/^[\s:;,.·-]+/, '').trim();
const waitWord = (w) => (/usage limit|subscription sharing/i.test(w) ? 'Waiting for the usage limit to reset' : /stream disconnected|thread stopped/i.test(w) ? 'Its chat stopped; it restarts on its own'
    : /waiting on (\S+)/i.test(w) ? `Waiting on ${w.match(/waiting on (\S+)/i)[1].replace(/[.,;:]$/, '')}` : '');
const livePartsOf = (t) => (t.parts || []).filter((p) => !['cancelled', 'parked', 'planning'].includes(p.state));
const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
function nowLine(t) {
    const who = first(t.owner) || 'Its owner';
    if (t.state === 'waiting')
        return t.line;
    if (t.state === 'working')
        return `${who} is building it now`;
    if (t.state === 'shipping')
        return 'Built, waiting to ship';
    if (t.state === 'queued')
        return 'Waiting for an owner';
    if (t.priority === 'next' && t.state !== 'working')
        return t.elsewhere ? `First in line · ${who} finishes “${t.elsewhere.title}” first` : `First in line · ${who} starts it next`;
    const w = waitWord(t.waiting || '');
    if (w)
        return w;
    if (t.linePlace > 1)
        return `Next for ${who} (${ordinal(t.linePlace)} in line)`;
    if (t.elsewhere)
        return `${t.state === 'started' ? 'Paused' : 'Up next'} · ${who} is on “${t.elsewhere.title}”`;
    if (t.state === 'started')
        return `Paused${t.ownerNoteAt ? ` · last update ${when(t.ownerNoteAt)}` : ''}`;
    return `${who} picks it up next`;
}
function progressHtml(t) {
    const parts = livePartsOf(t);
    if (!parts.length)
        return '';
    const done = parts.filter((p) => CLOSED_STATES.slice(0, 2).includes(p.state)).length;
    const now = parts.find((p) => p.state === 'working') || parts.find((p) => p.state === 'needs') || parts.find((p) => !CLOSED_STATES.includes(p.state));
    const doing = !now ? '' : now.state === 'working' ? 'building' : now.state === 'needs' ? 'waits on you' : 'next';
    return `<span class="k-ticket-progress"><span class="k-ticket-parts" role="img" aria-label="${done} of ${parts.length} parts shipped${t.remaining ? '; ticket still open' : ''}">${parts.map((p) => `<i class="${CARD_TONE(p)}"></i>`).join('')}${t.remaining ? `<i class="${CARD_TONE(t)}" role="img" aria-label="Ticket still open"></i>` : ''}</span>
      <span class="k-ticket-now"><b>${done} of ${parts.length} ${t.remaining ? 'parts shipped' : 'shipped'}</b>${t.remaining ? ' · Still open' : now ? ` · ${doing} “${esc(now.title)}”${now.owner && now.state !== 'needs' ? ` (${esc(first(now.owner))})` : ''}` : ''}</span>${t.remaining ? `<span class="k-ticket-remaining">${esc(tidy(t.remaining))}</span>` : ''}</span>`;
}
function bodyHtml(t) {
    if (t.state === 'needs')
        return `<span class="k-ticket-line k-ticket-ask">${esc(t.line)}</span>`;
    if (t.state === 'planning')
        return `<span class="k-ticket-line k-ticket-ask">${esc(tidy(t.before) || t.line)}</span>`;
    if (CLOSED_STATES.includes(t.state))
        return `<span class="k-ticket-line">${esc(t.line)}</span>`;
    const parts = progressHtml(t);
    const now = `<span class="k-ticket-now">${t.owner ? avatar(t.owner, { size: 'sm' }) : ''}<span>${esc(nowLine(t))}${t.workingSince ? ` · ${workedTag(t.workingSince)}` : ''}</span></span>`;
    if (parts)
        return t.state === 'working' ? `${now}${parts}` : parts;
    return now;
}
const built = (ms) => { const m = Math.round(ms / 60000); return m < 1 ? '' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
function act(t) {
    const chat = t.owner && ['working', 'started', 'waiting'].includes(t.state) ? `<a class="k-icon-btn sm" href="/apps/company/${esc(t.owner.id)}" data-link aria-label="Open ${esc(first(t.owner))}’s chat">${ICONS.chat}</a>` : '';
    if (t.state === 'needs')
        return `<a class="k-btn glass" href="/apps/company/${esc(t.owner?.id || '')}" data-link>Answer</a>`;
    if (t.state === 'planning')
        return `<button type="button" class="k-btn glass" data-act="queue" data-id="${esc(t.id)}">Add to Next</button>`;
    if (t.state === 'shipped' && !t.rating)
        return rateHtml(t);
    if (steerable(t) && t.priority !== 'next')
        return `${chat}<button type="button" class="k-btn glass" data-act="next" data-id="${esc(t.id)}">Do next</button>`;
    return chat;
}
const LEVEL_WORD = { urgent: 'Urgent', low: 'Low priority' };
const levelOrder = (t) => (t.priority === 'next' ? 0 : t.level === 'urgent' ? 1 : t.level === 'low' ? 3 : 2);
const lineSort = (a, b) => levelOrder(a) - levelOrder(b) || (a.linePosition ?? Infinity) - (b.linePosition ?? Infinity) || Date.parse(a.asked) - Date.parse(b.asked);
const pill = (t) => `<span class="k-pill sm ${esc(t.tone)}">${esc(t.label)}${t.workingSince ? ` ${workedTag(t.workingSince)}` : ''}</span>`;
export function cardHtml(t, { pic = false, owner = true } = {}) {
    const cls = t.state === 'working' ? ' live' : t.state === 'needs' ? ' needs' : t.state === 'planning' ? ' plan' : ['cancelled', 'parked'].includes(t.state) ? ' quiet' : t.stage === 'shipped' ? ' done' : '';
    const at = t.movedAt !== undefined ? t.at : t.stage === 'shipped' ? t.liveAt || t.at : t.state === 'cancelled' ? t.cancelled : t.state === 'working' ? t.ownerNoteAt || t.since : t.asked;
    return `<li class="k-ticket${cls}" data-ticket="${esc(t.id)}" data-key="${esc(t.id)}">${pic && t.shots?.length ? `<span class="k-ticket-shot"><img src="${shot(t.shots[0])}" alt="" loading="lazy"></span>` : ''}
    <span class="k-ticket-top">${priHtml(t)}${CLOSED_STATES.includes(t.state) ? pill(t) : ''}${t.shipModel?.model ? shipmentModelTag(t.shipModel) : ''}<span class="k-ticket-area">${AREA_ICON[t.area] || ''}${esc(t.area)}</span><span>${esc(when(at))}</span></span>
    <a class="k-ticket-link k-ticket-title" href="${WORK}/${esc(t.id)}" data-link data-hit44>${esc(plainTitle(t.title))}</a>
    ${bodyHtml(t)}
    ${t.lastShipAt && t.stage !== 'shipped' ? `<span class="k-ticket-line">Last ship ${esc(when(t.lastShipAt))}</span>` : ''}
    <span class="k-ticket-foot">${fromHtml(t.source)}${slot(t.workedMs >= 60000 ? `<span class="k-ticket-time">${ICONS.clock}${built(t.workedMs)}</span>` : '', act(t))}</span></li>`;
}
const waitsFor = (t) => (t.elsewhere && t.state !== 'started' ? `After “${plainTitle(t.elsewhere.title)}”` : nowLine(t));
function lineRowHtml(t, i) {
    return `<li class="k-ticket k-row cw-line-row" data-ticket="${esc(t.id)}" data-key="${esc(t.id)}"><button type="button" class="cw-line-n k-icon-btn" data-grip aria-label="Move “${esc(plainTitle(t.title))}”, number ${i + 1} in line. Drag it, or use the arrow keys."><span>${i + 1}</span>${ICONS.drag}</button>${priHtml(t) || '<span class="k-pri"></span>'}
    <span class="cw-line-main"><a class="k-ticket-link k-ticket-title" href="${WORK}/${esc(t.id)}" data-link data-hit44>${esc(plainTitle(t.title))}</a><span class="cw-line-sub">${fromHtml(t.source)}<i>·</i><span class="k-ticket-area">${AREA_ICON[t.area] || ''}${esc(t.area)}</span><i>·</i><span class="cw-line-why">${esc(waitsFor(t))}</span></span></span>
    <span class="cw-line-end">${slot(`<span class="cw-line-at">${esc(when(t.asked))}</span>`, act(t))}${t.owner ? avatar(t.owner, { size: 'sm' }) : ''}</span></li>`;
}
const SHIP_VIEW = 'kaushos.work.shipped';
const shipView = () => { try {
    return localStorage.getItem(SHIP_VIEW) === 'list' ? 'list' : 'pictures';
}
catch {
    return 'pictures';
} };
function shipRowHtml(t) {
    const th = t.shots?.length ? `<img src="${shot(t.shots[0])}" alt="" loading="lazy">` : AREA_ICON[t.area] || '';
    return `<li class="k-ticket k-row cw-ship-row" data-ticket="${esc(t.id)}" data-key="${esc(t.id)}"><span class="cw-ship-th" aria-hidden="true">${th}</span>
    <span class="cw-line-main"><a class="k-ticket-link k-ticket-title" href="${WORK}/${esc(t.id)}" data-link data-hit44>${esc(plainTitle(t.title))}</a><span class="cw-line-sub">${fromHtml(t.source)}<i>·</i><span class="k-ticket-area">${AREA_ICON[t.area] || ''}${esc(t.area)}</span>${t.workedMs >= 60000 ? `<i>·</i><span>${built(t.workedMs)}</span>` : ''}</span></span>
    <span class="cw-line-end">${t.state === 'sentback' ? pill(t) : ''}${t.shipModel?.model ? shipmentModelTag(t.shipModel) : ''}<span class="cw-line-at">${esc(fmtTime(t.liveAt || t.at))}</span>${t.owner ? avatar(t.owner, { size: 'sm' }) : ''}<span class="k-ticket-acts">${t.stage === 'shipped' && !t.rating ? rateHtml(t) : ''}</span></span></li>`;
}
const shipTileHtml = (t) => `<a class="k-tile cw-ship-tile" href="${WORK}/${esc(t.id)}" data-link data-ticket="${esc(t.id)}" data-key="${esc(t.id)}"><span class="k-tile-prev pic"><img src="${shot(t.shots[0])}" alt="" loading="lazy"></span><span class="k-tile-foot"><span><b>${esc(plainTitle(t.title))}</b><small>${esc([first(t.owner), fmtTime(t.liveAt || t.at)].filter(Boolean).join(' · '))}</small></span></span></a>`;
const TIMES = [['today', 'Today', 1], ['week', 'Past 7 days', 7], ['month', 'Past 30 days', 30]];
const moved = (t) => t.movedAt ?? Math.max(...[t.liveAt, t.at, t.ownerNoteAt, t.since, t.cancelled, t.asked].map((x) => Date.parse(x) || 0));
const within = (t, key) => { const d = TIMES.find(([k]) => k === key)?.[2]; if (!d)
    return true; const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - (d - 1)); return moved(t) >= start.getTime(); };
const dayKey = at => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const match = (t) => {
    const f = memory.f;
    if (f.who && t.owner?.id !== f.who)
        return false;
    if (f.area && (f.area.startsWith('project:') ? t.project !== f.area.slice(8) : t.area !== f.area))
        return false;
    if (f.status && t.state !== f.status)
        return false;
    if (f.time && !within(t, f.time))
        return false;
    if (f.model && t.shipModel?.model !== f.model)
        return false;
    if (!memory.q)
        return true;
    if (memory.data?.paged)
        return true;
    if (memory.data?.compact)
        return !!memory.searchIds?.has(t.id);
    const q = memory.q.toLowerCase();
    return [t.title, t.line, t.before, t.what, t.owner?.name, t.source?.name, t.area, t.label].some((x) => String(x || '').toLowerCase().includes(q));
};
function choices(key) {
    const facets = memory.data?.facets, any = { value: '', label: 'Any' };
    if (facets) {
        if (key === 'model')
            return shipmentModelChoices(facets.models.map(model => ({ model })));
        if (key === 'who') {
            const row = p => ({ value: p.id, label: p.name, mark: avatar(p, { size: 'sm' }), sub: p.open ? `${p.open} open` : `${p.total} done before` });
            return [{ items: [{ ...any, label: 'Anyone' }] }, { label: 'Has open work', items: facets.people.filter(p => p.open).map(row) }, { label: 'Everyone else', items: facets.people.filter(p => !p.open).map(row) }];
        }
        if (key === 'area')
            return [{ items: [{ ...any, label: 'Every area' }] }, { label: 'Area', items: Object.entries(facets.areas).map(([label, n]) => ({ value: label, label, mark: AREA_ICON[label] || '', sub: `${n} tickets` })) }, { label: 'Project', items: Object.entries(facets.projects).sort(([a], [b]) => a.localeCompare(b)).map(([label, n]) => ({ value: `project:${label}`, label, sub: `${n} tickets` })) }];
        if (key === 'status')
            return [{ items: [{ ...any, label: 'Any status' }] }, { items: facets.statuses.map(s => ({ value: s.value, label: s.label, sub: `${s.n} tickets` })) }];
        return [{ items: [{ ...any, label: 'Any time' }] }, { label: 'Last moved', items: TIMES.map(([k, label]) => ({ value: k, label, sub: `${facets.times[k] || 0} tickets` })) }];
    }
    const items = memory.data?.items || [];
    const count = (fn) => items.filter(fn).length;
    if (key === 'model')
        return shipmentModelChoices(items.map(t => t.shipModel));
    if (key === 'who') {
        const open = (id) => count((t) => t.owner?.id === id && !['shipped', 'cancelled', 'parked', 'sentback'].includes(t.state));
        const people = [...new Map(items.filter((t) => t.owner).map((t) => [t.owner.id, t.owner])).values()].map((p) => ({ p, n: open(p.id) })).sort((a, b) => b.n - a.n || a.p.name.localeCompare(b.p.name));
        const row = ({ p, n }) => ({ value: p.id, label: p.name, mark: avatar(p, { size: 'sm' }), sub: n ? `${n} open` : `${count((t) => t.owner?.id === p.id)} done before` });
        return [{ items: [{ ...any, label: 'Anyone' }] }, { label: 'Has open work', items: people.filter((x) => x.n).map(row) }, { label: 'Everyone else', items: people.filter((x) => !x.n).map(row) }];
    }
    if (key === 'area') {
        const areas = ['Jane', 'App', 'Games', 'PC', 'Company'].filter((a) => items.some((t) => t.area === a));
        const projects = [...new Set(items.map((t) => t.project).filter(Boolean))].sort();
        return [{ items: [{ ...any, label: 'Every area' }] }, { label: 'Area', items: areas.map((a) => ({ value: a, label: a, mark: AREA_ICON[a] || '', sub: `${count((t) => t.area === a)} tickets` })) },
            { label: 'Project', items: projects.map((p) => ({ value: `project:${p}`, label: p, sub: `${count((t) => t.project === p)} tickets` })) }];
    }
    if (key === 'status') {
        const seen = new Map();
        for (const t of items)
            if (!seen.has(t.state))
                seen.set(t.state, { value: t.state, label: t.label, n: 0 });
        for (const t of items)
            seen.get(t.state).n++;
        const order = ['needs', 'waiting', 'working', 'started', 'next', 'queued', 'planning', 'shipped', 'sentback', 'cancelled', 'parked'];
        return [{ items: [{ ...any, label: 'Any status' }] }, { items: [...seen.values()].sort((a, b) => order.indexOf(a.value) - order.indexOf(b.value)).map((s) => ({ value: s.value, label: s.label, sub: `${s.n} tickets` })) }];
    }
    return [{ items: [{ ...any, label: 'Any time' }] }, { label: 'Last moved', items: TIMES.map(([k, label]) => ({ value: k, label, sub: `${count((t) => within(t, k))} tickets` })) }];
}
const FILTERS = [['who', 'Agents', ICONS.agents], ['area', 'Area', ICONS.apps], ['status', 'Status', ICONS.flag], ['time', 'When', ICONS.clock], ['model', 'Model', ICONS.agents]];
function pickedLabel(key, v) {
    if (!v)
        return '';
    if (key === 'who')
        return memory.data?.facets?.people.find(p => p.id === v)?.name || memory.data?.items.find((t) => t.owner?.id === v)?.owner.name || v;
    if (key === 'area')
        return v.replace(/^project:/, '');
    if (key === 'status')
        return memory.data?.facets?.statuses.find(s => s.value === v)?.label || memory.data?.items.find((t) => t.state === v)?.label || v;
    if (key === 'model')
        return shipmentModelName(v);
    return TIMES.find(([k]) => k === v)?.[1] || v;
}
function findHtml() {
    const f = memory.f, picked = Object.entries(f).filter(([, v]) => v);
    return `<div class="cw-find"><label class="k-search">${ICONS.search}<input type="search" data-q value="${esc(memory.q)}" placeholder="${globalThis.document?.body?.classList.contains('ph') ? 'Search work' : 'Search work and agents'}" aria-label="Search tickets" autocomplete="off"></label>
      <button type="button" class="k-key" data-filter-key aria-haspopup="menu" aria-expanded="false" aria-label="Filter and sort${picked.length ? `: ${picked.length} on` : ''}">${FILTER_KEY}</button><button type="button" class="k-key" data-places aria-label="Work places" aria-haspopup="menu" aria-expanded="false">${ICONS.apps}</button></div>
    ${picked.length ? `<div class="k-filters cw-picks" role="group" aria-label="Filters on">${picked.map(([k, v]) => `<button type="button" class="k-filter" data-unpick="${k}" aria-label="Remove ${esc(pickedLabel(k, v))}"><span class="k-chip lg picked">${esc(pickedLabel(k, v))}${ICONS.close}</span></button>`).join('')}<button type="button" class="k-filter" data-clear-filters><span class="k-chip lg">Clear</span></button></div>` : ''}<span class="k-muted" role="status" data-search-status${memory.searchStatus ? '' : ' hidden'}>${esc(memory.searchStatus)}</span>`;
}
function filterSections() {
    const tag = (k) => (s) => ({ ...s, items: s.items.map((it) => ({ ...it, value: `${k}=${it.value}` })) });
    const named = (k, label) => choices(k).map((s, i) => ({ ...s, label: s.label ? `${label} · ${s.label}` : i ? '' : label })).map(tag(k)).filter((s) => s.items.some((it) => !it.value.endsWith('=')));
    return [...named('who', 'Agents'), ...named('area', 'Area'), ...named('status', 'Status'), ...named('time', 'When'), ...(choices('model').some((s) => s.items?.length) ? named('model', 'Model') : []),
        { label: 'Sort shipped', items: [{ value: 'sort=recent', label: 'Newest first' }, { value: 'sort=model', label: 'Model, then newest' }] }];
}
const faces = (list) => list.map((p) => avatar(p, { key: p.id || p.staffId })).join('');
function flowHtml(f) {
    const cards = [...STAGES, ['planning', 'Ideas', 'plan']];
    return `<nav class="k-flow" style="--n:${cards.length}" aria-label="Where the work is">${cards.map(([k, label, tone]) => {
        const s = k === 'planning' ? { count: f.line?.planning || 0, faces: [] } : f[k];
        const who = k === 'shipped' ? `${s.total} in all` : s.faces.length ? '' : k === 'needs' ? '' : k === 'planning' ? (s.count ? 'to think through' : 'no ideas waiting') : 'nobody';
        return `<button type="button" class="k-flow-stage ${tone}${s.count ? '' : ' zero'}" data-stage="${k}" aria-pressed="${memory.stage === k}"${k === 'shipped' ? ` aria-label="Shipped: ${s.count} today, ${s.total} in all"` : ''}><span class="k-flow-count" data-count>${s.count}</span><span class="k-flow-label">${label}</span><span class="k-flow-faces">${k === 'shipped' ? '' : faces(s.faces)}${who ? `<small>${esc(who)}</small>` : ''}</span></button>`;
    }).join('')}</nav>`;
}
function daysStrip(groups) {
    const days = [...Array(14)].map((_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (13 - i)); return d; });
    const counts = new Map(groups.map(([day, list]) => [day, list.length]));
    if (memory.data?.shipDays)
        for (const [stamp, n] of Object.entries(memory.data.shipDays))
            counts.set(fmtDay(`${stamp}T12:00:00`), n);
    const max = Math.max(1, ...days.map((d) => counts.get(fmtDay(d.toISOString())) || 0));
    return `<div class="cw-days" role="group" aria-label="Shipped per day, last two weeks">${days.map((d) => { const k = fmtDay(d.toISOString()), n = counts.get(k) || 0; return `<button type="button" class="cw-day-bar" data-day-jump="${esc(k)}" data-day-stamp="${dayKey(d)}" style="--v:${(n / max).toFixed(3)}" aria-label="${esc(k)}: ${n} shipped"${n ? '' : ' disabled'}><b>${n}</b><i></i><small>${d.toLocaleDateString('en-US', { weekday: 'narrow' })}</small></button>`; }).join('')}</div>`;
}
function dayGroups(list) {
    const out = new Map();
    const labels = new Map();
    for (const t of list) {
        let d;
        if (memory.sort === 'model')
            d = shipmentModelName(t.shipModel?.model) || 'Other shipments';
        else {
            const at = t.liveAt || t.at, key = new Date(at).toDateString();
            if (!labels.has(key))
                labels.set(key, fmtDay(at));
            d = labels.get(key);
        }
        if (!out.has(d))
            out.set(d, []);
        out.get(d).push(t);
    }
    return [...out];
}
function listHtml() {
    const d = memory.data;
    const all = d.items.filter(match);
    const narrowed = !!memory.q || Object.values(memory.f).some(Boolean);
    const ph = !!globalThis.document?.body?.classList.contains('ph'), phoneDefault = ph && !memory.stage && !narrowed;
    const show = (k) => phoneDefault ? k === 'needs' || k === 'working' : (!memory.stage || memory.stage === k) && (!narrowed || memory.stage === k || all.some((t) => t.stage === k));
    const of = (s) => all.filter((t) => t.stage === s);
    const total = s => d.stageCounts?.[s] ?? of(s).length;
    const needs = of('needs');
    const working = of('working').sort((a, b) => (b.state === 'working') - (a.state === 'working') || levelOrder(a) - levelOrder(b));
    const planning = of('planning').sort((a, b) => Date.parse(a.asked) - Date.parse(b.asked));
    const line = of('line').sort(lineSort);
    const lineHtml = () => {
        const focused = memory.stage === 'line', visible = line.slice(0, focused ? memory.shown || page() : lineCount());
        return `<ol class="k-tickets rows cw-line">${visible.map(lineRowHtml).join('')}</ol>${total('line') <= visible.length ? '' : focused ? listEnd('data-more', 'More tickets') : `<button class="k-btn ghost cw-more" type="button" data-stage="line">See all ${total('line')} in line</button>`}`;
    };
    const shipped = of('shipped').sort((a, b) => (memory.sort === 'model' ? shipmentModelOrder(a, b) : 0) || Date.parse(b.liveAt || b.at) - Date.parse(a.liveAt || a.at));
    const closed = of('closed');
    const sec = (title, n, body, more = '') => `<section class="cw-sec" data-key="sec-${esc(title)}"><div class="k-sec"><h2>${title}</h2><small data-count>${n}</small>${more}</div>${body}</section>`;
    const empty = (msg) => `<p class="k-muted cw-empty">${esc(msg)}</p>`;
    const stageHtml = (stage, list, label, rows = false) => {
        const focused = memory.stage === stage;
        const visible = list.slice(0, focused ? memory.shown || page() : lineCount());
        const more = total(stage) <= visible.length ? '' : focused
            ? listEnd('data-more', 'More tickets')
            : `<button class="k-btn ghost cw-more" type="button" data-stage="${stage}">See all ${total(stage)} ${label}</button>`;
        return `<ul class="k-tickets${rows ? ' rows' : ''}">${visible.map((t) => cardHtml(t)).join('')}</ul>${more}`;
    };
    const shippedHtml = () => {
        const view = shipView(), groups = dayGroups(shipped);
        const groupTotal = l => d.groupCounts?.[memory.sort === 'model' ? l[0]?.shipModel?.model || '' : dayKey(l[0]?.at)] ?? l.length;
        if (!memory.openDays)
            memory.openDays = new Set(groups[0] ? [groups[0][0]] : []);
        const rows = (l, day) => { const n = memory.dayShown.get(day) || dayRows(), v = l.slice(0, n); return v.length ? `<ul class="k-tickets rows cw-ships">${v.map(shipRowHtml).join('')}</ul>${l.length > n ? `<button class="k-btn ghost cw-more" type="button" data-day-more="${esc(day)}">Show ${l.length - n} more</button>` : ''}` : ''; };
        const body = (day, l) => { if (view === 'list')
            return rows(l, day); const pics = l.filter((t) => t.shots?.length), pn = memory.dayShown.get(`${day}#p`) || dayPics(); return `${pics.length ? `<div class="k-tiles cw-ship-tiles">${pics.slice(0, pn).map(shipTileHtml).join('')}</div>${pics.length > pn ? `<button class="k-btn ghost cw-more" type="button" data-day-more="${esc(day)}#p">Show ${pics.length - pn} more pictures</button>` : ''}` : ''}${rows(l.filter((t) => !t.shots?.length), day)}`; };
        const open = (day) => narrowed || memory.openDays.has(day);
        return `${memory.sort === 'model' ? '' : daysStrip(groups)}${groups.map(([day, l]) => {
            const people = [...new Map(l.filter((t) => t.owner).map((t) => [t.owner.id, t.owner])).values()].slice(0, 5);
            return `<details class="k-dayfold" data-day="${esc(day)}"${open(day) ? ' open' : ''}><summary>${ICONS.chevron}<b>${esc(day)}</b><span>${groupTotal(l)} shipped</span><span class="k-dayfold-faces">${people.map((p) => avatar(p, { size: 'sm' })).join('')}</span></summary>${open(day) ? `${body(day, l)}${groupTotal(l) > l.length ? `<button class="k-btn ghost cw-more" type="button" data-day-more="${esc(day)}">More shipments</button>` : ''}` : ''}</details>`;
        }).join('')}${d.paging?.shipped ? '<button class="k-btn ghost cw-more" type="button" data-stage-more="shipped">Earlier shipments</button>' : ''}`;
    };
    const shipTools = `<span class="k-seg well cw-ship-view" role="group" aria-label="Show shipped as">${[['pictures', 'Pictures'], ['list', 'List']].map(([v, l]) => `<button type="button" data-ship-view="${v}" aria-pressed="${shipView() === v}">${l}</button>`).join('')}</span>`;
    const parts = [];
    if (show('needs') && (needs.length || memory.stage === 'needs'))
        parts.push(sec('Needs you', total('needs'), needs.length ? stageHtml('needs', needs, 'needing you') : empty('Nothing waits on you.')));
    if (show('working'))
        parts.push(sec('Building', total('working'), working.length ? stageHtml('working', working, 'in progress') : empty('Nothing is under way this minute.')));
    const ideaForm = () => `<form class="cw-idea-intake" data-idea-form data-key="idea-intake"><label class="k-field"><span>An idea for later</span><input class="k-input" name="idea" data-idea-input maxlength="4000" autocomplete="off" placeholder="What would make KaushOS better?" value="${esc(memory.idea)}"${memory.ideaSending ? ' disabled' : ''}></label><button class="k-btn glass" type="submit"${memory.ideaSending ? ' disabled' : ''}>${memory.ideaSending ? 'Saving…' : 'Save idea'}</button></form>${memory.ideaError ? `<p role="alert">${esc(memory.ideaError)} Your words are kept.</p>` : ''}`;
    if (show('line'))
        parts.push(sec('Next', total('line'), line.length ? lineHtml() : empty('Nothing is waiting.')));
    if (show('planning') && (planning.length || memory.stage === 'planning'))
        parts.push(sec('Ideas', total('planning'), `<p class="k-muted cw-plan-note">Nobody builds an idea until you add it to Next. You can drag Next into the order you want.</p>${memory.stage === 'planning' ? ideaForm() : ''}${planning.length ? stageHtml('planning', planning, 'ideas') : empty('Save your first idea here.')}`));
    if (show('shipped'))
        parts.push(sec('Shipped', total('shipped'), shipped.length ? shippedHtml() : empty('Nothing shipped here yet.'), shipped.length ? shipTools : ''));
    if (memory.stage === 'closed' || ['cancelled', 'parked'].includes(memory.f.status))
        parts.push(sec('Cancelled and set aside', total('closed'), closed.length ? stageHtml('closed', closed, 'set aside', true) : empty('Nothing here.')));
    return `<header class="cw-overview"><h1 class="k-sr-only">Work</h1>${ph ? '' : '<div class="cw-ships" data-ships data-k-own data-id="ships"></div>'}
    ${flowHtml(d.flow)}${findHtml()}</header>${ph ? '' : intakeHtml(memory.intake)}
    ${memory.stage === 'planning' ? parts.join('') : !all.length ? (memory.searchStatus ? '' : `<div class="k-empty"><div class="k-hairline sm" data-figure="cabinet" data-label="No work here"></div><p>No ticket matches.</p></div>`) : parts.join('') || empty('No ticket matches.')}
    ${ph ? intakeHtml(memory.intake) : ''}<p class="cw-foot"><button type="button" class="k-btn ghost" data-stage="closed">Cancelled and set aside · ${total('closed')}</button></p>`;
}
const NODE = { you: ICONS.me, jane: ICONS.mic, system: ICONS.settings, route: ICONS.compass, ship: ICONS.check };
const plain = (text) => String(text || '').replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z?/g, (iso) => when(iso))
    .replace(/,?\s*thread\s+-?[0-9a-f][0-9a-f-]{6,}/gi, '').replace(/\s*\((?:gpt|claude|gemini|o\d)[\w.-]*\)/gi, '').replace(/\s{2,}/g, ' ').trim();
const bookkeeping = (s) => /^(?:not |no longer )?part of(?: a parent ticket| another ticket)?$/i.test(String(s.detail || '').trim());
function stepHtml(s) {
    const node = s.who && s.who.id !== 'kaush' ? avatar(s.who).replace('k-avatar', 'k-avatar k-track-node') : `<span class="k-track-node">${NODE[s.glyph] || (s.who?.id === 'kaush' ? ICONS.me : ICONS.clock)}</span>`;
    return `<li class="k-track-step${s.tone ? ` ${s.tone}` : ''}"${s.kind === 'note' ? ' data-ticket-note' : ''}>${node}<b>${esc(plain(s.text))}${s.em ? ` <em>· ${esc(plain(s.em))}</em>` : ''}</b>${s.at ? `<time>${esc(when(s.at))}</time>` : '<span></span>'}${s.detail ? `<p>${esc(plain(s.detail))}</p>` : ''}</li>`;
}
function trackHtml(j, all) {
    const LIMIT = 7;
    j = j.filter((s) => !bookkeeping(s));
    if (all || j.length <= LIMIT)
        return `<ol class="k-track">${j.map(stepHtml).join('')}</ol>`;
    return `<ol class="k-track">${j.slice(0, LIMIT).map(stepHtml).join('')}</ol>${listEnd('data-all', 'More steps')}`;
}
function moreActs(t) {
    const out = [];
    const wake = t.owner && !t.ownerWorking && steerable(t) ? [[`Wake ${first(t.owner)}`, 'wake']] : [];
    const plan = ['waiting', 'parked'].includes(t.state) || steerable(t) ? [['Needs planning', 'plan']] : [];
    const cancel = ['needs', 'working', 'waiting', 'planning'].includes(t.state) || steerable(t) ? [['Cancel', 'cancel']] : [];
    out.push(...wake, ...plan, ...cancel);
    return out;
}
const moreBtn = (t) => (moreActs(t).length ? `<button type="button" class="k-btn ghost" data-more-acts aria-haspopup="menu" aria-expanded="false">More${ICONS.chevronDown}</button>` : '');
function actsHtml(t) {
    const chat = t.owner ? `<a class="k-btn outline" href="/apps/company/${esc(t.owner.id)}" data-link>${ICONS.chat}<span>${esc(first(t.owner))}’s chat</span></a>` : '';
    if (t.state === 'needs')
        return `<a class="k-btn glass lit" style="--lit:var(--k-state-connecting)" href="/apps/company/${esc(t.owner?.id || '')}" data-link>Answer ${esc(first(t.owner))}</a>${moreBtn(t)}`;
    if (['working', 'waiting'].includes(t.state))
        return `${chat}${moreBtn(t)}`;
    if (t.state === 'planning')
        return `<button type="button" class="k-btn glass" data-act="queue">Add to Next</button>${moreBtn(t)}`;
    if (steerable(t))
        return `${t.priority === 'next' ? '<span class="k-pill plain">First in line</span>' : '<button type="button" class="k-btn glass" data-act="next">Do next</button>'}${chat}${moreBtn(t)}`;
    if (t.state === 'shipped')
        return `${t.look ? `<a class="k-btn glass" href="${esc(t.look)}" data-link>Open it</a>` : ''}${rateHtml(t)}`;
    if (t.state === 'sentback')
        return `${t.sentBack ? `<a class="k-btn glass" href="${WORK}/${esc(t.sentBack)}" data-link>Open the fix</a>` : ''}${rateHtml(t)}`;
    return `<button type="button" class="k-btn glass" data-act="reopen">Reopen</button>${t.state === 'parked' ? '<button type="button" class="k-btn outline" data-act="plan">Needs planning</button>' : ''}`;
}
const KIND = { chore: 'A chore', fix: 'A fix', feature: 'A feature', hard: 'A big job' };
const levelSeg = (t) => `<span class="k-seg cw-level-seg" role="radiogroup" aria-label="Priority">${[['urgent', 'Urgent'], ['normal', 'Normal'], ['low', 'Low']]
    .map(([v, l]) => `<button type="button" role="radio" data-level="${v}" aria-checked="${(t.level || 'normal') === v}" aria-pressed="${(t.level || 'normal') === v}">${l}</button>`).join('')}</span>`;
function factsHtml(t) {
    const row = (k, v) => v ? `<li><span class="k-ledger-label">${k}</span><span class="k-ledger-value">${v}</span></li>` : '';
    return `<ul class="k-ledger cw-facts">
    ${row('From', esc(t.source.kind === 'you' ? 'You' : t.source.name))}
    ${row('Area', `${AREA_ICON[t.area] || ''} ${esc(t.area)}`)}
    ${t.stage === 'shipped' || t.state === 'cancelled' ? row('Priority', LEVEL_WORD[t.level] || '') : row('Priority', levelSeg(t))}
    ${row('Built by', t.owner ? `${avatar(t.owner, { size: 'sm' })} ${esc(t.owner.name)}` : 'Not yet')}
    ${row('Brain', t.modelLabel ? `${esc(t.modelLabel)}${t.effort ? ` · ${esc(t.effort)}` : ''}${t.modelPick ? ' · your pick' : ''}` : '')}
    ${row('Kind', esc(KIND[t.cls] || ''))}
    ${t.partOf ? row('Part of', `<a href="${WORK}/${esc(t.partOf.id)}" data-link>${esc(t.partOf.title)}</a>`) : ''}
    ${row('Asked', esc(when(t.asked)))}
    ${t.stage === 'shipped' ? row('Shipped', esc(when(t.liveAt || t.at))) : ''}</ul>`;
}
const PART_TONE = (p) => (p.stage === 'shipped' ? 'ok' : p.state === 'needs' ? 'warn' : ['working', 'started'].includes(p.state) ? 'work' : 'line');
function partsHtml(list) {
    const parts = [...list].sort((a, b) => Date.parse(a.asked) - Date.parse(b.asked));
    const done = parts.filter((p) => p.stage === 'shipped').length;
    const at = (p) => (p.stage === 'shipped' ? p.liveAt || p.at : p.state === 'working' ? p.ownerNoteAt || p.since : p.asked);
    return `<section class="cw-sec cw-parts-sec"><div class="cw-parts-head"><h2 class="k-eyebrow">Its parts</h2><small>${done} of ${parts.length} shipped</small></div>
    <div class="k-ticket-parts lg cw-parts-bar" role="img" aria-label="${done} of ${parts.length} parts shipped">${parts.map((p) => `<i class="${PART_TONE(p)}"></i>`).join('')}</div>
    <ol class="cw-parts">${parts.map((p, n) => `<li><a href="${WORK}/${esc(p.id)}" data-link><span class="cw-part-n ${PART_TONE(p)}" aria-hidden="true">${p.stage === 'shipped' ? ICONS.check : n + 1}</span>
      <span class="cw-part-main"><b>${esc(p.title)}</b><small>${[p.owner?.name, p.label, when(at(p))].filter(Boolean).map(esc).join(' · ')}</small></span>${ICONS.chevron}</a></li>`).join('')}</ol></section>`;
}
const replyTo = (t) => (t.owner && memory.replyTo.get(t.id) !== 'ticket' ? 'owner' : 'ticket');
function replyHtml(t) {
    const to = replyTo(t), who = first(t.owner) || 'its owner';
    return `<form class="cw-reply" data-comment data-reply-to="${to}"><textarea class="k-input" rows="3" maxlength="2000" aria-label="Reply" placeholder="${to === 'owner' ? `Tell ${esc(who)} something about this ticket…` : `What should change? It becomes a follow-up ticket for ${esc(who)}.`}"></textarea>
        <div class="cw-reply-bar">${t.owner ? `<span class="k-seg well cw-reply-to" role="radiogroup" aria-label="Send to">${[['owner', `To ${who}`], ['ticket', 'New ticket from this']].map(([v, l]) => `<button type="button" role="radio" data-reply-pick="${v}" aria-checked="${to === v}" aria-pressed="${to === v}">${esc(l)}</button>`).join('')}</span>` : ''}<span class="cw-reply-gap"></span><button class="k-btn glass" type="submit">${ICONS.send}<span>Send</span></button></div></form>`;
}
function detailHtml(t, { all = false, back = WORK, backLabel = 'Work' } = {}) {
    const shipped = t.stage === 'shipped';
    const delivery = shipmentText({ body: t.what, checks: t.checks, verified: t.verified });
    if (globalThis.document?.body?.classList.contains('ph'))
        return phoneDetailHtml(t, { all, back, backLabel, shipped, delivery });
    return `<a class="k-back cw-back" href="${esc(back)}" data-link>${ICONS.back}<span>${esc(backLabel)}</span></a>
    <header class="cw-head"><p class="cw-eyebrow">${pill(t)}<span class="k-ticket-area">${AREA_ICON[t.area] || ''}${esc(t.area)}</span>${t.cls ? `<span>· ${esc((KIND[t.cls] || '').toLowerCase())}</span>` : ''}</p>
      <h1 class="k-h1">${priHtml(t)}${esc(t.title)}</h1>${shipped && t.what ? '' : `<p class="cw-stand">${esc(t.line)}</p>`}<div class="cw-acts">${actsHtml(t)}</div></header>
    <div class="cw-detail"><div class="cw-main">
      ${t.shots?.length ? `<div class="cw-gallery${t.shots.length === 1 ? ' one' : ''}" data-view-group>${t.shots.map((src, i) => `<img data-view tabindex="0" role="button" src="${shot(src)}" alt="${esc(`${t.title}, screenshot ${i + 1}`)}"${i ? ' loading="lazy"' : ''}>`).join('')}</div>` : ''}
      ${shipped && delivery.body ? `<section class="cw-sec"><h2 class="k-eyebrow">What it does</h2><p class="cw-what">${esc(delivery.body)}</p></section>` : ''}
      ${t.partCards?.length ? partsHtml(t.partCards) : ''}
      ${causeReportsHtml(t, { open: memory.causesOpen.has(t.id), selected: new URLSearchParams(globalThis.companyDemoLocation.search).get('report') || '', shown: memory.causesShown.get(t.id) || 20 })}
      ${shipped && delivery.checks.length ? `<section class="cw-sec"><h2 class="k-eyebrow">Things to try</h2><ul class="cw-checks">${delivery.checks.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></section>` : ''}
      <section class="cw-sec" data-ticket-notes><h2 class="k-eyebrow">The story</h2>${trackHtml(t.journey || [], all)}${replyHtml(t)}</section>
      <section class="cw-sec"><h2 class="k-eyebrow">${t.source.kind === 'you' ? 'What you asked' : 'The ask'}</h2><blockquote class="cw-ask">${esc(t.ask || t.before)}</blockquote>
        ${t.images?.length ? `<div class="cw-gallery" data-view-group>${t.images.map((i) => `<img data-view tabindex="0" role="button" src="/api/request-images/${esc(i.id)}" alt="${esc(i.name)}" loading="lazy">`).join('')}</div>` : ''}</section>
      ${shipped && delivery.proof.length ? `<details class="cw-sec k-fold" data-delivery-proof="${esc(t.id)}"${memory.proofOpen.has(t.id) ? ' open' : ''}><summary>Details</summary><div class="k-prose">${delivery.proof.map(text => md(text)).join('')}</div></details>` : ''}
    </div><aside class="cw-side"><section class="k-group"><div class="k-group-head"><span class="k-eyebrow">The ticket</span></div>${factsHtml(t)}</section></aside></div>`;
}
const TVIEWS = [['story', 'Story'], ['parts', 'Parts'], ['details', 'Details'], ['shots', 'Shots']];
function phoneDetailHtml(t, { all, back, backLabel, shipped, delivery }) {
    const has = { story: true, parts: !!t.partCards?.length, details: true, shots: !!(t.shots?.length || t.images?.length) };
    const views = TVIEWS.filter(([v]) => has[v]);
    if (new URLSearchParams(globalThis.companyDemoLocation.search).get('report'))
        memory.tview.set(t.id, 'details');
    const on = has[memory.tview.get(t.id)] ? memory.tview.get(t.id) : 'story';
    const shots = [...(t.shots || []).map((src, i) => `<img data-view tabindex="0" role="button" src="${shot(src)}" alt="${esc(`${t.title}, screenshot ${i + 1}`)}"${i ? ' loading="lazy"' : ''}>`),
        ...(t.images || []).map((i) => `<img data-view tabindex="0" role="button" src="/api/request-images/${esc(i.id)}" alt="${esc(i.name)}" loading="lazy">`)].join('');
    return `<a class="k-back cw-back" href="${esc(back)}" data-link>${ICONS.back}<span>${esc(backLabel)}</span></a>
    <header class="cw-head"><p class="cw-eyebrow">${pill(t)}<span class="k-ticket-area">${AREA_ICON[t.area] || ''}${esc(t.area)}</span>${t.cls ? `<span>· ${esc((KIND[t.cls] || '').toLowerCase())}</span>` : ''}</p>
      <h1 class="k-h1">${priHtml(t)}${esc(t.title)}</h1>${shipped && t.what ? '' : `<p class="cw-stand">${esc(t.line)}</p>`}<div class="cw-acts">${actsHtml(t)}</div></header>
    <div class="cw-phone" data-tview="${on}" data-tid="${esc(t.id)}">
      ${views.length > 1 ? `<nav class="k-seg well cw-tviews" aria-label="Ticket views">${views.map(([v, l]) => `<button type="button" data-tview-pick="${v}" data-haptic-action="page-tab" aria-pressed="${v === on}">${l}</button>`).join('')}</nav>` : ''}
      <div class="cw-tpanel" data-tpanel="story">
        ${shipped && delivery.body ? `<section class="cw-sec"><h2 class="k-eyebrow">What it does</h2><p class="cw-what">${esc(delivery.body)}</p></section>` : ''}
        ${shipped && delivery.checks.length ? `<section class="cw-sec"><h2 class="k-eyebrow">Things to try</h2><ul class="cw-checks">${delivery.checks.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></section>` : ''}
        <section class="cw-sec" data-ticket-notes><h2 class="k-eyebrow">The story</h2>${trackHtml(t.journey || [], all)}</section>
        <section class="cw-sec"><h2 class="k-eyebrow">${t.source.kind === 'you' ? 'What you asked' : 'The ask'}</h2><blockquote class="cw-ask">${esc(t.ask || t.before)}</blockquote></section></div>
      ${has.parts ? `<div class="cw-tpanel" data-tpanel="parts">${partsHtml(t.partCards)}</div>` : ''}
      <div class="cw-tpanel" data-tpanel="details"><section class="cw-sec">${factsHtml(t)}</section>
        ${causeReportsHtml(t, { open: memory.causesOpen.has(t.id), selected: new URLSearchParams(globalThis.companyDemoLocation.search).get('report') || '', shown: memory.causesShown.get(t.id) || 20 })}
        ${shipped && delivery.proof.length ? `<details class="cw-sec k-fold" data-delivery-proof="${esc(t.id)}"${memory.proofOpen.has(t.id) ? ' open' : ''}><summary>Proof</summary><div class="k-prose">${delivery.proof.map(text => md(text)).join('')}</div></details>` : ''}</div>
      ${has.shots ? `<div class="cw-tpanel" data-tpanel="shots"><div class="cw-gallery" data-view-group>${shots}</div></div>` : ''}
      <div class="cw-dock">${replyHtml(t)}</div>
    </div>`;
}
const loadingText = w => `<i class="k-skel-t" style="--w:${w}"></i>`;
function loadingWork(detail) {
    const card = `<li class="k-ticket k-skel-card k-skel-row" style="--h:auto"><span class="k-ticket-title">${loadingText('72%')}</span><span class="k-ticket-line">${loadingText('54%')}</span></li>`;
    const tiles = `<nav class="k-flow" style="--n:${STAGES.length + 1}" aria-hidden="true">${[...STAGES, ['planning', 'Ideas']].map(([, label]) => `<span class="k-flow-stage"><span class="k-flow-count">${loadingText('1.2em')}</span><span class="k-flow-label">${label}</span></span>`).join('')}</nav>`;
    return `<div data-loading role="status" aria-label="Reading tickets"><div aria-hidden="true">${detail
        ? `<header class="cw-head"><p>${loadingText('7em')}</p><h1 class="k-h1">${loadingText('85%')}</h1><p>${loadingText('70%')}</p></header><div class="cw-detail"><div class="cw-main"><span class="k-skel-card" style="--h:12em"></span>${Array.from({ length: 3 }, () => `<section class="cw-sec"><h2>${loadingText('8em')}</h2><p class="k-skel-lines">${['95%', '80%', '92%', '70%'].map(width => `<span>${loadingText(width)}</span>`).join('')}</p></section>`).join('')}</div><aside class="cw-side"><span class="k-skel-card" style="--h:14em"></span></aside></div>`
        : `<header class="cw-overview"><span class="k-skel-card" style="--h:76px"></span>${tiles}<span class="k-skel-card" style="--h:48px"></span></header><section class="cw-sec"><div class="k-sec"><h2>Building</h2></div><ul class="k-tickets">${card.repeat(3)}</ul></section>`}</div></div>`;
}
export function createWorkSearch(request, changed) {
    let version = 0, timer = 0, pending = null, last = null;
    return {
        find(query, delay = 180) {
            if (query && pending === query)
                return;
            const current = ++version, fresh = query !== last;
            last = query;
            pending = query;
            clearTimeout(timer);
            if (!query) {
                pending = null;
                changed(null, '');
                return;
            }
            if (fresh)
                changed(new Set(), 'Searching tickets…');
            timer = setTimeout(async () => {
                try {
                    const result = await request('GET', `/api/company/work?view=matches&q=${encodeURIComponent(query)}`);
                    if (current === version)
                        changed(new Set(result.ids), '');
                }
                catch {
                    if (current === version)
                        changed(new Set(), 'Search couldn’t load. Try again.');
                }
                finally {
                    if (current === version)
                        pending = null;
                }
            }, delay);
        },
        stop() { version++; clearTimeout(timer); pending = null; }
    };
}
export function mountWork(root, [id] = [], { back = WORK, backLabel = 'Work' } = {}) {
    if (id && new URLSearchParams(globalThis.companyDemoLocation.search).has('report'))
        memory.causesOpen.add(id);
    if (!id) {
        const stage = /[?&]stage=(planning|line|working|shipped|needs)(?:&|$)/.exec(globalThis.companyDemoLocation.search || '')?.[1];
        if (stage)
            memory.stage = stage;
    }
    let gone = false, jumpNotes = !!id && globalThis.companyDemoLocation.hash === '#notes', all = jumpNotes, drawnHtml = null;
    let intakeAgain = false;
    const intakePaging = new Map();
    const wireIntakePaging = () => {
        for (const [node, stop] of intakePaging)
            if (!node.isConnected || !node.open) {
                stop();
                intakePaging.delete(node);
            }
        for (const node of root.querySelectorAll('[data-filer][open]'))
            if (!intakePaging.has(node))
                intakePaging.set(node, autoLoad(node, '[data-intake-more]', () => { const name = node.dataset.filer; memory.intake.shown.set(name, (memory.intake.shown.get(name) || 20) + 20); draw(); }));
    };
    const loadIntake = async () => {
        if (id || gone || !memory.intake.open)
            return;
        if (memory.intake.loading) {
            intakeAgain = true;
            return;
        }
        memory.intake.loading = true;
        memory.intake.error = '';
        draw();
        try {
            const data = await api('GET', '/api/company/work/intake', undefined, { fresh: true });
            if (!gone)
                memory.intake.data = data;
        }
        catch {
            if (!gone)
                memory.intake.error = 'Today’s reports could not load. Try again.';
        }
        finally {
            if (!gone) {
                memory.intake.loading = false;
                draw();
                if (intakeAgain) {
                    intakeAgain = false;
                    void loadIntake();
                }
            }
        }
    };
    let subjectReady = false;
    const offSubject = id ? provideJaneSubject(() => { const t = subjectReady && memory.detail.get(id); return t ? { subject: { kind: 'company-ticket', id, revision: t.updated }, label: t.title } : null; }) : () => { };
    let searchTimer = 0;
    const pageQuery = () => {
        const params = new URLSearchParams({ view: 'pages', offset: String(new Date().getTimezoneOffset()) });
        if (memory.stage)
            params.set('stage', memory.stage);
        for (const [k, v] of Object.entries(memory.f))
            if (v)
                params.set(k, v);
        if (memory.q)
            params.set('q', memory.q);
        if (memory.sort === 'model')
            params.set('order', (memory.data?.facets?.models || []).toSorted((a, b) => shipmentModelName(a).localeCompare(shipmentModelName(b))).join(','));
        return params.toString();
    };
    const pages = createWorkPages(api, pageQuery, { data: memory.data, key: memory.pageKey });
    const scroller = root.closest('.ca-context') || root.closest('.ph-scroll') || document.scrollingElement;
    root.innerHTML = `<div class="cw${id ? ' cw-page' : ''}" data-content>${loadingWork(!!id)}</div>`;
    const content = root.querySelector('[data-content]');
    let stopShips = () => { }, shipsEl = null, stageInView = null;
    const saveComment = () => {
        const proof = content.querySelector('[data-delivery-proof]');
        if (id && proof) {
            if (proof.open)
                memory.proofOpen.add(id);
            else
                memory.proofOpen.delete(id);
        }
        const field = content.querySelector('[data-comment] textarea');
        if (id && field)
            memory.comments.set(id, { text: field.value, focused: document.activeElement === field, start: field.selectionStart, end: field.selectionEnd });
    };
    const draw = (moving = false) => {
        if (gone)
            return;
        if (!id) {
            if (!memory.data)
                return;
            const q = content.querySelector('[data-q]'), focused = q && document.activeElement === q, caret = q?.selectionStart;
            const idea = content.querySelector('[data-idea-input]');
            if (idea && !idea.disabled)
                memory.idea = idea.value;
            const settle = moving ? captureList(content, { selector: '[data-ticket]', key: (n) => n.dataset.ticket }) : () => { };
            stableHTML(content, listHtml());
            const views = content.querySelector('.cw-view-scroll'), chosen = views?.querySelector('[aria-pressed="true"]');
            if (chosen && stageInView !== memory.stage) {
                views.scrollLeft = Math.max(0, chosen.offsetLeft - (views.clientWidth - chosen.offsetWidth) / 2);
                stageInView = memory.stage;
            }
            settle();
            const ships = content.querySelector('[data-ships]');
            if (ships !== shipsEl) {
                stopShips();
                shipsEl = ships;
                stopShips = ships ? mountShips(ships) : () => { };
            }
            if (focused) {
                const n = content.querySelector('[data-q]');
                n.focus();
                n.setSelectionRange(caret, caret);
            }
            wireIntakePaging();
            return;
        }
        const t = memory.detail.get(id);
        if (t) {
            const proof = content.querySelector('[data-delivery-proof]');
            if (proof) {
                if (proof.open)
                    memory.proofOpen.add(id);
                else
                    memory.proofOpen.delete(id);
            }
            const html = detailHtml(t, { all, back, backLabel });
            if (html === drawnHtml)
                return;
            saveComment();
            drawnHtml = html;
            const top = scroller.scrollTop;
            stableHTML(content, html);
            const field = content.querySelector('[data-comment] textarea'), draft = memory.comments.get(id);
            if (field && draft) {
                field.value = draft.text;
                if (draft.focused) {
                    field.focus({ preventScroll: true });
                    field.setSelectionRange(draft.start, draft.end);
                }
            }
            scroller.scrollTop = top;
            if (jumpNotes)
                requestAnimationFrame(() => {
                    if (gone || !jumpNotes)
                        return;
                    jumpNotes = false;
                    const target = [...content.querySelectorAll('[data-ticket-note]')].at(-1) || content.querySelector('[data-ticket-notes]');
                    if (target) {
                        target.tabIndex = -1;
                        target.scrollIntoView({ block: 'start' });
                        target.focus({ preventScroll: true });
                    }
                });
        }
    };
    const load = async () => {
        try {
            if (id) {
                const t = await api('GET', `/api/company/work/${id}`);
                if (gone)
                    return;
                memory.detail.set(id, t);
                subjectReady = true;
                refreshJaneSubject();
            }
            else {
                const result = await pages.refresh();
                if (gone || !result)
                    return;
                memory.data = result.data;
                memory.pageKey = result.key;
                memory.searchStatus = '';
                if (result.key !== pageQuery()) {
                    void load();
                    return;
                }
            }
            draw(true);
            if (!id && memory.intake.open)
                void loadIntake();
        }
        catch (e) {
            if (gone)
                return;
            content._viewHTML = null;
            if (id && e.status === 404)
                content.innerHTML = `<a class="k-back cw-back" href="${esc(back)}" data-link>${ICONS.back}<span>${esc(backLabel)}</span></a><p>This ticket isn’t here any more.</p>`;
            else if (!(id ? memory.detail.get(id) : memory.data))
                content.innerHTML = '<p class="k-notice bad" role="alert"><span>Work couldn’t load.</span><button class="k-btn ghost" type="button" data-retry>Try again</button></p>';
            else if (!id) {
                memory.searchStatus = 'Work couldn’t update. Try again.';
                draw();
            }
        }
    };
    const refreshList = () => { draw(true); void load(); };
    const scheduleSearch = (delay = 180) => { clearTimeout(searchTimer); memory.searchStatus = memory.q ? 'Searching tickets…' : ''; draw(); searchTimer = setTimeout(load, delay); };
    const morePages = async (stage, day) => {
        try {
            const result = day ? await pages.day(day) : await pages.more(stage);
            if (!gone && result) {
                memory.data = result.data;
                memory.pageKey = result.key;
                draw();
                return true;
            }
            return false;
        }
        catch {
            toast('More tickets couldn’t load. Try again.');
            return false;
        }
    };
    const MOVES = { queue: { stage: 'line', state: 'queued' }, plan: { stage: 'planning', state: 'planning' }, next: { priority: 'next' }, reopen: { stage: 'line', state: 'queued' } };
    const doAct = async (act, tid, btn) => {
        const t = id ? memory.detail.get(id) : memory.data?.items.find((x) => x.id === tid);
        if (act === 'cancel')
            return cancelSheet(t);
        const move = t && MOVES[act] && { ...MOVES[act] }, was = move && { ...t };
        if (move) {
            if (move.state === 'queued' && t.owner)
                move.state = 'next';
            Object.assign(t, tapTicket(t, move));
            draw(true);
        }
        const mark = pcMark(move ? root.querySelector(`[data-ticket="${tid}"]`) : btn);
        if (btn && !move)
            btn.disabled = true;
        try {
            await companyTap(`/api/company/work/${tid}/${act}`, {}, { kind: 'ticket', id: tid, patch: move || {} });
            load();
        }
        catch (e) {
            if (was) {
                Object.assign(t, was);
                draw(true);
            }
            toast(e.status === 403 ? 'Only Kaush can change tickets.' : e.message);
            if (btn)
                btn.disabled = false;
        }
        finally {
            mark();
        }
    };
    const cancelSheet = (t) => {
        const s = sheet('Cancel this ticket?', `<form class="cw-cancel" data-cancel><p class="k-muted">“${esc(t.title)}” stops${t.owner ? `, and ${esc(first(t.owner))} is told to stop work on it` : ''}. It stays in Work under Cancelled, and you can reopen it.</p>
      <label class="k-field"><span>Why (optional, ${esc(first(t.owner) || 'the owner')} reads it)</span><input class="k-input" name="note" maxlength="300" autocomplete="off"></label>
      <div class="cw-acts"><button class="k-btn primary" type="submit">Cancel the ticket</button><button class="k-btn ghost" type="button" data-keep>Keep it</button></div></form>`);
        s.body.querySelector('[data-keep]').addEventListener('click', s.close);
        s.body.querySelector('form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const note = e.target.elements.note.value.trim(), was = { ...t };
            Object.assign(t, tapTicket(t, { state: 'cancelled', stage: 'closed' }));
            s.close();
            draw(true);
            try {
                await companyTap(`/api/company/work/${t.id}/cancel`, { note }, { kind: 'ticket', id: t.id, patch: { state: 'cancelled', stage: 'closed' } });
                load();
            }
            catch (err) {
                Object.assign(t, was);
                draw(true);
                toast(err.status === 403 ? 'Only Kaush can change tickets.' : err.message);
            }
        });
    };
    root.addEventListener('click', (e) => {
        const tv = e.target.closest('[data-tview-pick]');
        if (tv) {
            const box = tv.closest('.cw-phone');
            memory.tview.set(box.dataset.tid, tv.dataset.tviewPick);
            box.dataset.tview = tv.dataset.tviewPick;
            for (const b of box.querySelectorAll('[data-tview-pick]'))
                b.setAttribute('aria-pressed', String(b === tv));
            return;
        }
        if (e.target.closest('[data-intake-retry]'))
            return void loadIntake();
        if (e.target.closest('[data-retry]'))
            return load();
        const st = e.target.closest('[data-stage]');
        if (st) {
            memory.stage = memory.stage === st.dataset.stage ? '' : st.dataset.stage;
            memory.shown = 0;
            history.replaceState(history.state, '', memory.stage ? `${WORK}?stage=${memory.stage}` : WORK);
            return refreshList();
        }
        const stageMore = e.target.closest('[data-stage-more]');
        if (stageMore)
            return void morePages(stageMore.dataset.stageMore);
        const places = e.target.closest('[data-places]');
        if (places)
            return pickMenu(places, { label: 'Places', sections: [{ items: [['/apps/company/search', 'Search everything', 'Tickets, notes, mail, chats', 'library'], ['/library', 'Library', 'Every document', 'library'], ['/apps/company/how', 'How it works', 'Team, rules, flow', 'how'], ['/apps/company/review', 'Weekly review', 'The week and its cost', 'review'], ['/apps/company/models', 'Models', 'What we run', 'models'], ['/apps/company/health', 'Health', 'Speed and size', 'health'], ['/apps/company/releases', 'Releases', 'What shipped and how', 'health']].map(([value, label, sub, g]) => ({ value, label, sub, mark: glyph(g) })) }], onPick: (href) => navigate(href) });
        const key = e.target.closest('[data-filter-key]');
        if (key)
            return pickMenu(key, { label: 'Filter and sort', value: [...Object.entries(memory.f).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`), `sort=${memory.sort}`], sections: filterSections(), onPick: (v) => {
                    const [k, val] = v.split('=');
                    if (k === 'sort')
                        memory.sort = val;
                    else
                        memory.f = { ...memory.f, [k]: memory.f[k] === val ? '' : val };
                    memory.shown = 0;
                    refreshList();
                    content.querySelector('[data-filter-key]')?.focus({ preventScroll: true });
                } });
        const un = e.target.closest('[data-unpick]');
        if (un) {
            memory.f = { ...memory.f, [un.dataset.unpick]: '' };
            memory.shown = 0;
            refreshList();
            return content.querySelector('[data-filter-key]')?.focus({ preventScroll: true });
        }
        const sv = e.target.closest('[data-ship-view]');
        if (sv) {
            try {
                localStorage.setItem(SHIP_VIEW, sv.dataset.shipView);
            }
            catch { }
            return draw(true);
        }
        const dm = e.target.closest('[data-day-more]');
        if (dm) {
            const d = dm.dataset.dayMore, p = d.endsWith('#p'), label = p ? d.slice(0, -2) : d;
            memory.dayShown.set(d, (memory.dayShown.get(d) || (p ? dayPics() : dayRows())) + (p ? 15 : 40));
            draw();
            if (memory.data?.paged) {
                const item = memory.data.items.find(t => t.stage === 'shipped' && fmtDay(t.at) === label);
                void morePages('shipped', memory.sort === 'model' ? null : item && dayKey(item.at));
            }
            return;
        }
        const jump = e.target.closest('[data-day-jump]');
        if (jump) {
            const d = jump.dataset.dayJump;
            memory.openDays?.add(d);
            draw();
            const scroll = () => content.querySelector(`[data-day="${CSS.escape(d)}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
            if (memory.data?.paged)
                void morePages('shipped', jump.dataset.dayStamp).then(scroll);
            else
                scroll();
            return;
        }
        const fl = e.target.closest('[data-filter]');
        if (fl) {
            const key = fl.dataset.filter, name = FILTERS.find(([k]) => k === key)[1];
            return pickMenu(fl, { label: name, value: memory.f[key], sections: choices(key), onPick: (v) => {
                    memory.f = { ...memory.f, [key]: v };
                    memory.shown = 0;
                    refreshList();
                    content.querySelector(`[data-filter="${key}"]`)?.focus({ preventScroll: true });
                } });
        }
        const sort = e.target.closest('[data-shipment-sort]');
        if (sort)
            return pickMenu(sort, { label: 'Sort shipments', value: memory.sort, sections: [{ items: [{ value: 'recent', label: 'Newest first' }, { value: 'model', label: 'Model, then newest' }] }], onPick: value => { memory.sort = value; memory.shown = 0; refreshList(); } });
        if (e.target.closest('[data-clear-filters]')) {
            memory.f = { who: '', area: '', status: '', time: '', model: '' };
            memory.shown = 0;
            refreshList();
            return content.querySelector('[data-q]')?.focus({ preventScroll: true });
        }
        const b = e.target.closest('[data-act]');
        if (b) {
            e.preventDefault();
            doAct(b.dataset.act, b.dataset.id || id, b);
        }
        const rp = e.target.closest('[data-reply-pick]');
        if (rp && id) {
            saveComment();
            memory.replyTo.set(id, rp.dataset.replyPick);
            drawnHtml = null;
            return draw();
        }
        const mo = e.target.closest('[data-more-acts]');
        if (mo && id) {
            const tk = memory.detail.get(id);
            return pickMenu(mo, { label: 'More', sections: [{ items: moreActs(tk).map(([label, value]) => ({ value, label })) }], onPick: (v) => doAct(v, id, null) });
        }
        const lv = e.target.closest('[data-level]');
        if (lv && id && lv.getAttribute('aria-pressed') !== 'true')
            setLevel(lv);
    });
    const setLevel = async (btn) => {
        const seg = btn.closest('.cw-level-seg'), was = seg.querySelector('[aria-pressed="true"]');
        const mark = (on) => seg.querySelectorAll('[data-level]').forEach((x) => { x.setAttribute('aria-pressed', String(x === on)); x.setAttribute('aria-checked', String(x === on)); });
        mark(btn);
        try {
            await companyTap(`/api/company/work/${id}/level`, { level: btn.dataset.level }, { kind: 'ticket', id, patch: { level: btn.dataset.level } });
            load();
        }
        catch (err) {
            mark(was);
            toast(err.status === 403 ? 'Only Kaush can change tickets.' : err.message);
        }
    };
    const ticketOf = (row) => memory.data?.items.find((x) => x.id === row.dataset.ticket);
    const bandRows = (row) => { const band = levelOrder(ticketOf(row)); return [...row.parentElement.children].filter((r) => { const x = ticketOf(r); return x && levelOrder(x) === band; }); };
    const beforeOf = (order, row) => {
        const next = order[order.indexOf(row) + 1];
        if (next)
            return next.dataset.ticket;
        const band = levelOrder(ticketOf(row)), shown = new Set(order.map((r) => r.dataset.ticket));
        const full = memory.data.items.filter((x) => x.stage === 'line' && levelOrder(x) === band).sort(lineSort);
        const last = Math.max(...[...shown].map((s) => full.findIndex((x) => x.id === s)));
        return full.slice(last + 1).find((x) => !shown.has(x.id))?.id || null;
    };
    const place = async (row, order) => {
        const before = beforeOf(order, row);
        const at = order.indexOf(row);
        if (at < order.length - 1)
            order[at + 1].before(row);
        else
            order[at - 1]?.after(row);
        [...row.parentElement.children].forEach((r, i) => { const n = r.querySelector('.cw-line-n span'); if (n)
            n.textContent = i + 1; });
        row.querySelector('[data-grip]')?.focus({ preventScroll: true });
        try {
            await companyTap(`/api/company/work/${row.dataset.ticket}/place`, { before }, { kind: 'place', id: row.dataset.ticket, before });
        }
        catch (e) {
            toast(e.status === 403 ? 'Only Kaush can reorder the line.' : e.message);
        }
        load();
    };
    root.addEventListener('pointerdown', (e) => {
        const g = e.target.closest('[data-grip]');
        if (!g || e.button > 0 || !memory.data)
            return;
        const row = g.closest('.cw-line-row'), rows = bandRows(row), from = rows.indexOf(row);
        if (rows.length < 2)
            return;
        e.preventDefault();
        g.setPointerCapture(e.pointerId);
        const boxes = rows.map((r) => r.getBoundingClientRect()), mids = boxes.map((b) => b.top + b.height / 2);
        const step = rows.length > 1 ? Math.abs(boxes[1].top - boxes[0].top) : boxes[0].height;
        const y0 = e.clientY;
        let to = from, moved = false;
        const move = (ev) => {
            const dy = ev.clientY - y0;
            if (!moved && Math.abs(dy) < 4)
                return;
            moved = true;
            row.classList.add('dragging');
            row.style.transform = `translateY(${dy}px)`;
            to = mids.filter((m, i) => i !== from && m < mids[from] + dy).length;
            rows.forEach((r, i) => { if (r === row)
                return; const shift = to > from ? (i > from && i <= to ? -step : 0) : (i >= to && i < from ? step : 0); r.style.transform = shift ? `translateY(${shift}px)` : ''; });
        };
        const up = () => {
            g.removeEventListener('pointermove', move);
            g.removeEventListener('pointerup', up);
            g.removeEventListener('pointercancel', up);
            rows.forEach((r) => { r.style.transform = ''; });
            row.classList.remove('dragging');
            if (to === from)
                return;
            const order = rows.filter((r) => r !== row);
            order.splice(to, 0, row);
            place(row, order);
        };
        g.addEventListener('pointermove', move);
        g.addEventListener('pointerup', up);
        g.addEventListener('pointercancel', up);
    });
    root.addEventListener('keydown', (e) => {
        const g = e.target.closest?.('[data-grip]');
        if (!g || !['ArrowUp', 'ArrowDown'].includes(e.key) || !memory.data)
            return;
        const row = g.closest('.cw-line-row'), rows = bandRows(row), from = rows.indexOf(row), to = from + (e.key === 'ArrowUp' ? -1 : 1);
        e.preventDefault();
        if (to < 0 || to >= rows.length)
            return toast(`That’s the ${to < 0 ? 'top' : 'end'} of its band; Do next and urgent tickets stay ahead.`);
        const order = rows.filter((r) => r !== row);
        order.splice(to, 0, row);
        place(row, order);
    });
    root.addEventListener('toggle', (e) => { const d = e.target.closest?.('[data-day]'); if (!d || e.target !== d || !memory.openDays)
        return; const was = memory.openDays.has(d.dataset.day); if (d.open === was)
        return; if (d.open)
        memory.openDays.add(d.dataset.day);
    else
        memory.openDays.delete(d.dataset.day); draw(); }, true);
    root.addEventListener('input', (e) => {
        if (e.target.matches('[data-idea-input]'))
            memory.idea = e.target.value;
        if (e.target.matches('[data-q]')) {
            memory.q = e.target.value.trim();
            memory.shown = 0;
            scheduleSearch();
        }
    });
    root.addEventListener('submit', async (e) => {
        const intake = e.target.closest('[data-idea-form]');
        if (intake) {
            e.preventDefault();
            if (memory.ideaSending)
                return;
            const field = intake.elements.idea, words = field.value.trim();
            if (!words)
                return field.focus();
            memory.idea = field.value;
            memory.ideaError = '';
            memory.ideaSending = true;
            draw();
            try {
                await api('POST', '/api/company/work', { ask: words, planning: true, kind: 'feature' });
                memory.idea = '';
                const savedField = content.querySelector('[data-idea-input]');
                if (savedField)
                    savedField.value = '';
                if (!gone)
                    toast('Saved in Ideas. Nobody builds it until you add it to Next.');
            }
            catch (err) {
                memory.ideaError = err.status === 403 ? 'Only Kaush can save ideas.' : err.message;
            }
            finally {
                memory.ideaSending = false;
                if (!gone) {
                    draw();
                    await load();
                    content.querySelector('[data-idea-input]')?.focus({ preventScroll: true });
                }
            }
            return;
        }
        const form = e.target.closest('[data-comment]');
        if (!form)
            return;
        e.preventDefault();
        const text = form.querySelector('textarea').value.trim();
        const t = memory.detail.get(id);
        if (!text || !t)
            return form.querySelector('textarea').focus();
        const btn = form.querySelector('[type=submit]');
        btn.disabled = true;
        try {
            if (form.dataset.replyTo === 'owner') {
                await api('POST', '/api/company/conversations', { to: t.owner.id, text: `About “${t.title}” (${t.id}): ${text}`, conversation: `${t.id}-ticket`, eventId: `work-${t.id}-${Date.now().toString(36)}` });
                toast(`Sent to ${first(t.owner)}. It reaches them as soon as they’re free.`);
            }
            else {
                await api('POST', `/api/requests/${t.id}/comment`, { text });
                toast('Sent. It’s a follow-up ticket now.');
            }
            form.querySelector('textarea').value = '';
            memory.comments.delete(id);
        }
        catch (err) {
            toast(err.status === 403 ? 'Only Kaush can send from here.' : err.message);
        }
        finally {
            btn.disabled = false;
        }
    });
    root.addEventListener('error', (e) => {
        if (e.target.matches?.('.k-ticket-shot img'))
            e.target.parentElement.remove();
        else if (e.target.matches?.('.cw-gallery img'))
            e.target.remove();
    }, true);
    const stopMore = autoLoad(root, '[data-more]', async () => { memory.shown = (memory.shown || page()) + page() * 2; if (memory.data?.paged && memory.stage && memory.shown > memory.data.items.filter(t => t.stage === memory.stage).length && memory.data.paging?.[memory.stage])
        return morePages(memory.stage); draw(); return true; });
    const stopSteps = autoLoad(root, '[data-all]', () => { all = true; draw(); });
    const stopCauseMore = autoLoad(root, '[data-cause-more]', () => { memory.causesShown.set(id, (memory.causesShown.get(id) || 20) + 20); draw(); });
    const toggleIntake = e => {
        if (gone || !root.contains(e.target))
            return;
        if (e.target.matches('[data-intake]')) {
            const changed = memory.intake.open !== e.target.open;
            memory.intake.open = e.target.open;
            if (changed) {
                if (e.target.open)
                    void loadIntake();
                else
                    draw();
            }
        }
        else if (e.target.matches('[data-filer]')) {
            const name = e.target.dataset.filer, changed = memory.intake.filers.has(name) !== e.target.open;
            if (e.target.open)
                memory.intake.filers.add(name);
            else
                memory.intake.filers.delete(name);
            if (changed)
                draw();
        }
        else if (e.target.matches('[data-cause-fold]')) {
            const changed = memory.causesOpen.has(id) !== e.target.open;
            if (e.target.open)
                memory.causesOpen.add(id);
            else
                memory.causesOpen.delete(id);
            if (changed)
                drawnHtml = null;
            if (changed)
                draw();
        }
    };
    root.addEventListener('toggle', toggleIntake, true);
    draw();
    load();
    if (!id)
        requestAnimationFrame(() => { if (!gone)
            scroller.scrollTop = memory.scroll; });
    const readPath = id ? `/api/company/work/${id}` : '/api/company/work';
    const offOpen = liveRefresh(() => !rating(root) && load(), path => path.split('?')[0] === readPath);
    const offTaps = onCompanyTaps(event => { if (event.acknowledged || event.refused)
        load(); });
    const unrate = bindRate(root, { find: (x) => (id ? memory.detail.get(id) : memory.data?.items.find((r) => r.id === x)), where: (g) => g.parentElement,
        changed: (x, saved) => { Object.assign((id ? memory.detail.get(id) : memory.data?.items.find((r) => r.id === x)) || {}, saved); load(); } });
    return () => { saveComment(); gone = true; memory.intake.loading = false; clearTimeout(searchTimer); pages.stop(); for (const stop of intakePaging.values())
        stop(); stopCauseMore(); root.removeEventListener('toggle', toggleIntake, true); offSubject(); stopShips(); stopMore(); stopSteps(); offOpen(); offTaps(); unrate(); if (!id)
        memory.scroll = scroller.scrollTop; };
}
