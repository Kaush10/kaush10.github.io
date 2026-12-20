export const ACTION_SEND_TIMEOUT_MS = 45000;
export class DeviceActions {
    constructor({ key, words, storage, scope, send, now = Date.now, uuid = () => crypto.randomUUID(), changed = () => { }, dropOnAck = false, sendTimeoutMs = ACTION_SEND_TIMEOUT_MS }) {
        Object.assign(this, { key, words, storage, scope, send, now, uuid, changed, dropOnAck, sendTimeoutMs });
        this.waiters = new Map();
    }
    all() { try {
        const rows = JSON.parse(this.storage.getItem(this.key) || '[]');
        return Array.isArray(rows) ? rows : [];
    }
    catch {
        return [];
    } }
    rows() { return this.all().filter(row => row.scope === this.scope()); }
    save(rows, event = {}) { this.storage.setItem(this.key, JSON.stringify(rows)); this.changed(event); }
    enqueue(path, body, effect) {
        const scope = this.scope();
        if (!scope)
            throw Error(this.words.locked);
        const rows = this.all().filter(row => !row.ack || this.now() - row.at < 7 * 864e5);
        if (rows.filter(row => !row.ack).length >= 64)
            throw Error(this.words.full);
        while (rows.length >= 256) {
            const i = rows.findIndex(row => row.ack);
            if (i < 0)
                break;
            rows.splice(i, 1);
        }
        const row = { id: this.uuid(), scope, path, body: body || {}, effect, at: this.now(), settled: {} };
        const done = new Promise((resolve, reject) => this.waiters.set(row.id, { resolve, reject }));
        try {
            this.save([...rows, row], { queued: row });
        }
        catch (error) {
            this.waiters.delete(row.id);
            throw error;
        }
        void this.flush();
        return done;
    }
    async flush() {
        if (this.running)
            return;
        this.running = true;
        try {
            for (const row of this.rows().filter(row => !row.ack)) {
                if (row.scope !== this.scope())
                    break;
                if (this.now() - row.at >= 7 * 864e5) {
                    if (!this.dropOnAck)
                        continue;
                    const error = Error(this.words.expired);
                    this.save(this.all().filter(r => r.id !== row.id), { refused: row, error });
                    this.waiters.get(row.id)?.reject(error);
                    this.waiters.delete(row.id);
                    continue;
                }
                try {
                    let timer;
                    const deadline = new Promise((_, reject) => {
                        timer = setTimeout(() => reject(Object.assign(Error('The PC has not confirmed this change.'), { status: 408 })), this.sendTimeoutMs);
                        timer.unref?.();
                    });
                    let result;
                    try {
                        result = await Promise.race([Promise.resolve().then(() => this.send(row)), deadline]);
                    }
                    finally {
                        clearTimeout(timer);
                    }
                    if (row.scope !== this.scope())
                        break;
                    this.save(this.dropOnAck ? this.all().filter(r => r.id !== row.id) : this.all().map(r => r.id === row.id ? { ...r, ack: this.now(), result } : r), { acknowledged: row, result });
                    this.waiters.get(row.id)?.resolve(result);
                    this.waiters.delete(row.id);
                }
                catch (error) {
                    if (!error.status || error.status >= 500 || [401, 408, 429].includes(error.status))
                        break;
                    if (row.scope !== this.scope())
                        break;
                    this.save(this.all().filter(r => r.id !== row.id), { refused: row, error });
                    this.waiters.get(row.id)?.reject(error);
                    this.waiters.delete(row.id);
                }
            }
        }
        finally {
            this.running = false;
        }
    }
}
