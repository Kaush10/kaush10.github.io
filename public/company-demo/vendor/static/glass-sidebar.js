import { glassLens } from './glass-lens.js';
import { flowList } from './motion.js';
export function glassSidebar(list, { item, itemKey, row, parts = [], lens: wantLens = true, compact = null, stage = false, floating = false } = {}) {
    list.classList.add('k-side-list');
    const real = `${row}:not(.k-lens-copy)`;
    const hadCompact = list.classList.contains('compact');
    const syncCompact = () => list.classList.toggle('compact', compact ?? (hadCompact || [...list.querySelectorAll(real)].some(el => el.matches('.k-side-row.compact'))));
    syncCompact();
    const own = (a) => a.closest(item);
    const flow = flowList(list, { selector: item, key: itemKey });
    const phone = typeof document !== 'undefined' && document.body?.classList.contains('ph');
    const lens = wantLens && !phone ? glassLens(list, { floating, stage, row: real, key: (a) => { const it = own(a); return it ? itemKey(it) : null; }, parts, item, offset: (a) => { const it = own(a); return it ? flow.offset(it) : 0; } }) : null;
    let want = null, gone = false, pending = 0, stale = false;
    const aim = () => { pending = 0; if (gone)
        return; syncCompact(); if (stale) {
        stale = false;
        lens?.refresh();
    } lens?.select(want); };
    return {
        change(fn, { glide = true } = {}) { const settle = glide ? flow.capture() : null; fn(); syncCompact(); settle?.(); lens?.refresh(); this.select(want); },
        hold(fn, k) { const settle = flow.capture(); fn(); syncCompact(); settle?.(); want = k ?? null; lens?.select(want, { stay: true }); lens?.refresh(); },
        get glass() { return list.querySelector('.k-lens'); },
        select(k, { redrawn = false } = {}) { want = k ?? null; stale ||= redrawn; if (!pending && typeof requestAnimationFrame === 'function')
            pending = requestAnimationFrame(aim);
        else if (!pending)
            aim(); },
        refresh() { syncCompact(); lens?.refresh(); },
        offset: (n) => flow.offset(n),
        destroy() { gone = true; if (pending && typeof cancelAnimationFrame === 'function')
            cancelAnimationFrame(pending); lens?.destroy(); flow.destroy(); list.classList.toggle('compact', hadCompact); },
    };
}
