export function turnStart(items, from) {
    if (!(from > 0))
        return 0;
    for (let wi = from - 1; wi >= 0; wi--) {
        const w = items[wi];
        if (w?.kind !== 'work' || w.active)
            continue;
        const next = items.slice(wi + 1).find(x => x.kind === 'work');
        const start = Date.parse(w.at), end = Math.min(w.end ? Date.parse(w.end) + 30000 : Infinity, next ? Date.parse(next.at) - 1 : Infinity);
        let anchor = wi;
        items.forEach((x, i) => { if (i > anchor && x.kind === 'them' && Date.parse(x.at) >= start && Date.parse(x.at) <= end)
            anchor = i; });
        return anchor >= from ? wi : from;
    }
    return from;
}
