export function releaseSummary(history, { now = Date.now() } = {}) {
    const day = 86400000, start = now - 7 * day;
    const releases = history.filter(row => row.kind !== 'daily-check' && Number.isFinite(row.at) && row.at <= now).toSorted((a, b) => a.at - b.at);
    const recent = releases.filter(row => row.at >= start);
    const live = row => ['shipped', 'phone check failed'].includes(row.outcome);
    const when = row => Number.isFinite(row.liveAt) ? row.liveAt : row.at;
    const attempts = new Map(), delivered = new Map(), samples = [];
    let totalDelivered = 0;
    for (const row of releases) {
        const keys = row.tickets?.length ? [...new Set(row.tickets.map(t => t.id).filter(Boolean))].map(id => 'ticket:' + id) : ['request:' + (row.requestId || row.releaseId || row.commit || row.at)];
        for (const key of keys) {
            if (delivered.has(key)) {
                if (!Number.isFinite(row.queuedAt) || row.queuedAt <= delivered.get(key))
                    continue;
                delivered.delete(key);
                attempts.delete(key);
            }
            const pending = attempts.get(key) || { first: Infinity, unknown: false };
            if (Number.isFinite(row.queuedAt) && row.queuedAt <= row.at)
                pending.first = Math.min(pending.first, row.queuedAt);
            else
                pending.unknown = true;
            attempts.set(key, pending);
            if (!live(row))
                continue;
            const at = when(row);
            delivered.set(key, at);
            if (at < start || at > now)
                continue;
            totalDelivered++;
            if (!pending.unknown && Number.isFinite(pending.first) && pending.first <= at)
                samples.push({ at, ms: at - pending.first });
        }
    }
    const average = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
    const dates = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' });
    const date = at => dates.format(at);
    const today = date(now), calendar = Date.parse(today + 'T12:00:00Z');
    const trend = Array.from({ length: 7 }, (_, i) => {
        const key = new Date(calendar - (6 - i) * day).toISOString().slice(0, 10);
        const rows = recent.filter(row => date(row.at) === key), timed = samples.filter(sample => date(sample.at) === key);
        return { date: key, tried: rows.length, live: rows.filter(live).length, averageMs: average(timed.map(sample => sample.ms)), measured: timed.length };
    });
    const lastLiveAt = releases.filter(live).reduce((latest, row) => { const at = when(row); return at <= now ? Math.max(latest, at) : latest; }, 0) || null;
    const releaseMs = average(recent.filter(row => live(row) && Number.isFinite(row.ms) && row.ms > 0).map(row => row.ms));
    return { tried: recent.length, live: recent.filter(live).length, releaseMs, averageMs: average(samples.map(sample => sample.ms)), measured: samples.length, totalDelivered, lastLiveAt, trend };
}
