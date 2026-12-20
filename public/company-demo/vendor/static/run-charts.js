import { esc } from './ui.js';
export const RUN_COLORS = { claude: '#cc6e4f', chatgpt: '#5f80f2' };
const NS = 'http://www.w3.org/2000/svg';
const usd = (n) => (n >= 100 ? `$${Math.round(n)}` : `$${n.toFixed(n >= 10 ? 1 : 2)}`);
const tod = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const el = (tag, attrs = {}, parent) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs))
    n.setAttribute(k, v); parent?.append(n); return n; };
export function gaussian(arr, sigma) {
    const k = [], R = Math.ceil(sigma * 3);
    let s = 0;
    for (let i = -R; i <= R; i++) {
        const v = Math.exp(-(i * i) / (2 * sigma * sigma));
        k.push(v);
        s += v;
    }
    return arr.map((_, i) => { let v = 0; for (let j = -R; j <= R; j++) {
        const x = arr[i + j];
        if (x !== undefined)
            v += x * k[j + R];
    } return v / s; });
}
export function mono(pts) {
    const n = pts.length;
    if (n < 2)
        return n ? `M${pts[0][0]},${pts[0][1]}` : '';
    const dx = [], m = [], t = [];
    for (let i = 0; i < n - 1; i++) {
        dx[i] = pts[i + 1][0] - pts[i][0];
        m[i] = (pts[i + 1][1] - pts[i][1]) / (dx[i] || 1);
    }
    t[0] = m[0];
    t[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++)
        t[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
        const h = dx[i] / 3;
        d += `C${(pts[i][0] + h).toFixed(1)},${(pts[i][1] + h * t[i]).toFixed(1)} ${(pts[i + 1][0] - h).toFixed(1)},${(pts[i + 1][1] - h * t[i + 1]).toFixed(1)} ${pts[i + 1][0].toFixed(1)},${pts[i + 1][1].toFixed(1)}`;
    }
    return d;
}
const niceMax = (v) => { if (v <= 0)
    return 1; const p = 10 ** Math.floor(Math.log10(v)), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; };
