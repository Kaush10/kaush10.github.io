const PAD = 8, STEP = 4, R = 6;
export function flowTies({ lanes, nodes, edges }, main) {
    const spine = new Set([...main].flatMap((k) => k.split('>')));
    const lane = Object.fromEntries(nodes.map((n) => [n.id, lanes.findIndex((l) => l.id === n.lane)]));
    const inFlow = new Set(nodes.filter((n) => spine.has(n.id)).map((n) => lane[n.id]));
    const ties = new Set();
    for (const n of nodes) {
        if (spine.has(n.id) || !inFlow.has(lane[n.id]))
            continue;
        const rank = (e) => { const o = e.from === n.id ? e.to : e.from, d = lane[o] - lane[n.id]; return !spine.has(o) || Math.abs(d) > 1 ? 9 : e.from === n.id && d === 1 ? 0 : d === 0 ? 1 : 2; };
        const best = edges.filter((e) => e.from === n.id || e.to === n.id).sort((a, b) => rank(a) - rank(b))[0];
        if (best && rank(best) < 9)
            ties.add(`${best.from}>${best.to}`);
    }
    return ties;
}
export function routeFlow({ parts, names = [], edges, main = new Set(), ties = new Set(), sel = null, width, compact = false }) {
    const W = width;
    const rows = [];
    for (const o of [...parts.values(), ...names].sort((p, q) => p.y - q.y)) {
        const last = rows.at(-1);
        if (last && o.y < last.bot - 2) {
            last.items.push(o);
            last.bot = Math.max(last.bot, o.y + o.h);
        }
        else
            rows.push({ top: o.y, bot: o.y + o.h, items: [o] });
    }
    const rowOf = (o) => rows.findIndex((r) => r.items.includes(o));
    const partRects = new Set(parts.values()), partRows = rows.filter((r) => r.items.some((o) => partRects.has(o)));
    const partRow = (o) => partRows.findIndex((r) => r.items.includes(o));
    const visible = edges.filter((e) => {
        const a = parts.get(e.from), b = parts.get(e.to), k = `${e.from}>${e.to}`;
        return a && b && (sel ? e.from === sel || e.to === sel : main.has(k) || ties.has(k)) && (!compact || main.has(k) || Math.abs(partRow(a) - partRow(b)) <= 1);
    });
    const gaps = rows.map((r, i) => ({ top: r.bot, bot: rows[i + 1]?.top ?? r.bot + 16, runs: [] }));
    const cols = [];
    const track = (i, x1, x2) => {
        const G = gaps[i], lo = Math.min(x1, x2) - 6, hi = Math.max(x1, x2) + 6, mid = (G.top + G.bot) / 2, n = Math.max(1, Math.floor((G.bot - G.top - 8) / STEP) + 1);
        for (let k = 0; k < n; k++) {
            const y = mid + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * STEP;
            if (!G.runs.some((s) => Math.abs(s.y - y) < 3 && s.lo < hi && s.hi > lo)) {
                G.runs.push({ y, lo, hi });
                return y;
            }
        }
        G.runs.push({ y: mid, lo, hi });
        return mid;
    };
    const column = (from, to, want, y1, y2) => {
        const cuts = rows.slice(from, to + 1).flatMap((r) => r.items.map((o) => [o.x - PAD, o.x + o.w + PAD]));
        const lo = Math.min(y1, y2), hi = Math.max(y1, y2);
        const ok = (x) => x > 2 && x < W - 2 && !cuts.some(([a, b]) => x > a && x < b) && !cols.some((c) => Math.abs(c.x - x) < 5 && c.lo < hi && c.hi > lo);
        let best = null;
        for (const b of [want, ...cuts.flat()])
            for (let k = 0; k < 12; k++) {
                const x = b + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 6;
                if (ok(x) && (best == null || Math.abs(x - want) < Math.abs(best - want)))
                    best = x;
            }
        best ??= W - 2;
        cols.push({ x: best, lo, hi });
        return best;
    };
    const plan = visible.map((e) => {
        const a = parts.get(e.from), b = parts.get(e.to);
        if (!a || !b)
            return null;
        const ra = rowOf(a), rb = rowOf(b), isMain = main.has(`${e.from}>${e.to}`);
        if (ra === rb) {
            const lo = Math.min(a.x, b.x), hi = Math.max(a.x, b.x);
            if (!rows[ra].items.some((o) => o !== a && o !== b && o.x > lo && o.x < hi))
                return { e, a, b, ra, rb, main: isMain, flat: true };
            const up = ra === rows.length - 1;
            return { e, a, b, ra, rb, main: isMain, sa: up ? 'top' : 'bot', sb: up ? 'top' : 'bot' };
        }
        return { e, a, b, ra, rb, main: isMain, sa: rb > ra ? 'bot' : 'top', sb: rb > ra ? 'top' : 'bot' };
    }).filter(Boolean);
    const ends = new Map();
    const end = (o, side, aim, p, key) => { const k = `${side}${o.x},${o.y}`; if (!ends.has(k))
        ends.set(k, []); ends.get(k).push({ aim, p, key }); };
    for (const p of plan)
        if (!p.flat) {
            end(p.a, p.sa, p.b.x + p.b.w / 2, p, 'ax');
            end(p.b, p.sb, p.a.x + p.a.w / 2, p, 'bx');
        }
    for (const list of ends.values()) {
        const o = list[0].key === 'ax' ? list[0].p.a : list[0].p.b, gap = Math.min(12, Math.max(0, o.w - o.h) / Math.max(1, list.length - 1));
        list.sort((u, v) => u.aim - v.aim).forEach((u, i) => { u.p[u.key] = o.x + o.w / 2 + (i - (list.length - 1) / 2) * gap; });
    }
    const flatOf = (o, x) => x >= o.x + o.h / 2 - 1 && x <= o.x + o.w - o.h / 2 + 1;
    for (const p of plan)
        if (!p.flat && Math.abs(p.ax - p.bx) < 12) {
            const x = (p.ax + p.bx) / 2;
            if (flatOf(p.a, x) && flatOf(p.b, x))
                p.ax = p.bx = x;
        }
    const has = new Set(visible.map((e) => `${e.from}>${e.to}`)), labs = [];
    return [...plan].sort((u, v) => v.main - u.main).map((p) => {
        const { e, a, b } = p;
        let pts;
        if (p.flat) {
            const right = b.x > a.x, x1 = right ? a.x + a.w : a.x, x2 = right ? b.x : b.x + b.w, y = a.y + a.h / 2 + (has.has(`${e.to}>${e.from}`) ? (e.from < e.to ? -4 : 4) : 0);
            pts = [[x1, y], [x2, y]];
        }
        else {
            const y1 = p.sa === 'bot' ? a.y + a.h : a.y, y2 = p.sb === 'bot' ? b.y + b.h : b.y;
            const ga = p.sa === 'bot' ? p.ra : p.ra - 1, gb = p.sb === 'bot' ? p.rb : p.rb - 1;
            if (ga === gb) {
                const ty = Math.abs(p.ax - p.bx) < 1 ? (y1 + y2) / 2 : track(ga, p.ax, p.bx);
                pts = [[p.ax, y1], [p.ax, ty], [p.bx, ty], [p.bx, y2]];
            }
            else {
                const x = column(Math.min(ga, gb) + 1, Math.max(ga, gb), (p.ax + p.bx) / 2, gaps[ga].top, gaps[gb].bot), ta = track(ga, p.ax, x), tb = track(gb, p.bx, x);
                pts = [[p.ax, y1], [p.ax, ta], [x, ta], [x, tb], [p.bx, tb], [p.bx, y2]];
            }
        }
        const q = pts.filter((t, i) => i === 0 || Math.abs(t[0] - pts[i - 1][0]) + Math.abs(t[1] - pts[i - 1][1]) > 0.5);
        const on = !!sel && (e.from === sel || e.to === sel);
        let lab = null;
        if (on && !compact) {
            const tw = e.label.length * 7 + 16;
            for (let i = 1; i < q.length; i++) {
                const L = Math.abs(q[i][0] - q[i - 1][0]), x = Math.min(W - tw / 2, Math.max(tw / 2, (q[i][0] + q[i - 1][0]) / 2)), y = q[i][1];
                const clear = (o) => Math.abs(o.y + o.h / 2 - y) >= o.h / 2 + 7 || Math.abs(o.x + o.w / 2 - x) >= (o.w + tw) / 2;
                if (q[i][1] === q[i - 1][1] && L >= tw + 24 && (!lab || L > lab.L) && !labs.some((o) => Math.abs(o.y - y) < 16 && Math.abs(o.x - x) < (o.tw + tw) / 2) && rows.every((r) => r.items.every(clear)))
                    lab = { L, x, y, tw, text: e.label };
            }
            if (lab)
                labs.push(lab);
        }
        return { e, k: on ? 'on' : p.main ? 'main' : '', pts: q, d: roundPath(q), lab };
    });
}
function roundPath(q) {
    let d = `M${q[0][0]} ${q[0][1]}`;
    for (let i = 1; i < q.length - 1; i++) {
        const [p, c, n] = [q[i - 1], q[i], q[i + 1]], r = Math.min(R, Math.hypot(c[0] - p[0], c[1] - p[1]) / 2, Math.hypot(n[0] - c[0], n[1] - c[1]) / 2);
        const to = (t) => { const L = Math.hypot(t[0] - c[0], t[1] - c[1]) || 1; return `${c[0] + (t[0] - c[0]) / L * r} ${c[1] + (t[1] - c[1]) / L * r}`; };
        d += ` L${to(p)} Q${c[0]} ${c[1]} ${to(n)}`;
    }
    const z = q.at(-1);
    return `${d} L${z[0]} ${z[1]}`;
}
