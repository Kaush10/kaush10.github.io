const merge = (head, tail) => [...new Map([...tail, ...head].map(row => [row.id, row])).values()];
export function createWorkPages(request, query, seed = null) {
    let data = seed?.data || null, key = seed?.key || '', version = 0, pending = false, refreshing = false, stopped = false;
    return {
        async refresh() {
            const nextKey = query(), current = ++version, previous = nextKey === key ? data : null;
            key = nextKey;
            pending = false;
            refreshing = true;
            try {
                const params = new URLSearchParams(nextKey);
                if (previous?.revision)
                    params.set('revision', previous.revision);
                const head = await request('GET', `/api/company/work?${params}`, undefined, previous?.revision ? { fresh: true } : { awaitFresh: true });
                if (stopped || current !== version || query() !== nextKey)
                    return null;
                if (previous && !head.reset) {
                    const paging = { ...head.paging };
                    for (const stage of Object.keys(paging))
                        if (previous.items.filter(t => t.stage === stage).length > head.items.filter(t => t.stage === stage).length)
                            paging[stage] = previous.paging[stage];
                    const updates = new Map((head.changes || []).map(t => [t.id, t])), removed = new Set(head.removed || []);
                    const tail = previous.items.filter(t => !removed.has(t.id)).map(t => updates.get(t.id) || t);
                    const kept = new Map(tail.map(t => [t.id, t]));
                    const items = head.items.map(t => previous.revision && Array.isArray(head.changes) ? kept.get(t.id) || t : t);
                    data = { ...head, paging, dayPaging: previous.dayPaging, groupCounts: { ...previous.groupCounts, ...head.groupCounts }, items: merge(items, tail) };
                }
                else
                    data = head;
                return { data, key };
            }
            finally {
                if (current === version)
                    refreshing = false;
            }
        },
        async more(stage) {
            if (stopped || pending || refreshing || key !== query() || !data?.paging[stage])
                return null;
            const current = version, nextKey = key, cursor = data.paging[stage];
            pending = true;
            try {
                const params = new URLSearchParams(nextKey);
                params.set('stage', stage);
                params.set('cursor', cursor);
                params.set('limit', '50');
                const page = await request('GET', `/api/company/work?${params}`, undefined, { fresh: true });
                if (stopped || current !== version || nextKey !== query())
                    return null;
                if (page.revision !== data.revision)
                    return this.refresh();
                data = { ...data, items: merge(data.items, page.items), paging: { ...data.paging, [stage]: page.paging[stage] }, groupCounts: { ...data.groupCounts, ...page.groupCounts } };
                return { data, key };
            }
            finally {
                if (current === version)
                    pending = false;
            }
        },
        async day(day) {
            if (stopped || pending || refreshing || key !== query() || data?.dayPaging?.[day] === null)
                return null;
            const current = version, nextKey = key;
            pending = true;
            try {
                const params = new URLSearchParams(nextKey);
                params.set('stage', 'shipped');
                params.set('day', day);
                params.set('limit', '50');
                if (data.dayPaging?.[day])
                    params.set('cursor', data.dayPaging[day]);
                const page = await request('GET', `/api/company/work?${params}`, undefined, { fresh: true });
                if (stopped || current !== version || nextKey !== query())
                    return null;
                if (page.revision !== data.revision)
                    return this.refresh();
                data = { ...data, items: merge(data.items, page.items), dayPaging: { ...data.dayPaging, [day]: page.paging.shipped }, groupCounts: { ...data.groupCounts, ...page.groupCounts } };
                return { data, key };
            }
            finally {
                if (current === version)
                    pending = false;
            }
        },
        stop() { stopped = true; version++; pending = false; },
    };
}
