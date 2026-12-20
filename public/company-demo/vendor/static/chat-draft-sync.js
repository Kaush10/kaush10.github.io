const PREFIX = 'kos.chat.draft.', META = 'kos.chat.draft-sync.';
const valid = key => /^(company|jane|employee|thread):/.test(key);
export const hasChatDraft = draft => !!(draft?.text?.trim() || draft?.staged?.some(file => file.path && !file.busy));
export class DraftMemory {
    constructor({ storage = () => globalThis.localStorage, warn = () => { } } = {}) {
        this.storage = storage;
        this.warn = warn;
        this.drafts = new Map();
        this.snapshots = new Map();
        this.meta = new Map();
        this.listeners = new Set();
        this.pushes = new Map();
        this.ready = false;
    }
    read(prefix, key, fallback) { try {
        return JSON.parse(this.storage()?.getItem(prefix + key)) || fallback;
    }
    catch {
        return fallback;
    } }
    write(prefix, key, value) { try {
        this.storage().setItem(prefix + key, JSON.stringify(value));
        return true;
    }
    catch {
        return false;
    } }
    get(key) { if (!this.drafts.has(key)) {
        const draft = this.read(PREFIX, key, { text: '', staged: [] });
        this.drafts.set(key, draft);
        this.snapshots.set(key, JSON.stringify(draft));
    } return this.drafts.get(key); }
    version(key) { if (!this.meta.has(key))
        this.meta.set(key, this.read(META, key, { revision: 0, dirty: false })); return this.meta.get(key); }
    notify(key, remote = false) { for (const fn of this.listeners)
        fn(key, remote); }
    on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
    warnOnce(text) { if (this.warning !== text) {
        this.warning = text;
        this.warn(text);
    } }
    save(key, value) {
        this.get(key);
        const encoded = JSON.stringify(value), changed = this.snapshots.get(key) !== encoded;
        this.drafts.set(key, value);
        this.snapshots.set(key, encoded);
        const persisted = this.write(PREFIX, key, value);
        if (changed) {
            const meta = this.version(key);
            meta.dirty = true;
            meta.conflict = false;
            this.write(META, key, meta);
            this.notify(key);
            this.schedule();
        }
        return persisted;
    }
    schedule() { if (!this.request || this.timer)
        return; this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, 250); }
    connect(request) { this.request = request; this.ready = false; return this.refresh(); }
    disconnect() { this.request = null; clearTimeout(this.timer); this.timer = null; }
    async refresh() {
        if (!this.request)
            return;
        if (this.loading)
            return this.loading;
        this.loading = (async () => {
            try {
                const { drafts } = await this.request('GET', '/api/chat/drafts');
                if (!Array.isArray(drafts))
                    throw Error('Drafts unavailable');
                this.ready = true;
                const present = new Set();
                for (const record of drafts) {
                    present.add(record.key);
                    this.get(record.key);
                    const meta = this.version(record.key);
                    if (meta.dirty || record.revision < meta.revision)
                        continue;
                    const changed = JSON.stringify(this.get(record.key)) !== JSON.stringify(record.draft);
                    this.drafts.set(record.key, record.draft);
                    this.write(PREFIX, record.key, record.draft);
                    this.snapshots.set(record.key, JSON.stringify(record.draft));
                    meta.revision = record.revision;
                    meta.dirty = false;
                    this.write(META, record.key, meta);
                    if (changed)
                        this.notify(record.key, true);
                }
                const keys = new Set(this.drafts.keys());
                try {
                    const storage = this.storage();
                    for (let i = 0; i < storage.length; i++) {
                        const key = storage.key(i);
                        if (key?.startsWith(PREFIX))
                            keys.add(key.slice(PREFIX.length));
                    }
                }
                catch { }
                for (const key of keys)
                    if (valid(key) && !present.has(key) && hasChatDraft(this.get(key))) {
                        const meta = this.version(key);
                        meta.dirty = true;
                        meta.revision = 0;
                        this.write(META, key, meta);
                    }
            }
            catch (error) {
                if (error.status === 403)
                    this.request = null;
            }
        })();
        try {
            await this.loading;
        }
        finally {
            this.loading = null;
        }
        if (this.request)
            await this.flush();
    }
    async flush() {
        if (!this.request)
            return;
        if (this.loading)
            await this.loading;
        if (!this.ready)
            return;
        await Promise.all([...this.drafts.keys()].filter(key => valid(key) && this.version(key).dirty && !this.version(key).conflict).map(key => this.push(key)));
    }
    async push(key) {
        if (this.pushes.has(key))
            return this.pushes.get(key);
        let retryLatest = false;
        const work = (async () => {
            this.get(key);
            const encoded = this.snapshots.get(key), value = JSON.parse(encoded), meta = this.version(key), revision = meta.revision;
            try {
                const result = await this.request('POST', '/api/chat/drafts', { key, revision, draft: value }, { invalidatesReads: false, keepalive: JSON.stringify(value).length < 15000 });
                meta.revision = result.record.revision;
                if (result.saved) {
                    meta.dirty = this.snapshots.get(key) !== encoded;
                    meta.conflict = false;
                    retryLatest = meta.dirty;
                    this.warning = null;
                }
                else {
                    meta.dirty = true;
                    meta.conflict = true;
                    this.warnOnce('This chat changed on another device. Your draft is kept here; edit it to save this version.');
                }
                this.write(META, key, meta);
            }
            catch (error) {
                if (error.status !== 403)
                    this.warnOnce('The PC has not saved this draft yet. It is kept on this device.');
            }
        })();
        this.pushes.set(key, work);
        try {
            await work;
        }
        finally {
            this.pushes.delete(key);
        }
        if (this.request && retryLatest)
            this.schedule();
    }
}
