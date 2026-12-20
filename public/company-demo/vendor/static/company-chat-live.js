import { PROMISES } from './act-state.js';
const stamp = p => Math.max(Date.parse(p?.at) || 0, Date.parse(p?.workingSince) || 0);
const state = p => JSON.stringify([p?.working, p?.workingSince, p?.waiting, p?.wait || null, p?.status, p?.ended || null]);
export const chatPersonKey = p => JSON.stringify([p?.threadId, stamp(p), state(p), p?.proposalRevision]);
const newerProposals = (data, row) => !!data?.person && data.person.id === row?.id && Number.isSafeInteger(row?.proposalRevision) && row.proposalRevision > (data.person.proposalRevision ?? -1);
export function chatReplyDue(items = [], queue = {}) {
    const usable = x => !['failed', 'cancelled'].some(state => state === x.delivery || state === x.state);
    const latest = rows => Math.max(0, ...rows.map(x => Date.parse(x.at) || 0));
    const sent = latest(items.filter(x => x.kind === 'kaush' && usable(x)));
    const reply = latest(items.filter(x => x.kind === 'them'));
    const pending = Math.max(sent > reply ? sent : 0, latest((queue.items || []).filter(usable)));
    return pending ? pending + PROMISES.send.working : 0;
}
export function chatReplyStatus(person, items = [], queue = {}, now = Date.now()) {
    const queued = queue.items || [];
    if (queued.length && queue.sendAll === false)
        return 'Your message is waiting. Turn on Send all when you’re ready.';
    return '';
}
const current = (data, row) => !!data?.person && !!row && row.threadId === data.person.threadId && stamp(row) >= stamp(data.person);
export function chatNeedsRefresh(data, row) {
    if (!data?.person || !row)
        return false;
    if (row.threadId !== data.person.threadId)
        return true;
    if (newerProposals(data, row))
        return true;
    if (!current(data, row))
        return false;
    const newest = Math.max(0, ...(data.items || []).map(item => Date.parse(item.at) || 0));
    return state(row) !== state(data.person) || Date.parse(row.at) > newest + 1000;
}
export function chatWithPerson(data, row) {
    const proposals = newerProposals(data, row) ? { proposals: row.proposals, proposalRevision: row.proposalRevision } : null;
    if (!current(data, row))
        return proposals ? { ...data, person: { ...data.person, ...proposals } } : data;
    const items = row.working ? data.items : data.items.map(item => item.kind === 'work' && item.active ? { ...item, active: false } : item);
    const status = row.working ? 'running' : 'idle';
    if (!proposals && state(row) === state(data.person) && stamp(row) === stamp(data.person) && data.thread?.status === status && items.every((item, i) => item === data.items[i]))
        return data;
    return { ...data, person: { ...data.person, ...row, proposals: data.person.proposals, proposalRevision: data.person.proposalRevision, ...proposals, ended: row.ended ?? null, wait: row.wait ?? null }, thread: data.thread ? { ...data.thread, status } : data.thread, items };
}
export function chatSaid(data, event) {
    const item = event?.item;
    if (!data?.items || !item?.at || event.threadId !== data.person?.threadId)
        return data;
    const at = data.items.findIndex(row => row.kind === 'them' && row.at === item.at);
    if (at >= 0) {
        if (String(data.items[at].text || '').length >= String(item.text || '').length)
            return data;
        return { ...data, items: data.items.map((row, i) => i === at ? { ...row, text: item.text } : row) };
    }
    return { ...data, items: [...data.items, { ...item, said: true }].sort((a, b) => String(a.at).localeCompare(String(b.at))) };
}
const itemKey = item => item.kind === 'shipped' && item.request ? `shipped|${item.request}` : `${item.kind}|${item.id || item.at}`;
export function chatKeep(previous, next) {
    const kept = chatKept(previous, next);
    const newest = Math.max(0, ...(kept?.items || []).filter(row => row.kind === 'them').map(row => Date.parse(row.at) || 0));
    const ahead = previous?.person?.threadId === next?.person?.threadId ? (previous?.items || []).filter(item => item.kind === 'them' && (item.said || (Date.parse(item.at) || 0) > newest) && !kept?.items?.some(row => row.kind === 'them' && row.at === item.at)) : [];
    const steady = settleProposals(ahead.length ? { ...kept, items: [...kept.items, ...ahead].sort((a, b) => String(a.at).localeCompare(String(b.at))) } : kept);
    return steady?.queue?.unavailable && previous?.queue && !previous.queue.unavailable && previous.person?.threadId === next?.person?.threadId ? { ...steady, queue: previous.queue } : steady;
}
function holdCards(previous, next) {
    const was = new Map(previous.items.map(item => [itemKey(item), item]));
    const seen = new Map(previous.items.flatMap(item => (item.proposals || []).filter(p => p.viewed).map(p => [p.version || p.url, p.viewed])));
    let changed = false;
    let items = next.items.map(item => {
        const old = was.get(itemKey(item));
        let row = item;
        for (const key of ['proposals', 'subagents', 'files', 'actions'])
            if (old?.[key]?.length && !row[key]?.length)
                row = { ...row, [key]: old[key] };
        if (row.proposals?.some(p => seen.has(p.version || p.url) && !p.viewed))
            row = { ...row, proposals: row.proposals.map(p => seen.has(p.version || p.url) && !p.viewed ? { ...p, viewed: seen.get(p.version || p.url) } : p) };
        if (row !== item)
            changed = true;
        return row;
    });
    return changed ? { ...next, items } : next;
}
function settleProposals(next) {
    if (!next?.items)
        return next;
    const latest = new Map();
    let changed = false;
    const items = next.items;
    for (const item of items)
        for (const p of item.proposals || [])
            if (!latest.has(p.url) || p.at > latest.get(p.url).at)
                latest.set(p.url, p);
    const settled = items.map(item => {
        if (!item.proposals?.some(p => !p.viewed && latest.get(p.url)?.at > p.at))
            return item;
        changed = true;
        return { ...item, proposals: item.proposals.map(p => !p.viewed && latest.get(p.url)?.at > p.at ? { ...p, viewed: latest.get(p.url).at, superseded: true } : p) };
    });
    return changed ? { ...next, items: settled } : next;
}
function chatKept(previous, next) {
    if (!previous?.items?.length || !next?.items || previous.person?.threadId !== next.person?.threadId)
        return next;
    const spoken = item => item.kind === 'them' || item.kind === 'kaush';
    const lostWords = previous.items.some(spoken) && !next.items.some(spoken);
    const first = Date.parse(previous.items[0]?.at) || 0, from = item => (Date.parse(item.at) || 0) >= first;
    if (lostWords || next.partial) {
        const seen = new Set(previous.items.map(itemKey)), fresh = next.items.filter(item => !seen.has(itemKey(item)) && from(item));
        return { ...previous, partial: true, items: [...previous.items, ...fresh].sort((a, b) => String(a.at).localeCompare(String(b.at))) };
    }
    const oldest = Date.parse(next.items[0]?.at);
    if (!Number.isFinite(oldest))
        return next;
    const seen = new Set(next.items.map(itemKey));
    const lost = previous.items.filter(item => ['work', 'shipped', 'subagent-finished'].includes(item.kind) && Date.parse(item.at) >= oldest && !seen.has(itemKey(item)));
    const merged = lost.length ? { ...next, items: [...next.items.filter(from), ...lost].sort((a, b) => String(a.at).localeCompare(String(b.at))) } : next;
    const steady = holdCards(previous, merged);
    if (!next.earlier)
        return steady;
    const kept = previous.items.filter(item => Date.parse(item.at) <= oldest && !seen.has(itemKey(item)) && !item.active && !item.outbox);
    return kept.length ? { ...steady, items: [...kept, ...steady.items], earlier: Math.max(0, next.earlier - kept.length) } : steady;
}
