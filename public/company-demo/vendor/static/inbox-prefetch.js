import { api } from './api.js';
import { cacheScope, cacheEpoch } from './read-cache.js';
const reads = new Map();
let identity;
const FRESH = 30000;
export function inboxItem(id) {
    if (!id)
        return Promise.reject(new Error('No card'));
    const current = `${cacheScope()}:${cacheEpoch()}`;
    if (current !== identity) {
        reads.clear();
        identity = current;
    }
    const hit = reads.get(id);
    if (hit && Date.now() - hit.at < FRESH)
        return hit.read;
    const read = api('GET', `/api/inbox/${id}`);
    read.catch(() => reads.delete(id));
    reads.set(id, { read, at: Date.now() });
    return read;
}
