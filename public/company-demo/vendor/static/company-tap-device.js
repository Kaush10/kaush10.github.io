import { DeviceActions } from './device-actions.js';
const KEY = 'kaushos.company.taps.v1';
export class CompanyTapDevice extends DeviceActions {
    constructor(options) {
        super({ ...options, key: KEY, words: { locked: 'Unlock this device before saving a Company change.', full: 'Reconnect to send the waiting Company changes first.' } });
    }
    project(path, value, checked = 0, observe = false) {
        if (!value || !path.startsWith('/api/company/'))
            return value;
        path = path.split('?')[0];
        let out = value, changed = false;
        const rows = this.all();
        for (const row of rows) {
            if (row.scope !== this.scope())
                continue;
            const applied = projectTap(path.split('?')[0], out, row.effect);
            if (!applied.relevant)
                continue;
            const observable = row.effect.kind !== 'ticket' || Object.keys(row.effect.patch).length > 0;
            if (observe && !row.ack && observable && checked > row.at && applied.matches) {
                row.ack = this.now();
                row.settled[path] = checked;
                changed = true;
                this.waiters.get(row.id)?.resolve({ ok: true, observed: true });
                this.waiters.delete(row.id);
            }
            if (observe && row.ack && checked > row.ack && !row.settled[path]) {
                row.settled[path] = row.ack;
                changed = true;
            }
            if (!row.settled[path] || checked <= row.settled[path])
                out = applied.value;
        }
        if (changed)
            this.save(rows);
        return out;
    }
}
export function tapTicket(t, patch) {
    const next = { ...t, ...patch }, who = t.owner?.name ? String(t.owner.name).split(' ')[0] : 'Its owner';
    const words = {
        queued: ['Waiting for an owner', 'plain', 'The company gives it an owner within a few minutes'],
        next: ['Up next', 'plain', `${who} picks it up next`],
        planning: ['Ideas', 'plan', 'Nobody builds it until you or the CEO add it to Next'],
        cancelled: ['Cancelled', 'plain', 'You cancelled this ticket.'],
    }[patch.state];
    if (words)
        [next.label, next.tone, next.line] = words;
    if (words)
        next.workingSince = null;
    if (patch.priority === 'next' && next.owner && !['planning', 'cancelled', 'shipped'].includes(next.state))
        next.line = `You put it first: ${who} starts it next`;
    return next;
}
export function projectTap(path, value, e) {
    let relevant = false, matches = true;
    const sameProposal = x => x.url === e.url && (e.version ? x.version === e.version : !x.revisionAt || x.revisionAt <= e.at);
    const person = p => {
        if (!p || p.id !== e.id)
            return p;
        if (e.kind === 'proposal') {
            relevant = true;
            matches &&= !(p.proposals || []).some(sameProposal);
            return { ...p, proposals: (p.proposals || []).filter(x => !sameProposal(x)) };
        }
        if (e.kind === 'pin' && 'pinned' in p) {
            relevant = true;
            matches &&= p.pinned === e.on;
            return { ...p, pinned: e.on };
        }
        if (e.kind === 'read') {
            if (p.answer?.turn && e.turn && p.answer.turn !== e.turn)
                return p;
            if (!e.turn && Date.parse(p.answer?.completedAt || p.answer?.at) > Date.parse(e.at))
                return p;
            relevant = true;
            matches &&= !p.answer?.unread && !p.unread;
            return { ...p, unread: 0, ...(p.answer ? { answer: { ...p.answer, unread: false } } : {}) };
        }
        if (e.kind === 'stop' && p.threadId === e.thread) {
            relevant = true;
            matches &&= !p.working;
        }
        return p;
    };
    const ticket = t => {
        if (e.kind !== 'ticket' || t?.id !== e.id)
            return t;
        relevant = true;
        matches &&= Object.entries(e.patch).every(([k, v]) => t[k] === v);
        return tapTicket(t, e.patch);
    };
    let out = { ...value };
    if (Array.isArray(value.people))
        out.people = value.people.map(person);
    if (value.person)
        out.person = person(value.person);
    if (path === '/api/company/people' && e.kind === 'read' && relevant)
        out.unread = out.people.reduce((n, p) => n + (p.unread || 0), 0);
    if (/\/people\/[^/]+\/chat$/.test(path) && value.person?.id === e.id) {
        if (e.kind === 'pin') {
            relevant = true;
            matches &&= value.pinnedChat === e.on;
            out.pinnedChat = e.on;
        }
        if (e.kind === 'proposal')
            out.items = (value.items || []).map(it => ({ ...it, ...(it.proposals ? { proposals: it.proposals.map(x => {
                        if (!sameProposal(x))
                            return x;
                        relevant = true;
                        matches &&= !!x.viewed;
                        return { ...x, viewed: x.viewed || e.at };
                    }) } : {}) }));
        if (e.kind === 'stop' && value.person.threadId === e.thread) {
            out.items = (value.items || []).map(it => it.kind === 'work' && it.active ? { ...it, waitReason: 'Stopping' } : it);
            if (value.person.working && !out.items.some(it => it.kind === 'work' && it.active))
                out.items.push({ kind: 'work', active: true, at: value.person.workingSince, steps: [], waitReason: 'Stopping' });
        }
    }
    if (e.kind === 'hold' && value.person?.id === e.id && 'probation' in value) {
        relevant = true;
        matches &&= !value.probation?.hold;
        out.probation = value.probation ? { ...value.probation, hold: null } : value.probation;
    }
    if (path.startsWith('/api/company/work')) {
        if (Array.isArray(value.items))
            out.items = value.items.map(ticket);
        if (Array.isArray(value.changes))
            out.changes = value.changes.map(ticket);
        out = ticket(out);
        if (e.kind === 'place' && Array.isArray(out.items)) {
            const row = out.items.find(t => t.id === e.id);
            if (row) {
                const rest = out.items.filter(t => t !== row), at = e.before ? rest.findIndex(t => t.id === e.before) : rest.length;
                if (at >= 0) {
                    relevant = true;
                    matches &&= out.items.indexOf(row) === at;
                    rest.splice(at, 0, row);
                    out.items = rest.map((t, i) => ({ ...t, linePosition: i }));
                }
            }
        }
    }
    return { value: out, relevant, matches };
}
