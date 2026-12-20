function equal(a, b) {
    if (a === b)
        return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b))
        return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && equal(a[k], b[k]));
}
export function createChatRender() {
    let previous = [], byKey = new Map(), html = new WeakMap();
    return {
        retain(items) {
            const next = new Map(), rows = items.map(row => {
                const key = `${row.kind}:${row.id ?? row.at ?? ''}`, before = byKey.get(key)?.shift();
                const kept = before && equal(before, row) ? before : row;
                if (!next.has(key))
                    next.set(key, []);
                next.get(key).push(kept);
                return kept;
            });
            byKey = next;
            if (rows.length === previous.length && rows.every((row, i) => row === previous[i]))
                return previous;
            previous = rows;
            return rows;
        },
        clear() { html = new WeakMap(); },
        row(item, variant, draw) {
            let saved = html.get(item);
            if (!saved) {
                saved = new Map();
                html.set(item, saved);
            }
            if (!saved.has(variant))
                saved.set(variant, draw());
            return saved.get(variant);
        },
    };
}
export function chatTurnIndex(items) {
    const replies = items.flatMap((x, i) => x.kind === 'them' && Number.isFinite(Date.parse(x.at)) ? [[Date.parse(x.at), i]] : [])
        .sort((a, b) => a[0] - b[0]);
    const n = replies.length, max = new Array(n * 2).fill(-1), min = new Array(n * 2).fill(Infinity);
    replies.forEach(([, i], k) => { max[n + k] = min[n + k] = i; });
    for (let k = n - 1; k > 0; k--) {
        max[k] = Math.max(max[k * 2], max[k * 2 + 1]);
        min[k] = Math.min(min[k * 2], min[k * 2 + 1]);
    }
    const bound = (time, after) => { let a = 0, b = n; while (a < b) {
        const k = (a + b) >>> 1;
        if (replies[k][0] < time || after && replies[k][0] === time)
            a = k + 1;
        else
            b = k;
    } return a; };
    const query = (start, end, tree, combine, empty) => {
        if (Number.isNaN(start) || Number.isNaN(end) || start > end)
            return empty;
        let a = bound(start, false) + n, b = bound(end, true) + n, value = empty;
        while (a < b) {
            if (a & 1)
                value = combine(value, tree[a++]);
            if (b & 1)
                value = combine(value, tree[--b]);
            a >>= 1;
            b >>= 1;
        }
        return value;
    };
    const lastReply = (start, end) => query(start, end, max, Math.max, -1);
    const firstReply = start => query(start, Infinity, min, Math.min, Infinity);
    const turns = [], bounds = new Map();
    let next = -1;
    for (let i = items.length - 1; i >= 0; i--) {
        const w = items[i];
        if (w.kind !== 'work')
            continue;
        const end = Math.min(w.end ? Date.parse(w.end) + 30000 : Infinity, next >= 0 ? Date.parse(items[next].at) - 1 : Infinity);
        const reply = lastReply(Date.parse(w.at), end);
        bounds.set(i, { end, next, anchor: Math.max(i, reply) });
        next = i;
    }
    items.forEach((w, i) => { if (w.kind === 'work')
        turns.push([w, i]); });
    const nextHuman = new Map();
    let following = -1;
    for (let i = items.length - 1; i >= 0; i--) {
        nextHuman.set(i, following);
        if (items[i].kind === 'kaush' || items[i].kind === 'work')
            following = i;
    }
    return { turns, bounds, lastReply, firstReply, nextHuman };
}
export function visibleChatRows(log, { margin = 0 } = {}) {
    const box = log.getBoundingClientRect(), nodes = log.children || [], top = box.top - margin, bottom = box.bottom + margin;
    let lo = 0, hi = nodes.length;
    while (lo < hi) {
        const at = (lo + hi) >>> 1;
        if (nodes[at].getBoundingClientRect().bottom < top)
            lo = at + 1;
        else
            hi = at;
    }
    const rows = [];
    let past = 0;
    for (let i = Math.max(0, lo - 2); i < nodes.length && past < 2; i++) {
        const node = nodes[i], rect = node.getBoundingClientRect();
        if (rect.top > bottom) {
            past++;
            continue;
        }
        if (rect.bottom > top && rect.top < bottom)
            rows.push({ node, rect });
    }
    return rows;
}
