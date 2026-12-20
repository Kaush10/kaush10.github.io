const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const hourLabel = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric' });
const BAD = new Set(['rolled back', 'failed', 'phone check failed']);
const tone = (o, current = false) => (o === 'shipped' ? 'ok' : BAD.has(o) ? (current ? 'bad' : 'back') : 'gone');
const SAID = { shipped: 'Shipped', 'rolled back': 'Rolled back', failed: 'Failed', interrupted: 'Interrupted', 'phone check failed': 'Phone check failed' };
const KIND = { play: 'Play', update: 'Update', quiet: 'Quiet', reset: 'Reset' };
const readingTime = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export function heartbeatReading(hb, { crew = 1, now = Date.now() } = {}) {
    const step = hb.step || 60000, span = hb.to - hb.from, top = Math.max(1, crew, ...(hb.busy || []));
    const rows = (hb.workers || []).map(worker => [worker.name, (worker.tickets || []).map(ticket => ticket.title).join(' · ')]);
    const minutes = new Map();
    const mark = (entry, row) => {
        if (!Number.isFinite(entry.at) || (entry.until ?? entry.at) < hb.from || entry.at > hb.to)
            return;
        const first = Math.max(0, Math.floor((entry.at - hb.from) / step));
        const last = Math.max(first, Math.floor((Math.min(hb.to, entry.until == null ? entry.at : entry.until - 1) - hb.from) / step));
        for (let index = first; index <= last; index++) {
            if (!minutes.has(index))
                minutes.set(index, []);
            minutes.get(index).push(rows.length);
        }
        rows.push(row);
    };
    for (const ship of hb.ships || [])
        if (ship.at <= now)
            mark(ship, [SAID[ship.outcome] || ship.outcome, [ship.title, ship.reason].filter(Boolean).join(' · ')]);
    for (const event of hb.events || [])
        mark(event, [event.status || KIND[event.kind] || 'Event', event.title]);
    for (const event of hb.ahead || [])
        if (event.at > now && !(hb.events || []).some(e => e.at === event.at && e.title === event.title))
            mark(event, [KIND[event.kind] || 'Event', event.title]);
    const points = Array.from({ length: Math.ceil(span / step) + 1 }, (_, i) => {
        const at = Math.min(hb.to, hb.from + i * step), past = at <= now, count = hb.busy?.[i];
        return [+(100 * (at - hb.from) / span).toFixed(4), past && Number.isFinite(count) ? +(100 - count / top * 92).toFixed(2) : null,
            past && Number.isFinite(count) ? `${count} of ${crew} seats working` : past ? 'Heartbeat' : 'Ahead',
            readingTime.format(at),
            [...(past ? hb.working?.[i] || [] : []), ...(minutes.get(i) || [])], at];
    });
    return { points, rows };
}
export function heartbeatHtml(hb, { crew = 1, now = Date.now(), chartReader } = {}) {
    if (!hb || !Number.isFinite(hb.from) || !Number.isFinite(hb.to) || hb.to <= hb.from)
        return '';
    const span = hb.to - hb.from, x = (ms) => Math.max(0, Math.min(100, ((ms - hb.from) / span) * 100));
    const top = Math.max(1, crew, ...(hb.busy || []));
    const step = hb.step || 60000, busy = hb.busy || [];
    let line = '';
    busy.forEach((n, i) => {
        const px = (x(hb.from + i * step) * 10).toFixed(1), py = (100 - (n / top) * 92).toFixed(1);
        line += i ? ` H${px} V${py}` : `M${px} ${py}`;
    });
    const endX = (x(Math.min(now, hb.from + busy.length * step)) * 10).toFixed(1);
    if (busy.length)
        line += ` H${endX}`;
    const area = busy.length ? `${line} V100 H${(x(hb.from) * 10).toFixed(1)} Z` : '';
    const last = busy.at(-1) ?? 0, nowX = x(now), working = last > 0;
    const ships = (hb.ships || []).filter((s) => s.at >= hb.from && s.at <= now);
    const settled = ships.filter((s) => s.outcome === 'shipped' || BAD.has(s.outcome)).reduce((a, s) => (!a || s.at >= a.at ? s : a), null);
    const dots = ships.map((s) => {
        const said = `${clock(s.at)} · ${SAID[s.outcome] || s.outcome}${s.title ? ` · ${s.title}` : ''}`;
        return `<li class="k-heartbeat-ship" data-tone="${tone(s.outcome, s === settled)}" style="left:${x(s.at).toFixed(2)}%" aria-label="${esc(said)}"></li>`;
    }).join('');
    const ahead = (hb.ahead || []).filter((a) => a.at > now && a.at <= hb.to).map((a) => {
        const said = `${KIND[a.kind] || 'Event'} · ${clock(a.at)}`;
        return `<span class="k-heartbeat-event${a.kind === 'reset' ? ' reset' : ''}${x(a.at) > 90 ? ' end' : ''}" style="left:${x(a.at).toFixed(2)}%" aria-label="${esc(a.title || said)}"><span>${esc(said)}</span></span>`;
    }).join('');
    const ticks = [];
    const first = Math.ceil(hb.from / 3600000) * 3600000;
    for (let t = first; t <= hb.to; t += 7200000)
        if (Math.abs(x(t) - nowX) > 12)
            ticks.push(`<span${x(t) < 8 ? ' class="start"' : x(t) > 92 ? ' class="end"' : ''} style="left:${x(t).toFixed(2)}%">${hourLabel(t)}</span>`);
    const shipped = ships.filter((s) => s.outcome === 'shipped').length, back = ships.filter((s) => BAD.has(s.outcome)).length;
    const summary = `${last} of ${crew} seats working now; in the last ${Math.round((now - hb.from) / 3600000)} hours ${shipped} releases shipped and ${back} came back.`;
    const reader = chartReader?.({ ...heartbeatReading(hb, { crew, now }), label: 'Company heartbeat' }) || { attributes: '', overlay: '' };
    return `<figure class="k-heartbeat${chartReader ? ' k-chart k-chart-detail' : ''}" data-chart-step ${reader.attributes} style="--now:${nowX.toFixed(2)}%">
<div class="k-chart-plot"><div class="k-chart-area"><div class="k-heartbeat-plot"><svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="k-heartbeat-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>${area ? `<path class="k-heartbeat-area" d="${area}"/>` : ''}${line ? `<path class="k-heartbeat-line" d="${line}"/>` : ''}</svg><span class="k-heartbeat-ahead" aria-hidden="true"></span><span class="k-heartbeat-now${working ? ' work' : ''}" style="bottom:${((last / top) * 92).toFixed(1)}%" aria-hidden="true"></span>${ahead}</div>
<ol class="k-heartbeat-ships" aria-label="Releases">${dots}</ol>${reader.overlay}</div></div>
<div class="k-heartbeat-axis" aria-hidden="true">${ticks.join('')}<span class="now${nowX < 8 ? ' start' : nowX > 92 ? ' end' : ''}">Now</span></div>
<figcaption class="k-sr-only">${esc(summary)}</figcaption></figure>`;
}
export function heartbeatSay(hb, { now = Date.now() } = {}) {
    const ships = (hb?.ships || []).filter((s) => s.at >= hb.from && s.at <= now);
    const shipped = ships.filter((s) => s.outcome === 'shipped').length, back = ships.filter((s) => BAD.has(s.outcome)).length;
    return { shipped, back, hours: hb ? Math.round((now - hb.from) / 3600000) : 0 };
}
