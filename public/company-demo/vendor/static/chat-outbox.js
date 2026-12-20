import { api } from './api.js';
import { PROMISES } from './act-state.js';
import { chatMessageId, nativeChatMessageId } from './chat-message-id.js';
const KEY = (person) => `kaushos.outbox.${person}`;
const KEEP = ['eventId', 'text', 'at', 'direct', 'state', 'id', 'error', 'sentAt', 'receivedAt', 'local', 'queueId', 'queueAt', 'copy', 'seenAt', 'lost'];
const CLOCK_SLACK = 2000;
const GIVE_UP = 45000;
const DELIVERED_FOR = 1600;
const STICK = 60000;
const SETTLED_AFTER = 5 * 60000;
const SETTLED = new Set(['delivered', 'steered', 'answered']);
const plain = (text) => String(text || '').replace(/^Kaush says:\s*/, '');
export const onItsWay = (m, now = Date.now()) => !m.lost && now - Date.parse(m.at) < SETTLED_AFTER;
export function chatOrder(settled, past, mine, turn) {
    const rows = [...settled], at = (x) => Date.parse(x.at);
    const fit = (m, slack) => { const i = rows.findIndex((x) => at(x) > at(m) + slack); if (i < 0)
        return false; rows.splice(i, 0, m); return true; };
    for (const m of past)
        if (!fit(m, 0))
            rows.push(m);
    const under = mine.filter((m) => !fit(m, CLOCK_SLACK));
    const before = turn.filter((t) => under.every((m) => at(t) < at(m) - CLOCK_SLACK));
    return [...rows, ...before, ...under, ...turn.filter((t) => !before.includes(t))];
}
export function sendState(item, now = Date.now()) {
    if (item.justDelivered)
        return 'received';
    if (!item.outbox)
        return '';
    if (item.state === 'failed')
        return 'failed';
    if (item.receivedAt)
        return 'received';
    return now - Date.parse(item.at) >= PROMISES.send.received ? 'slow' : 'sent';
}
export const held = (x) => x.kind === 'kaush' && !x.outbox && (!!x.sending || (x.delivery ? !SETTLED.has(x.delivery) : !!x.queued));
const messageKeys = x => [x.id, x.messageId].filter(Boolean).map(id => `id:${id}`).concat(x.eventId ? [`event:${x.eventId}`] : []);
export const serverQueue = (chat) => {
    const items = chat?.items || [], queue = [...(chat?.queue?.items || items.filter(held))];
    const known = new Set(queue.flatMap(messageKeys));
    for (const item of items)
        if (held(item) && !item.native && !messageKeys(item).some(key => known.has(key))) {
            queue.push(item);
            for (const key of messageKeys(item))
                known.add(key);
        }
    const delivered = new Set(items.filter(x => x.kind === 'kaush' && !x.outbox && !held(x)).flatMap(messageKeys));
    return queue.filter(x => !messageKeys(x).some(key => delivered.has(key)));
};
export function matchMine(list, chat) {
    const said = (chat?.items || []).filter((x) => x.kind === 'kaush' && !x.outbox && !held(x)), queue = serverQueue(chat);
    const out = new Map(list.map((m) => [m, { chat: null, queue: null }])), taken = new Set();
    const pick = (rows, slot) => {
        for (const m of list) {
            const o = out.get(m);
            if (o[slot])
                continue;
            const ids = [m.id, m.queueId, nativeChatMessageId(m.eventId)].filter(Boolean);
            const x = rows.find((r) => !taken.has(r) && (ids.some(id => id === r.id || id === r.messageId) || r.eventId && r.eventId === m.eventId));
            if (x) {
                taken.add(x);
                o[slot] = x;
            }
        }
    };
    pick(said, 'chat');
    pick(queue, 'queue');
    return out;
}
function load(person) {
    try {
        return JSON.parse(localStorage.getItem(KEY(person)) || '[]').filter((m) => m && typeof m.eventId === 'string' && typeof m.text === 'string');
    }
    catch {
        return [];
    }
}
export function createOutbox(person, { thread, onChange, onSent = () => { } }) {
    const list = load(person).map((m) => ({ ...m, kind: 'kaush', outbox: true, state: ['failed', 'queued', 'delivered'].includes(m.state) ? m.state : m.id ? 'sent' : 'sending' }));
    const timers = new Set();
    const receipts = new Map();
    let gone = false;
    const save = () => {
        try {
            const keep = list.map((m) => Object.fromEntries(KEEP.map((k) => [k, m[k]])));
            if (keep.length)
                localStorage.setItem(KEY(person), JSON.stringify(keep));
            else
                localStorage.removeItem(KEY(person));
        }
        catch { }
    };
    const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); if (!gone)
        fn(); }, ms); timers.add(t); };
    const changed = () => { save(); if (!gone)
        onChange(); };
    const watchReceipt = (m) => later(() => { if (list.includes(m) && !m.receivedAt && ['sending', 'sent'].includes(m.state))
        changed(); }, Math.max(0, PROMISES.send.received - (Date.now() - Date.parse(m.at))));
    const drop = (m) => { const i = list.indexOf(m); if (i >= 0)
        list.splice(i, 1); };
    const take = (item) => {
        const old = list.find((m) => m.queueId === item.id || m.id && m.id === item.messageId);
        if (old) {
            const prev = { direct: old.direct, local: old.local, state: old.state, sentAt: old.sentAt };
            Object.assign(old, { direct: true, local: true }, old.state === 'queued' ? { state: 'sent', sentAt: Date.now() } : {});
            if (item.native === true)
                old.receivedAt ||= Date.now();
            return () => Object.assign(old, prev);
        }
        const m = { kind: 'kaush', outbox: true, local: true, direct: true, text: plain(item.text), eventId: item.eventId || `now:${item.id}`, id: item.messageId || null, queueId: item.id,
            at: new Date().toISOString(), state: 'sent', sentAt: Date.now(), fresh: true };
        if (item.native === true)
            m.receivedAt = Date.now();
        list.push(m);
        watchReceipt(m);
        later(() => { m.fresh = false; }, 700);
        return () => drop(m);
    };
    async function send(m, first = Date.now(), wait = 800) {
        if (gone || m.state === 'delivered' || m.state === 'queued')
            return;
        const threadId = thread();
        if (!threadId) {
            later(() => send(m, first, wait), wait);
            return;
        }
        if (m.files) {
            if (m.files.some((f) => f.busy)) {
                later(() => send(m, Date.now(), wait), 300);
                return;
            }
            m.text = [m.text, ...m.files.filter((f) => f.path).map((f) => `[file: ${f.path}]`)].filter(Boolean).join('\n');
            delete m.files;
            if (!m.text.trim()) {
                drop(m);
                changed();
                return;
            }
            changed();
        }
        m.state = 'sending';
        m.error = '';
        try {
            const receipt = await api('POST', `/api/company/threads/${threadId}/say`, { text: m.text, eventId: m.eventId });
            if (!list.includes(m))
                return;
            if (receipt.native === true || receipt.state === 'delivered' || receipts.has(receipt.id))
                m.receivedAt ||= Date.now();
            m.id = receipt.id;
            if (m.state !== 'sending') {
                changed();
                return;
            }
            m.state = 'sent';
            m.sentAt = Date.now();
            changed();
            onSent();
        }
        catch (err) {
            if (!list.includes(m) || m.state !== 'sending')
                return;
            const refused = err.status && err.status < 500 && ![408, 425, 429].includes(err.status);
            if (refused || Date.now() - first > GIVE_UP) {
                m.state = 'failed';
                m.error = err.status === 403 ? 'Only Kaush can send here' : refused ? err.message : navigator.onLine === false ? 'No connection' : 'The PC didn’t answer';
                changed();
                return;
            }
            changed();
            later(() => send(m, first, Math.min(wait * 2, 8000)), wait);
        }
    }
    const online = () => { for (const m of list)
        if (m.state === 'failed' && m.error === 'No connection')
            send(m); };
    addEventListener('online', online);
    for (const m of list) {
        watchReceipt(m);
        if (m.state === 'sending')
            send(m);
        else if (m.state === 'delivered')
            later(() => { drop(m); changed(); }, Math.max(0, STICK - (Date.now() - (m.seenAt || 0))));
    }
    return {
        items: () => list,
        receive({ id }) {
            if (!id || gone)
                return;
            receipts.set(id, Date.now());
            if (receipts.size > 100)
                receipts.delete(receipts.keys().next().value);
            const m = list.find(m => m.id === id || m.queueId === id);
            if (!m || m.state === 'delivered')
                return;
            m.receivedAt ||= Date.now();
            m.error = '';
            if (m.state === 'failed')
                m.state = 'sent';
            changed();
        },
        began(since) {
            const at = Date.parse(since);
            if (!at || gone)
                return;
            let moved = false;
            for (const m of list)
                if (m.direct && m.state === 'sent' && !m.receivedAt && at >= Date.parse(m.at) - CLOCK_SLACK) {
                    m.receivedAt = Date.now();
                    moved = true;
                }
            if (moved)
                save();
        },
        add({ text, eventId, direct, files }) {
            const m = { kind: 'kaush', outbox: true, text, eventId, direct: !!direct, at: new Date().toISOString(), state: 'sending', fresh: true, ...(files?.length ? { files } : {}) };
            list.push(m);
            changed();
            watchReceipt(m);
            later(() => { m.fresh = false; }, 700);
            send(m);
            return m;
        },
        adopt(item) { const undo = take(item); changed(); return () => { undo(); changed(); }; },
        accepted(queueId, receipt) { const m = list.find(x => x.queueId === queueId); if (m && receipt?.id) {
            m.id = receipt.id;
            changed();
        } },
        promote(eventId) {
            const m = list.find((x) => x.eventId === eventId);
            if (!m)
                return () => { };
            const prev = { direct: m.direct, local: m.local };
            m.direct = true;
            m.local = true;
            changed();
            return () => { Object.assign(m, prev); changed(); };
        },
        mine: (eventId) => list.find((x) => x.eventId === eventId) || null,
        forget(queueId) {
            const before = list.length;
            for (const m of [...list])
                if (m.queueId === queueId)
                    drop(m);
            if (list.length !== before)
                changed();
        },
        retry(eventId) {
            const m = list.find((x) => x.eventId === eventId);
            if (!m)
                return;
            m.direct = true;
            if (m.lost) {
                Object.assign(m, { eventId: `queue:${chatMessageId()}`, id: null, lost: false, receivedAt: undefined, at: new Date().toISOString() });
            }
            send(m);
        },
        remove(eventId) { const m = list.find((x) => x.eventId === eventId); if (m) {
            drop(m);
            changed();
        } },
        settle(chat) {
            const now = Date.now();
            let moved = false;
            for (const m of list) {
                let id = m.id;
                for (const alias of chat?.queue?.aliases || [])
                    if ([id, m.queueId, nativeChatMessageId(m.eventId)].includes(alias.from))
                        id = alias.to;
                if (id !== m.id) {
                    m.id = id;
                    moved = true;
                }
            }
            for (const [m, c] of matchMine(list, chat)) {
                if (c.chat) {
                    m.missed = 0;
                    if (m.state === 'delivered')
                        continue;
                    m.state = 'delivered';
                    m.seenAt = now;
                    m.receivedAt ||= now;
                    m.error = '';
                    moved = true;
                    later(() => { drop(m); changed(); }, STICK);
                    later(changed, DELIVERED_FOR);
                }
                else if (c.queue) {
                    m.missed = 0;
                    m.queueId = c.queue.id;
                    m.copy = c.queue;
                    if (!m.receivedAt && (c.queue.native === true || chat.queue?.native === true && c.queue.native !== false && !c.queue.kept)) {
                        m.receivedAt = now;
                        moved = true;
                    }
                    if (m.state === 'sending' || m.state === 'failed') {
                        m.state = 'sent';
                        m.error = '';
                        m.sentAt = now;
                        moved = true;
                    }
                    if (!m.queueAt)
                        m.queueAt = now;
                    if (m.state === 'sent' && !m.local && !m.direct) {
                        m.state = 'queued';
                        moved = true;
                    }
                }
                else if (m.id && (chat?.queue?.lost || []).includes(m.id) && m.state !== 'failed') {
                    m.state = 'failed';
                    m.lost = true;
                    m.error = 'Didn’t arrive';
                    moved = true;
                }
                else if (m.state === 'queued' && chat?.queue && !chat.queue.unavailable) {
                    if ((chat?.queue?.native && Array.isArray(chat.queue.items)) || ++m.missed >= 2) {
                        m.state = 'sent';
                        m.direct = true;
                        m.local = true;
                        moved = true;
                    }
                }
            }
            for (const q of serverQueue(chat))
                if (q.id && q.delivery === 'sending') {
                    const m = list.find((x) => x.queueId === q.id || x.id && x.id === q.messageId);
                    if (!m || !m.local && m.state !== 'delivered' && m.state !== 'failed') {
                        take(q);
                        moved = true;
                    }
                }
            if (moved)
                changed();
        },
        place(chat) {
            const now = Date.now(), inChat = [], queued = [], hide = new Set(), fresh = new Set(), keyed = new Map(), states = new Map();
            const waiting = new Set(serverQueue(chat));
            for (const q of chat?.queue?.items || [])
                if (!waiting.has(q))
                    hide.add(q);
            for (const [m, c] of matchMine(list, chat)) {
                const key = `o:${m.eventId}`;
                if (c.queue)
                    states.set(c.queue, sendState(m, now));
                if (c.chat) {
                    if (c.queue)
                        hide.add(c.queue);
                    if (now - (m.seenAt || 0) < DELIVERED_FOR)
                        fresh.add(c.chat);
                    continue;
                }
                if (m.state === 'failed') {
                    inChat.push(m);
                    continue;
                }
                if (m.state === 'delivered') {
                    if (c.queue)
                        hide.add(c.queue);
                    inChat.push({ kind: 'kaush', id: m.id, text: m.text, at: m.at, placed: true });
                    continue;
                }
                if (c.queue) {
                    if (m.direct && m.state !== 'queued') {
                        hide.add(c.queue);
                        inChat.push(m);
                    }
                    else
                        keyed.set(c.queue, key);
                    continue;
                }
                if (m.state === 'queued') {
                    if (m.copy)
                        queued.push({ ...m.copy, key, act: sendState(m, now) });
                    continue;
                }
                if (m.direct)
                    inChat.push(m);
                else
                    queued.push({ kind: 'kaush', text: m.text, at: m.at, key, sending: true, act: sendState(m, now) });
            }
            return { inChat, queued, hide, fresh, keyed, states };
        },
        stop() { gone = true; removeEventListener('online', online); for (const t of timers)
            clearTimeout(t); timers.clear(); },
    };
}
