export class ReleaseDetails {
    constructor({ read, onChange, path = '/api/company/ships/incident', kinds = ['changes', 'attempts'] }) {
        Object.assign(this, { read, onChange, path, kinds });
        this.entries = new Map();
        this.model = '';
        this.gone = false;
    }
    sync(incidents, model) {
        if (this.model !== model) {
            this.entries.clear();
            this.model = model;
        }
        const present = new Set();
        for (const incident of incidents) {
            if (!incident.paged || incident.modelFilter !== model)
                continue;
            present.add(incident.id);
            const previous = this.entries.get(incident.id);
            if (previous?.revision === incident.revision)
                continue;
            const entry = { revision: incident.revision };
            for (const kind of this.kinds)
                entry[kind] = {
                    rows: previous?.[kind].rows || incident[kind] || [], total: incident.counts[kind], next: null, loadedRevision: null, pending: false, error: false,
                };
            this.entries.set(incident.id, entry);
        }
        for (const id of this.entries.keys())
            if (!present.has(id))
                this.entries.delete(id);
    }
    view(incident) {
        const entry = this.entries.get(incident.id);
        return !incident.paged || !entry ? incident : { ...incident, ...Object.fromEntries(this.kinds.map(kind => [kind, entry[kind].rows])), detailState: entry };
    }
    async load(id, kind, { more = false, retry = false } = {}) {
        const entry = this.entries.get(id), state = entry?.[kind];
        if (this.gone || !state || state.pending || state.error && !retry)
            return;
        const complete = state.loadedRevision === entry.revision;
        if (!more && complete || more && complete && !state.next)
            return;
        const cursor = more && complete ? state.next : null;
        const query = new URLSearchParams({ id, kind, model: this.model, revision: entry.revision, limit: '20' });
        if (cursor)
            query.set('cursor', cursor);
        state.pending = true;
        state.error = false;
        this.onChange();
        try {
            const page = await this.read(this.path + '?' + query);
            if (this.gone || this.entries.get(id) !== entry)
                return;
            if (page.revision !== entry.revision)
                throw Error('The release issue changed.');
            const key = row => kind === 'attempts' ? `${row.releaseId || row.requestId || row.commit}:${row.at}` : row.id || row.requestId || row.title;
            state.rows = cursor ? [...new Map([...state.rows, ...page.items].map(row => [key(row), row])).values()] : page.items;
            state.next = page.nextCursor;
            state.total = page.total;
            state.loadedRevision = entry.revision;
        }
        catch {
            if (!this.gone && this.entries.get(id) === entry)
                state.error = true;
        }
        finally {
            if (!this.gone && this.entries.get(id) === entry) {
                state.pending = false;
                this.onChange();
            }
        }
    }
    close() { this.gone = true; this.entries.clear(); }
}
export class ReleaseIncidentDetails extends ReleaseDetails {
}
export class ReleaseTicketDetails extends ReleaseDetails {
    constructor(options) { super({ ...options, path: '/api/company/ships/tickets', kinds: ['tickets'] }); }
}