export function runSeries(series) {
    const n = series?.claude?.length || 0, bin = series?.bin || 60e3, sigma = Math.max(2, n / 70), perHour = 3600e3 / bin;
    const rate = { claude: gaussian(series?.claude || [], sigma).map((v) => v * perHour), chatgpt: gaussian(series?.chatgpt || [], sigma).map((v) => v * perHour) };
    const cum = { claude: [], chatgpt: [] };
    let a = 0, b = 0;
    for (let i = 0; i < n; i++) {
        a += series.claude[i];
        b += series.chatgpt[i];
        cum.claude.push(a);
        cum.chatgpt.push(b);
    }
    return { n, bin, rate, cum };
}
export function crosshair() { const subs = new Set(); return { on: (f) => (subs.add(f), () => subs.delete(f)), set: (i) => subs.forEach((f) => f(i)) }; }
export function spendChart(run, { mode = 'rate', height = 220, cross = crosshair(), width = 600 } = {}) {
    const wrap = document.createElement('div');
    wrap.className = 'rn-chart';
    const tip = document.createElement('div');
    tip.className = 'rn-tip';
    tip.setAttribute('role', 'status');
    const s = runSeries(run.series), start = Date.parse(run.start);
    const W = Math.max(240, Math.round(width)), H = height, padL = 48, padB = 22, padT = 14, iw = W - padL - 4, ih = H - padB - padT;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': mode === 'rate' ? 'What the run spent per hour, by provider' : 'What the run spent in total, by provider' });
    if (!s.n) {
        wrap.append(svg);
        return wrap;
    }
    const lower = mode === 'rate' ? s.rate.chatgpt : s.cum.chatgpt, upper = mode === 'rate' ? s.rate.claude : s.cum.claude;
    const top = niceMax(Math.max(...lower.map((v, i) => v + upper[i]), 0.01));
    const X = (i) => padL + (i / Math.max(1, s.n - 1)) * iw, Y = (v) => padT + ih - (v / top) * ih;
    const g = el('g', { class: 'rn-axis' }, svg);
    for (const f of [0, .5, 1]) {
        el('line', { class: 'rn-grid', x1: padL, x2: W - 4, y1: Y(top * f), y2: Y(top * f) }, g);
        el('text', { x: padL - 8, y: Y(top * f) + 4, 'text-anchor': 'end' }, g).textContent = mode === 'rate' ? `${usd(top * f)}/h` : usd(top * f);
    }
    const span = s.n * s.bin, first = (3600e3 - (start % 3600e3)) % 3600e3, every = Math.max(1, Math.ceil(span / 3600e3 / Math.max(2, Math.floor(iw / 90)))) * 3600e3;
    const ix = (t) => t / s.bin;
    if (first > span / 10)
        el('text', { x: X(0), y: H - 4, 'text-anchor': 'start' }, g).textContent = tod(start);
    for (let t = first; t < span - span / 20; t += every)
        el('text', { x: X(ix(t)), y: H - 4, 'text-anchor': 'middle' }, g).textContent = tod(start + t).replace(':00', '');
    const step = Math.max(1, Math.round(s.n / (iw / 3))), idx = [];
    for (let i = 0; i < s.n; i += step)
        idx.push(i);
    if (idx[idx.length - 1] !== s.n - 1)
        idx.push(s.n - 1);
    const low = idx.map((i) => [X(i), Y(lower[i])]), up = idx.map((i) => [X(i), Y(lower[i] + upper[i])]);
    const back = (pts) => mono([...pts].reverse()).replace(/^M/, 'L');
    el('path', { d: `${mono(up)}${back(low)}Z`, fill: RUN_COLORS.claude, 'fill-opacity': .88 }, svg);
    el('path', { d: `${mono(low)}L${X(s.n - 1).toFixed(1)},${Y(0)}L${X(0).toFixed(1)},${Y(0)}Z`, fill: RUN_COLORS.chatgpt, 'fill-opacity': .88 }, svg);
    el('path', { d: mono(low), fill: 'none', stroke: 'var(--k-surface,#0d0d0d)', 'stroke-width': 2 }, svg);
    const shipped = (run.shipped || []).map((x) => ({ ...x, i: Math.max(0, Math.min(s.n - 1, Math.round((Date.parse(x.at) - start) / s.bin))) }));
    for (const x of shipped)
        el('circle', { cx: X(x.i), cy: Math.max(padT - 6, Y(lower[x.i] + upper[x.i]) - 6), r: 3.2, fill: '#fff', stroke: 'var(--k-surface,#0d0d0d)', 'stroke-width': 1.5 }, svg);
    const line = el('line', { class: 'rn-cross', y1: padT - 8, y2: Y(0), x1: 0, x2: 0, visibility: 'hidden' }, svg);
    const dot = el('circle', { r: 4, fill: RUN_COLORS.claude, stroke: 'var(--k-surface,#0d0d0d)', 'stroke-width': 2, cx: 0, cy: 0, visibility: 'hidden' }, svg);
    wrap.append(svg, tip);
    const near = Math.max(2, s.n / 120);
    const show = (i) => {
        line.setAttribute('visibility', i == null ? 'hidden' : 'visible');
        dot.setAttribute('visibility', i == null ? 'hidden' : 'visible');
        if (i == null) {
            tip.removeAttribute('data-on');
            return;
        }
        const x = X(i);
        line.setAttribute('x1', x);
        line.setAttribute('x2', x);
        dot.setAttribute('cx', x);
        dot.setAttribute('cy', Y(lower[i] + upper[i]));
        const here = shipped.filter((p) => Math.abs(p.i - i) <= near);
        tip.innerHTML = `<b>${tod(start + i * s.bin)}</b>
      <span class="rn-tip-r"><span><i class="rn-sw c"></i>Claude</span><span>${usd(s.rate.claude[i])}/h</span></span>
      <span class="rn-tip-r"><span><i class="rn-sw g"></i>ChatGPT</span><span>${usd(s.rate.chatgpt[i])}/h</span></span>
      <span class="rn-tip-r"><span>Spent so far</span><span>${usd(s.cum.claude[i] + s.cum.chatgpt[i])}</span></span>
      ${here.length ? `<span class="rn-tip-ship">Shipped: ${esc(here[0].label)}${here.length > 1 ? ` <small>+${here.length - 1} more</small>` : ''}</span>` : ''}`;
        tip.style.left = `${Math.min(W - 196, Math.max(0, x + 14))}px`;
        tip.setAttribute('data-on', '');
    };
    const off = cross.on(show);
    const at = (e) => { const r = svg.getBoundingClientRect(); return Math.max(0, Math.min(s.n - 1, Math.round((((e.clientX - r.left) * (W / r.width)) - padL) / iw * (s.n - 1)))); };
    svg.addEventListener('pointermove', (e) => cross.set(at(e)));
    svg.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse')
        svg.setPointerCapture(e.pointerId); cross.set(at(e)); });
    svg.addEventListener('pointerleave', () => cross.set(null));
    svg.addEventListener('pointercancel', () => cross.set(null));
    wrap.destroy = off;
    return wrap;
}
export function lanesChart(run, { cross = crosshair(), width = 600 } = {}) {
    const wrap = document.createElement('div');
    wrap.className = 'rn-chart rn-lanes';
    const start = Date.parse(run.start), span = Math.max(60e3, (run.series?.claude?.length || 1) * (run.series?.bin || 60e3)), n = run.series?.claude?.length || 1;
    const people = [];
    for (const t of run.lanes || []) {
        let p = people.find((x) => x.staff === t.staff);
        if (!p)
            people.push((p = { staff: t.staff, name: t.name, turns: [], first: Date.parse(t.start) }));
        p.turns.push(t);
    }
    people.sort((a, b) => a.first - b.first);
    const ink = document.createElement('canvas').getContext?.('2d');
    if (ink)
        ink.font = `500 12px ${getComputedStyle(document.body).fontFamily}`;
    const longest = Math.max(0, ...people.map((p) => ink ? ink.measureText(p.name).width : p.name.length * 7));
    const W = Math.max(240, Math.round(width)), lane = 22, gap = 6, padL = Math.min(112, Math.ceil(longest) + 16), H = people.length * (lane + gap) + 4, iw = W - padL - 4;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': `Who worked when: ${people.map((p) => p.name).join(', ')}` });
    const X = (t) => padL + Math.max(0, Math.min(1, (t - start) / span)) * iw;
    people.forEach((p, k) => {
        const y = k * (lane + gap) + 2;
        el('rect', { x: padL, y, width: iw, height: lane, rx: 6, fill: 'rgba(255,255,255,.035)' }, svg);
        const name = el('text', { class: 'rn-lane-name', x: 0, y: y + lane / 2 + 4 }, svg);
        name.textContent = p.name;
        for (const t of p.turns) {
            const a = X(Date.parse(t.start)), b = X(t.end ? Date.parse(t.end) : start + span);
            el('rect', { x: a, y: y + 3, width: Math.max(3, b - a), height: lane - 6, rx: 4, fill: RUN_COLORS[t.provider] || '#777', 'fill-opacity': t.active ? .95 : .6 }, svg);
        }
    });
    const line = el('line', { class: 'rn-cross', y1: 0, y2: H, x1: 0, x2: 0, visibility: 'hidden' }, svg);
    wrap.append(svg);
    const off = cross.on((i) => { line.setAttribute('visibility', i == null ? 'hidden' : 'visible'); if (i == null)
        return; const x = padL + (i / Math.max(1, n - 1)) * iw; line.setAttribute('x1', x); line.setAttribute('x2', x); });
    const at = (e) => { const r = svg.getBoundingClientRect(); return Math.max(0, Math.min(n - 1, Math.round((((e.clientX - r.left) * (W / r.width)) - padL) / iw * (n - 1)))); };
    svg.addEventListener('pointermove', (e) => cross.set(at(e)));
    svg.addEventListener('pointerleave', () => cross.set(null));
    wrap.destroy = off;
    return { wrap, count: people.length };
}
export function sparkSvg(points = [], live = false) {
    const sm = gaussian(points.length ? points : [0, 0], Math.max(1, points.length / 14)), mx = Math.max(...sm, 1e-6), W = 200, H = 22;
    const pts = sm.map((v, i) => [(i / Math.max(1, sm.length - 1)) * W, H - 2 - (v / mx) * (H - 4)]);
    const col = live ? 'var(--k-state-working)' : 'rgba(255,255,255,.55)';
    return `<svg class="rn-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${mono(pts)}L${W},${H}L0,${H}Z" fill="${col}" fill-opacity=".14"/><path d="${mono(pts)}" fill="none" stroke="${col}" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
}
