import { api, companyTap, onCompanyTaps, companyTaps } from './api.js';
import { projectTap } from './company-tap-device.js';
import { live, liveRefresh } from './live.js';
import { navigate, onRoute } from './router.js';
import { toast } from './ui.js';
export const BASE = '/apps/company';
export const first = (p) => String(p.name || '').split(' ')[0];
export const personHref = (p) => (p.id === 'JANE' ? `${BASE}/jane` : `${BASE}/${p.id}`);
export const cache = { people: null, at: 0, unread: 0, stale: false, complete: false, revision: null, totals: null };
const PEOPLE_KEY = 'kaushos.company.people.v1';
try {
    const kept = JSON.parse(localStorage.getItem(PEOPLE_KEY) || 'null');
    if (Array.isArray(kept?.people)) {
        cache.people = kept.people;
        cache.unread = kept.unread || 0;
        cache.stale = true;
    }
}
catch { }
const subs = new Set();
if (cache.people)
    Object.assign(cache, companyTaps.project('/api/company/people', cache));
let inflight = null, lastPeople = null, keepText = null;
const personText = new WeakMap();
const keepLater = (text) => {
    const ask = !keepText;
    keepText = text;
    if (!ask)
        return;
    const save = () => { try {
        if (keepText.length < 400000)
            localStorage.setItem(PEOPLE_KEY, keepText);
    }
    catch { } keepText = null; };
    if (typeof requestIdleCallback === 'function')
        requestIdleCallback(save, { timeout: 5000 });
    else
        setTimeout(save, 1000);
};
const PEOPLE_PAGE = '/api/company/people?view=pages';
const TURN_MARGIN = 3000, TURN_KEEP = 20000;
const turns = new Map();
const proposalHeads = new Map();
const proposalRevision = p => Number.isSafeInteger(p?.proposalRevision) ? p.proposalRevision : -1;
function overProposals(r) {
    const current = new Map((cache.stale ? [] : cache.people || []).map(p => [p.id, p]));
    r.people = r.people.map(p => {
        const chat = proposalHeads.get(p.id), row = current.get(p.id), known = proposalRevision(chat) > proposalRevision(row) ? chat : row;
        if (chat && proposalRevision(p) >= proposalRevision(chat))
            proposalHeads.delete(p.id);
        return known && proposalRevision(known) > proposalRevision(p) ? { ...p, proposals: known.proposals, proposalRevision: known.proposalRevision } : p;
    });
    r.people = companyTaps.project('/api/company/people', { people: r.people }).people;
}
export function acceptChatProposals(person) {
    if (!Array.isArray(person?.proposals) || proposalRevision(person) < 0)
        return;
    const at = cache.people?.findIndex(p => p.id === person.id) ?? -1, row = cache.people?.[at], head = proposalHeads.get(person.id);
    const known = proposalRevision(head) > proposalRevision(row) ? head : row;
    if (proposalRevision(known) > person.proposalRevision)
        return;
    if (proposalRevision(known) === person.proposalRevision && JSON.stringify(known.proposals) === JSON.stringify(person.proposals))
        return;
    proposalHeads.set(person.id, { proposals: person.proposals, proposalRevision: person.proposalRevision });
    if (!row)
        return;
    const updated = { ...row, proposals: person.proposals, proposalRevision: person.proposalRevision };
    cache.people = companyTaps.project('/api/company/people', { people: cache.people.map((p, i) => i === at ? updated : p) }).people;
    personText.set(cache.people[at], JSON.stringify(cache.people[at]));
    lastPeople = null;
    subs.forEach(fn => fn(cache));
}
const turnRow = (p, t) => ({ ...p, working: t.working, workingSince: t.since, at: t.at, ...(t.working ? { ended: null, waiting: false, wait: null } : { finishedAt: t.at }) });
function overTurns(r) {
    if (!turns.size)
        return;
    const built = Date.parse(r.at) || Date.now();
    for (const [id, t] of turns)
        if (Date.now() - t.heard > TURN_KEEP || built >= Date.parse(t.at) + TURN_MARGIN)
            turns.delete(id);
    r.people = r.people.map(p => { const t = turns.get(p.id); return t && (p.working !== t.working || p.workingSince !== t.since) ? turnRow(p, t) : p; });
}
export function acceptTurn(t) {
    if (!t?.id)
        return;
    turns.set(t.id, { ...t, heard: Date.now() });
    const age = Date.now() - Date.parse(t.at);
    if (age >= 0 && age <= 120000)
        globalThis.kaushosSpeed?.event('turn_ms', 'none', Math.round(age));
    const i = cache.people?.findIndex(p => p.id === t.id) ?? -1, p = cache.people?.[i];
    if (!p || p.working === t.working && p.workingSince === t.since)
        return;
    cache.people[i] = turnRow(p, t);
    subs.forEach(fn => fn(cache));
}
function acceptPeople(r, { complete = true, baseline = [], stale = false } = {}) {
    overProposals(r);
    overTurns(r);
    if (Array.isArray(r.order)) {
        const positions = new Map(r.order.map((id, i) => [id, i]));
        r.people = [...r.people].sort((a, b) => (positions.get(a.id) ?? positions.size) - (positions.get(b.id) ?? positions.size));
    }
    const wasComplete = cache.complete;
    cache.complete = complete;
    cache.revision = r.revision || null;
    cache.totals = r.totals || null;
    const rows = r.people.map((p) => JSON.stringify(p));
    const text = `{"people":[${rows.join(',')}],"unread":${JSON.stringify(r.unread ?? 0)}}`;
    if (text === lastPeople && !cache.stale) {
        cache.at = Date.now();
        cache.stale = stale;
        if (complete && !wasComplete)
            keepLater(text);
        return cache;
    }
    lastPeople = text;
    const before = new Map((cache.stale ? [] : [...baseline, ...(cache.people || [])]).map((p) => [p.id, p]));
    r.people = r.people.map((p, i) => { const was = before.get(p.id); if (was && personText.get(was) === rows[i])
        return was; personText.set(p, rows[i]); return p; });
    for (const p of r.people) {
        const previous = before.get(p.id);
        if (previous === p)
            continue;
        const here = globalThis.companyDemoLocation.pathname.toUpperCase() === `${BASE}/${p.id}`.toUpperCase();
        if (!cache.stale && previous && p.answer?.unread && p.answer.turn !== previous.answer?.turn && !here) {
            toast(`${first(p)} answered you.`, { label: 'Open', run: () => navigate(`${personHref(p)}#answer`) });
        }
    }
    cache.people = r.people;
    cache.unread = r.unread;
    cache.at = Date.now();
    cache.stale = stale;
    if (complete)
        keepLater(text);
    subs.forEach((fn) => fn(cache));
    return cache;
}
export function loadPeople({ shown = false } = {}) {
    const token = shown && cache.people ? globalThis.kaushosSpeed?.capture?.() : undefined;
    inflight ||= (async () => {
        let head = await api('GET', PEOPLE_PAGE, undefined, { awaitFresh: true });
        if (!head.paged)
            return acceptPeople(head);
        if (cache.complete && cache.revision) {
            const revision = cache.revision;
            if (revision !== head.revision)
                head = await api('GET', `${PEOPLE_PAGE}&revision=${encodeURIComponent(revision)}`, undefined, { fresh: true });
            if (!head.reset) {
                const removed = new Set(head.removed || []), people = new Map((cache.people || []).filter(p => !removed.has(p.id)).map(p => [p.id, p]));
                for (const p of [...head.people, ...head.changes || []])
                    people.set(p.id, p);
                return acceptPeople({ ...head, people: [...people.values()] });
            }
        }
        const kept = cache.people || [], wasStale = cache.stale, baseline = wasStale ? [] : kept, people = new Map();
        let page = head;
        for (;;) {
            for (const p of page.people)
                people.set(p.id, p);
            const visible = page.next ? new Map([...kept.map(p => [p.id, p]), ...people]) : people;
            acceptPeople({ ...head, people: [...visible.values()] }, { complete: !page.next, baseline, stale: !!page.next && wasStale });
            if (!page.next)
                return cache;
            page = await api('GET', `${PEOPLE_PAGE}&cursor=${encodeURIComponent(page.next)}`, undefined, { fresh: true });
        }
    })().finally(() => (inflight = null));
    if (token !== undefined)
        globalThis.kaushosSpeed?.ready?.(PEOPLE_PAGE, token, 'copy');
    return inflight;
}
export function onPeople(fn) {
    subs.add(fn);
    return () => subs.delete(fn);
}
export function markRead(id, at) {
    const i = cache.people?.findIndex((x) => x.id === id) ?? -1, p = cache.people?.[i];
    if (!p?.unread && !p?.answer?.unread)
        return Promise.resolve();
    const readAt = at || new Date().toISOString();
    return companyTap(`/api/company/people/${id}/read`, { at: readAt }, { kind: 'read', id, turn: p?.answer?.turn, at: readAt }).catch(() => { });
}
export function markProposalViewed(id, url, version) {
    const at = new Date().toISOString();
    return companyTap(`/api/company/people/${id}/proposal-viewed`, { url, at, ...(version ? { version } : {}) }, { kind: 'proposal', id, url, at, ...(version ? { version } : {}) });
}
onCompanyTaps(event => {
    if (event.queued && cache.people) {
        Object.assign(cache, projectTap('/api/company/people', cache, event.queued.effect).value);
        subs.forEach(fn => fn(cache));
    }
    if (event.acknowledged || event.refused)
        loadPeople().catch(() => { });
    if (event.refused) {
        event.error.companyTapRefusal = true;
        toast(event.error.message);
    }
});
liveRefresh(() => loadPeople(), path => path.split('?')[0] === '/api/company/people');
live.on('turn', acceptTurn);
loadPeople().catch(() => { });
const CHAT_PATH = /^\/(?:chat|jane)(?:\/(?:new|\d{8}-\d{6}-[a-f0-9]{4}))?$/;
export let cameFrom = '/';
onRoute((path) => { if (!CHAT_PATH.test(path))
    cameFrom = path; });
export const recentAudio = new Map();
live.on('jane', ev => {
    if (ev.type !== 'audio')
        return;
    const events = recentAudio.get(ev.turn) || [];
    recentAudio.set(ev.turn, [...events, ev].slice(-200));
    while (recentAudio.size > 40)
        recentAudio.delete(recentAudio.keys().next().value);
});
