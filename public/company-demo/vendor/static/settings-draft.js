const KEY = 'kaushos.settings.draft';
const read = () => { try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v.filter((e) => e && typeof e.id === 'string' && typeof e.group === 'string') : [];
}
catch {
    return [];
} };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function createDraft() {
    const entries = new Map(read().map((e) => [e.id, e]));
    const listeners = new Set(), savers = new Map();
    let saving = false;
    const store = () => { try {
        entries.size ? localStorage.setItem(KEY, JSON.stringify([...entries.values()])) : localStorage.removeItem(KEY);
    }
    catch { } };
    const changed = () => { store(); for (const fn of [...listeners])
        fn(); };
    return {
        get saving() { return saving; },
        get size() { return entries.size; },
        entries: () => [...entries.values()],
        has: (id) => entries.has(id),
        value: (id, server) => entries.has(id) ? entries.get(id).to : server,
        set(id, entry) {
            if (same(entry.from, entry.to))
                entries.delete(id);
            else
                entries.set(id, { ...entries.get(id), ...entry, id, error: null });
            changed();
        },
        remove(id) { if (entries.delete(id))
            changed(); },
        clear() { entries.clear(); changed(); },
        on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        saver(group, fn) { savers.set(group, fn); return () => { if (savers.get(group) === fn)
            savers.delete(group); }; },
        async save() {
            if (saving || !entries.size)
                return { failed: 0 };
            saving = true;
            changed();
            let failed = 0;
            for (const [group, save] of savers) {
                const mine = [...entries.values()].filter((e) => e.group === group);
                if (!mine.length)
                    continue;
                let errors;
                try {
                    errors = await save(mine);
                }
                catch (e) {
                    errors = mine.map((m) => ({ id: m.id, error: e.status === 403 ? 'Only Kaush can change settings.' : e.message || 'Not saved.' }));
                }
                const bad = new Map((errors || []).map((x) => [x.id, x.error]));
                for (const m of mine) {
                    if (bad.has(m.id)) {
                        failed++;
                        entries.set(m.id, { ...m, error: bad.get(m.id) || 'Not saved.' });
                    }
                    else
                        entries.delete(m.id);
                }
            }
            for (const e of entries.values())
                if (!savers.has(e.group) && !e.error) {
                    failed++;
                    entries.set(e.id, { ...e, error: 'That part of Settings didn’t load; reopen Settings and try again.' });
                }
            saving = false;
            changed();
            return { failed };
        },
    };
}
export const settingsDraft = createDraft();
