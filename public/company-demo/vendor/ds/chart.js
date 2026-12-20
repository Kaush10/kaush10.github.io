const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (n) => (Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '–');
export const compact = (n) => (!Number.isFinite(n) ? '–' : Math.abs(n) >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : Math.abs(n) >= 1e4 ? `${+(n / 1e3).toFixed(1)}k` : n.toLocaleString('en-US', { maximumFractionDigits: 1 }));
const TOP = 8, BOTTOM = 92;
export function chartReader({ points = [], rows = [], label = '' } = {}) {
    return {
        attributes: `tabindex="0" role="img" aria-label="${esc(label)}. Hover, touch-drag, or use the arrow keys to read values." data-pts="${esc(JSON.stringify(points))}"${rows.length ? ` data-chart-rows="${esc(JSON.stringify(rows))}"` : ''}`,
        overlay: '<i class="k-chart-cross" aria-hidden="true"></i><i class="k-chart-dot" aria-hidden="true"></i><div class="k-chart-tip" aria-live="polite"><b></b><ul></ul><span></span></div>',
    };
}
function frame({ kind, label, height, pts, svg, yHi, yLo, xFirst, xLast, under = '' }) {
    const reader = chartReader({ points: pts, label });
    return `<figure class="k-chart ${kind}" ${reader.attributes}>
    <div class="k-chart-plot" style="height:${height}px">
      <div class="k-chart-area">${under}${svg}${reader.overlay}</div>
      <span class="k-chart-y hi" aria-hidden="true">${esc(yHi)}</span><span class="k-chart-y lo" aria-hidden="true">${esc(yLo)}</span>
    </div>
    <figcaption class="k-chart-x" aria-hidden="true"><span>${esc(xFirst)}</span><span>${esc(xLast)}</span></figcaption>
  </figure>`;
}
export function lineChart({ points, label = '', height = 72, hero = false, axis = compact, tone = '', second = [], ahead = 0 }) {
    const p = (points || []).filter((d) => Number.isFinite(d.y));
    if (p.length < 2)
        return '';
    const q = (second || []).filter((d) => Number.isFinite(d.y) && Number.isFinite(d.t));
    const ys = [...p, ...q].map((d) => d.y);
    const lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
    const timed = p.every((d) => Number.isFinite(d.t)) && p.at(-1).t > p[0].t;
    const x = (d, i) => (timed ? ((d.t - p[0].t) / (p.at(-1).t - p[0].t)) * 100 : (i / (p.length - 1)) * 100);
    const y = (d) => BOTTOM - ((d.y - lo) / span) * (BOTTOM - TOP);
    const pts = p.map((d, i) => [+x(d, i).toFixed(2), +y(d).toFixed(2), d.value ?? fmt(d.y), d.label ?? '']);
    const path = (list) => list.map(([px, py], i) => `${i ? 'L' : 'M'}${px},${py}`).join('');
    const cut = ahead > 0 && ahead < pts.length ? pts.length - ahead : pts.length;
    const line = path(pts.slice(0, cut)), fore = cut < pts.length ? `<path class="line2 ahead" d="${path(pts.slice(cut - 1))}"/>` : '';
    const id = `kc${Math.random().toString(36).slice(2, 8)}`;
    const defs = hero ? `<defs><linearGradient id="${id}s" x1="0" x2="1"><stop offset="0" stop-color="var(--k-blue)"/><stop offset=".55" stop-color="var(--k-violet)"/><stop offset="1" stop-color="var(--k-pink)"/></linearGradient>
    <linearGradient id="${id}f" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--k-violet)" stop-opacity=".22"/><stop offset="1" stop-color="var(--k-violet)" stop-opacity="0"/></linearGradient></defs>` : '';
    const x2 = (d) => Math.min(100, Math.max(0, ((d.t - p[0].t) / (p.at(-1).t - p[0].t)) * 100));
    const line2 = timed && q.length > 1 ? `<path class="line2" d="${q.map((d, i) => `${i ? 'L' : 'M'}${x2(d).toFixed(2)},${y(d).toFixed(2)}`).join('')}"/>` : '';
    const svg = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${defs}
    <path class="area" d="${line}L${pts[cut - 1][0]},100L0,100Z"${hero ? ` style="fill:url(#${id}f)"` : ''}/>${line2}${fore}<path class="line" d="${line}"${hero ? ` style="stroke:url(#${id}s)"` : ''}/></svg>`;
    return frame({ kind: `line${hero ? ' hero' : ''}${tone ? ` ${tone}` : ''}`, label, height, pts, svg, yHi: axis(hi), yLo: axis(lo), xFirst: p[0].label, xLast: p.at(-1).label });
}
export function overlayChart({ series = [], label = '', height = 240, normalize = true, axis = compact, area = false, fit = false }) {
    const rows = series.map(s => ({ ...s, points: (s.points || []).filter(p => Number.isFinite(p.t)).toSorted((a, b) => a.t - b.t) }));
    const times = [...new Set(rows.flatMap(s => s.points.map(p => p.t)))].sort((a, b) => a - b);
    if (!times.length || !rows.some(s => s.points.some(p => Number.isFinite(p.y))))
        return '';
    const values = rows.flatMap(s => s.points.filter(p => Number.isFinite(p.y)).map(p => p.y));
    const fitted = fit && !normalize, flat = fitted && Math.min(...values) === Math.max(...values);
    const lo = normalize ? 0 : fitted ? Math.min(...values) - (flat ? 1 : 0) : Math.min(0, ...values);
    const hi = normalize ? 100 : fitted ? Math.max(...values) + (flat ? 1 : 0) : Math.max(0, ...values) || 1;
    const start = times[0], end = times.at(-1), x = t => end === start ? 50 : (t - start) / (end - start) * 100;
    const id = `ko${Math.random().toString(36).slice(2, 9)}`;
    const defs = `<defs><linearGradient id="${id}" x1="0" x2="1"><stop offset="0" stop-color="var(--k-blue)"/><stop offset=".55" stop-color="var(--k-violet)"/><stop offset="1" stop-color="var(--k-pink)"/></linearGradient></defs>`;
    const models = rows.map(s => {
        const peak = Math.max(0, ...s.points.filter(p => Number.isFinite(p.y)).map(p => p.y)) || 1;
        const y = p => BOTTOM - (((normalize ? p.y / peak * 100 : p.y) - lo) / (hi - lo || 1)) * (BOTTOM - TOP);
        return { ...s, y, at: new Map(s.points.map(p => [p.t, p])) };
    });
    const paths = models.map((s, n) => {
        let pen = false;
        const d = s.points.map(p => {
            if (!Number.isFinite(p.y)) {
                pen = false;
                return '';
            }
            const command = `${pen ? 'L' : 'M'}${x(p.t).toFixed(2)},${s.y(p).toFixed(2)}`;
            pen = true;
            return command;
        }).join('');
        const isolated = s.points.filter((p, i, all) => Number.isFinite(p.y) && !Number.isFinite(all[i - 1]?.y) && !Number.isFinite(all[i + 1]?.y));
        const stroke = s.tone === 'polychromes' ? ` style="stroke:url(#${id})"` : '';
        const fill = area ? d.split('M').filter(r => r.includes('L')).map(r => { const xy = r.split('L'); return `M${xy[0].split(',')[0]},${BOTTOM}L${xy.join('L')}L${xy.at(-1).split(',')[0]},${BOTTOM}Z`; }).join('') : '';
        const under = fill ? `<linearGradient id="${id}a${n}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" class="k-chart-fill-top"/><stop offset="1" class="k-chart-fill-end"/></linearGradient><path class="fill" d="${fill}" style="fill:url(#${id}a${n})"/>` : '';
        return `<g class="k-chart-series ${esc(s.tone || '')}">${under}<path class="line" d="${d}"${stroke}/>${isolated.map(p => `<path class="line${fitted ? ' dot' : ''}" d="M${x(p.t).toFixed(2)},${s.y(p).toFixed(2)}l0.001,0"${stroke}/>`).join('')}</g>`;
    }).join('');
    const pts = times.map(t => {
        const anchor = models.find(s => Number.isFinite(s.at.get(t)?.y));
        const point = anchor?.at.get(t);
        return [+x(t).toFixed(2), point ? +anchor.y(point).toFixed(2) : null,
            normalize ? 'Recorded resources' : models[0].name, models.find(s => s.at.has(t))?.at.get(t).label || '',
            models.map(s => { const p = s.at.get(t); return [s.name, Number.isFinite(p?.y) ? p.value ?? fmt(p.y) : 'No reading', s.tone || '']; })];
    });
    const date = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Chicago' });
    return frame({ kind: `line overlay${fitted ? ' fit' : ''}`, label, height, pts, svg: `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${defs}<line class="base" x1="0" x2="100" y1="92" y2="92"/>${paths}</svg>`, yHi: normalize ? '100%' : axis(hi), yLo: normalize ? '0%' : axis(fitted && flat ? lo + 1 : lo), xFirst: date(start), xLast: date(end) });
}
export const runs = (idx) => [...new Set(idx)].sort((a, b) => a - b).reduce((out, i) => { const last = out.at(-1); if (last && i === last[1] + 1)
    last[1] = i;
else
    out.push([i, i]); return out; }, []);
export function barChart({ bars, label = '', height = 120, axis = compact, tone = '', marks = [], spans = [] }) {
    const b = bars || [];
    if (!b.length)
        return '';
    const tot = (d) => (d.parts ? d.parts.reduce((a, x) => a + (x.y || 0), 0) : d.y || 0);
    const hi = Math.max(0, ...b.map(tot)) || 1;
    const w = 100 / b.length;
    const top = (d) => 100 - (tot(d) / hi) * 96;
    const pts = b.map((d, i) => [+((i + 0.5) * w).toFixed(2), +top(d).toFixed(2), d.value ?? fmt(tot(d)), d.label ?? '', d.rows ? d.rows.map((r) => [r.label, r.value, r.tone || '']) : null]);
    const rects = b.map((d, i) => {
        const h = tot(d) ? Math.max(1.5, 100 - top(d)) : 0;
        const x = (i * w + w * 0.14).toFixed(2), wd = (w * 0.72).toFixed(2);
        if (!d.parts)
            return `<rect data-i="${i}" x="${x}" y="${(100 - h).toFixed(2)}" width="${wd}" height="${h.toFixed(2)}"/>`;
        let base = 100;
        return d.parts.filter((s) => s.y > 0).map((s) => {
            const ph = (s.y / tot(d)) * h;
            base -= ph;
            return `<rect class="${esc(s.tone || '')}" data-i="${i}" x="${x}" y="${base.toFixed(2)}" width="${wd}" height="${ph.toFixed(2)}"/>`;
        }).join('');
    }).join('');
    const lines = marks.map((i) => `<line class="mark" x1="${((i + 0.5) * w).toFixed(2)}" x2="${((i + 0.5) * w).toFixed(2)}" y1="0" y2="100"/>`).join('');
    const svg = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}<line class="base" x1="0" x2="100" y1="100" y2="100"/>${rects}</svg>`;
    const band = (cls) => ([a, z]) => `<i class="${cls}" aria-hidden="true" style="left:${(a * w).toFixed(2)}%;width:${((z - a + 1) * w).toFixed(2)}%"></i>`;
    const under = runs(spans).map(band('k-chart-span')).join('') + runs(b.flatMap((d, i) => (d.gap ? [i] : []))).map(band('k-chart-gap')).join('');
    return frame({ kind: `bars${b.some((d) => d.parts) ? ' stack' : ''}${tone ? ` ${tone}` : ''}`, label, height, pts, svg, yHi: axis(hi), yLo: axis(0), xFirst: b[0].label, xLast: b.at(-1).label, under });
}
const state = new WeakMap();
const data = (fig) => {
    let s = state.get(fig);
    if (!s || s.raw !== fig.dataset.pts || s.rawRows !== fig.dataset.chartRows)
        state.set(fig, (s = {
            raw: fig.dataset.pts, rawRows: fig.dataset.chartRows, pts: JSON.parse(fig.dataset.pts || '[]'),
            rows: JSON.parse(fig.dataset.chartRows || '[]'), i: -1,
        }));
    return s;
};
export function keepChartReading(root, render) {
    const charts = [...root.querySelectorAll('.k-chart')];
    const saved = charts.flatMap((fig, index) => {
        const s = state.get(fig);
        return fig.classList.contains('reading') && s?.pts[s.i]
            ? [{ index, point: s.pts[s.i], scroll: fig.querySelector('.k-chart-tip').scrollTop }] : [];
    });
    render();
    const updated = root.querySelectorAll('.k-chart');
    for (const { index, point, scroll } of saved) {
        const fig = updated[index];
        if (!fig)
            continue;
        const pts = data(fig).pts, key = Number.isFinite(point[5]) ? 5 : 0;
        let best = 0;
        pts.forEach((p, i) => { if (Math.abs(p[key] - point[key]) < Math.abs(pts[best][key] - point[key]))
            best = i; });
        show(fig, best);
        fig.querySelector('.k-chart-tip').scrollTop = scroll;
    }
}
function show(fig, i) {
    const s = data(fig);
    if (!s.pts.length)
        return;
    s.i = Math.max(0, Math.min(s.pts.length - 1, i));
    const [px, py, value, label, given] = s.pts[s.i];
    const area = fig.querySelector('.k-chart-area');
    const W = area.clientWidth, H = area.clientHeight;
    fig.classList.add('reading');
    fig.querySelector('.k-chart-cross').style.left = `${px}%`;
    const dot = fig.querySelector('.k-chart-dot');
    dot.hidden = py == null;
    dot.style.left = `${px}%`;
    dot.style.top = `${py}%`;
    fig.querySelectorAll('rect.on').forEach((r) => r.classList.remove('on'));
    fig.querySelectorAll(`rect[data-i="${s.i}"]`).forEach((r) => r.classList.add('on'));
    const tip = fig.querySelector('.k-chart-tip');
    const [head, rows] = breakdown(value, given?.map(row => typeof row === 'number' ? s.rows[row] : row).filter(Boolean));
    tip.querySelector(':scope > b').textContent = head;
    tip.querySelector('ul').replaceChildren(...rows.map(([name, v, tone]) => {
        const li = document.createElement('li'), dot = document.createElement('i'), n = document.createElement('span'), b = document.createElement('b');
        if (tone)
            dot.className = tone;
        n.textContent = name;
        b.textContent = v;
        li.append(dot, n, b);
        return li;
    }));
    tip.querySelector(':scope > span').textContent = label;
    const detail = fig.classList.contains('k-chart-detail');
    let edgeTop = 8, edgeBottom = typeof window === 'undefined' ? H : window.innerHeight - 8;
    if (detail) {
        let scroller = area.parentElement;
        while (scroller && !/(auto|scroll|hidden|clip)/.test(getComputedStyle(scroller).overflowY))
            scroller = scroller.parentElement;
        if (scroller) {
            const bounds = scroller.getBoundingClientRect();
            edgeTop = Math.max(edgeTop, bounds.top + 8);
            edgeBottom = Math.min(edgeBottom, bounds.bottom - 8);
        }
        tip.style.maxHeight = `${Math.max(0, Math.min(440, window.innerHeight * .55, edgeBottom - edgeTop))}px`;
        tip.scrollTop = 0;
    }
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    const xPt = (px / 100) * W, yPt = ((py ?? 92) / 100) * H;
    let tx, ty;
    if (yPt - th - 12 >= -th * 0.6) {
        tx = Math.max(0, Math.min(W - tw, xPt - tw / 2));
        ty = yPt - th - 12;
    }
    else {
        tx = xPt + 14 + tw <= W ? xPt + 14 : Math.max(0, xPt - 14 - tw);
        ty = Math.max(0, Math.min(H - th, yPt - th / 2));
    }
    if (detail) {
        const bounds = area.getBoundingClientRect();
        tx = Math.max(8 - bounds.left, Math.min(window.innerWidth - bounds.left - tw - 8, xPt - tw / 2));
        ty = bounds.top - th - 12 >= edgeTop ? -th - 12 : H + 12;
        ty = Math.max(edgeTop - bounds.top, Math.min(edgeBottom - bounds.top - th, ty));
    }
    tip.style.transform = `translate(${tx}px, ${ty}px)`;
}
const TONES = { claude: 'claude', chatgpt: 'codex', codex: 'codex' };
export function breakdown(value, rows) {
    if (rows?.length)
        return [String(value), rows];
    const [head, ...rest] = String(value ?? '').split(' · ');
    return [head, rest.map((t) => {
            const m = /^(.+?) (\S+)$/.exec(t);
            return m ? [m[1], m[2], TONES[m[1].toLowerCase()] || ''] : [t, '', ''];
        })];
}
function hide(fig) {
    fig.classList.remove('reading');
    fig.querySelectorAll('rect.on').forEach((r) => r.classList.remove('on'));
    data(fig).i = -1;
}
function nearest(fig, clientX) {
    const r = fig.querySelector('.k-chart-area').getBoundingClientRect();
    const fx = ((clientX - r.left) / r.width) * 100;
    const { pts } = data(fig);
    if (fig.hasAttribute('data-chart-step')) {
        for (let i = pts.length - 1; i >= 0; --i)
            if (pts[i][0] <= fx)
                return i;
        return 0;
    }
    let best = 0;
    pts.forEach(([px], i) => { if (Math.abs(px - fx) < Math.abs(pts[best][0] - fx))
        best = i; });
    return best;
}
if (typeof document !== 'undefined' && !globalThis.__kChart) {
    globalThis.__kChart = true;
    const figOf = (e) => e.target.closest?.('.k-chart');
    const inPlot = (e) => !e.target.closest?.('.k-chart-tip') && e.target.closest?.('.k-chart-plot');
    document.addEventListener('pointermove', (e) => {
        const fig = figOf(e);
        if (fig && inPlot(e))
            show(fig, nearest(fig, e.clientX));
    });
    document.addEventListener('pointerdown', (e) => {
        const fig = figOf(e);
        document.querySelectorAll('.k-chart.reading').forEach((f) => f !== fig && hide(f));
        if (fig && inPlot(e))
            show(fig, nearest(fig, e.clientX));
    });
    document.addEventListener('pointerout', (e) => {
        const fig = figOf(e);
        if (fig && e.pointerType === 'mouse' && !fig.contains(e.relatedTarget) && document.activeElement !== fig)
            hide(fig);
    });
    document.addEventListener('focusin', (e) => e.target.matches?.('.k-chart') && show(e.target, data(e.target).pts.length - 1));
    document.addEventListener('focusout', (e) => e.target.matches?.('.k-chart') && hide(e.target));
    document.addEventListener('keydown', (e) => {
        const fig = e.target.closest?.('.k-chart');
        if (fig && e.key === 'Escape') {
            hide(fig);
            return;
        }
        if (!fig || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key))
            return;
        e.preventDefault();
        const s = data(fig);
        show(fig, e.key === 'Home' ? 0 : e.key === 'End' ? s.pts.length - 1 : s.i + (e.key === 'ArrowLeft' ? -1 : 1));
    });
}
