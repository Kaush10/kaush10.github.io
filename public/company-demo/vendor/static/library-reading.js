const READS = 'kos.library.reading.v1', BROWSE = 'kos.library.browse.v1';
const entries = new Map();
let positions, browsing;
const load = (store, key) => { try {
    return new Map(JSON.parse(globalThis[store].getItem(key) || '[]'));
}
catch {
    return new Map();
} };
const save = (store, key, map, limit) => {
    while (map.size > limit)
        map.delete(map.keys().next().value);
    try {
        globalThis[store].setItem(key, JSON.stringify([...map]));
    }
    catch { }
};
const remember = (map, key, value) => { map.delete(key); map.set(key, value); };
const finite = n => typeof n === 'number' && Number.isFinite(n);
export const validPosition = p => p && finite(p.top) && p.top >= 0 && finite(p.ratio) && p.ratio >= 0 && p.ratio <= 1
    && finite(p.offset) && (p.anchor === null || /^[a-f0-9]{8}:\d+$/.test(p.anchor)) ? p : null;
export function blockKey(text) {
    let hash = 2166136261;
    for (const char of String(text).replace(/\s+/g, ' ').trim())
        hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
    return (hash >>> 0).toString(16).padStart(8, '0');
}
export function textMatches(text, query) {
    const needle = String(query || '').trim();
    if (needle.length < 2)
        return [];
    const pattern = needle.split(/\s+/).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
    return [...String(text).matchAll(new RegExp(pattern, 'giu'))].map(m => ({ start: m.index, end: m.index + m[0].length }));
}
const BLOCKS = 'p,h2,h3,h4,li,blockquote,pre,td,th';
export function readingBlocks(body) {
    const all = [...(body.matches(BLOCKS) ? [body] : []), ...body.querySelectorAll(BLOCKS)];
    const seen = new Map();
    return all.filter(el => !el.querySelector(BLOCKS)).map(el => {
        const hash = blockKey(el.textContent), count = seen.get(hash) || 0;
        seen.set(hash, count + 1);
        el.dataset.readingKey = `${hash}:${count}`;
        return el;
    });
}
function clearPassages(blocks) {
    for (const block of blocks) {
        for (const mark of block.querySelectorAll('mark.k-reader-match[data-reader-match]'))
            mark.replaceWith(...mark.childNodes);
        block.normalize();
    }
}
export function markPassages(blocks, query) {
    clearPassages(blocks);
    const groups = [];
    for (const block of blocks) {
        const doc = block.ownerDocument, walker = doc.createTreeWalker(block, 4), nodes = [];
        let node, text = '';
        while ((node = walker.nextNode())) {
            nodes.push({ node, start: text.length });
            text += node.nodeValue;
        }
        const matches = textMatches(text, query);
        for (const match of matches)
            groups.push({ block, match, marks: [] });
        const inBlock = groups.slice(groups.length - matches.length);
        for (const { node: original, start } of nodes) {
            const end = start + original.nodeValue.length;
            for (let i = matches.length - 1; i >= 0; i--) {
                const match = matches[i], from = Math.max(start, match.start), to = Math.min(end, match.end);
                if (from >= to)
                    continue;
                const part = original.splitText(from - start);
                part.splitText(to - from);
                const mark = doc.createElement('mark');
                mark.className = 'k-reader-match';
                mark.dataset.readerMatch = String(groups.length - matches.length + i);
                part.replaceWith(mark);
                mark.append(part);
                inBlock[i].marks.push(mark);
            }
        }
    }
    return groups;
}
function viewportTop(scroller) {
    const top = scroller === scroller.ownerDocument.scrollingElement ? 0 : Math.max(0, scroller.getBoundingClientRect().top);
    const headerElement = scroller.querySelector?.(':scope > .os-header')
        || scroller.closest?.('.ph-screen')?.querySelector(':scope > .os-header, :scope > .app-header');
    const header = headerElement ? readingRect(headerElement, scroller) : null;
    return header?.height && header.top <= top + 1 ? Math.max(top, header.bottom) : top;
}
function readingRect(el, scroller) {
    const rect = el.getBoundingClientRect();
    let rise = 0;
    if (typeof getComputedStyle === 'function')
        for (let node = el; node && node !== scroller; node = node.parentElement) {
            const transform = getComputedStyle(node).transform;
            if (transform && transform !== 'none')
                rise += new DOMMatrixReadOnly(transform).m42;
        }
    return { top: rect.top - rise, bottom: rect.bottom - rise, height: rect.height };
}
export function capturePosition(scroller, blocks) {
    const top = viewportTop(scroller), block = blocks.find(el => readingRect(el, scroller).bottom > top + 1);
    const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    return { anchor: block?.dataset.readingKey || null, offset: block ? readingRect(block, scroller).top - top : 0,
        top: Math.max(0, scroller.scrollTop), ratio: max ? Math.min(1, Math.max(0, scroller.scrollTop / max)) : 0 };
}
export function restorePosition(scroller, blocks, position) {
    if (!validPosition(position))
        return false;
    const block = blocks.find(el => el.dataset.readingKey === position.anchor);
    const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    scroller.scrollTop = block ? Math.min(max, Math.max(0, scroller.scrollTop + readingRect(block, scroller).top - viewportTop(scroller)
        - Math.max(position.offset, 1 - readingRect(block, scroller).height))) : max * position.ratio;
    return true;
}
const routeOf = () => globalThis.companyDemoLocation.pathname + globalThis.companyDemoLocation.search;
const entryOf = () => { const n = history.state?.kaushosNavigation; return n ? n.key || `${n.session}:${n.depth}` : ''; };
export function selectReadingPosition({ entry, route, stamp, query, saved }) {
    return entry && entry.route === route && entry.stamp === stamp && validPosition(entry.position)
        || (!query ? validPosition(saved) : null);
}
export function trackLibraryReading(body, scroller, { path, query = '', controls = null }) {
    positions ||= load('localStorage', READS);
    const route = routeOf(), stamp = entryOf(), key = `${stamp}|${route}`;
    const blocks = readingBlocks(body), matches = markPassages(blocks, query);
    const entry = entries.get(key) || history.state?.libraryReading;
    const position = selectReadingPosition({ entry, route, stamp,
        query, saved: positions.get(path) });
    let gone = false, ready = false, timer = 0, latest = null, active = -1;
    const matchKey = group => group ? `${group.block.dataset.readingKey}:${group.match.start}:${group.match.end}` : null;
    const count = controls?.querySelector('[data-reader-count]');
    const buttons = controls ? [...controls.querySelectorAll('[data-reader-step]')] : [];
    if (controls) {
        controls.hidden = !matches.length;
        controls.querySelector('[data-reader-query]').textContent = query.trim();
        for (const button of buttons)
            button.disabled = matches.length < 2;
    }
    function inset() {
        if (!controls || controls.hidden)
            return 0;
        const top = scroller === scroller.ownerDocument.scrollingElement ? 0 : Math.max(0, scroller.getBoundingClientRect().top);
        const padding = Number.parseFloat(getComputedStyle(scroller).paddingTop) || 0;
        controls.style.setProperty('--k-reader-find-top', `${Math.max(0, viewportTop(scroller) - top - padding)}px`);
        return controls.getBoundingClientRect().height;
    }
    function select(index) {
        for (const mark of matches[active]?.marks || [])
            mark.classList.remove('active');
        active = index;
        for (const mark of matches[active]?.marks || [])
            mark.classList.add('active');
        if (count)
            count.textContent = `${active + 1} of ${matches.length}`;
        const group = matches[active];
        for (let pane = group?.marks[0]?.parentElement; pane && body.contains(pane); pane = pane.parentElement) {
            if (pane.scrollWidth <= pane.clientWidth || !/(auto|scroll)/.test(getComputedStyle(pane).overflowX))
                continue;
            const box = pane.getBoundingClientRect(), rects = group.marks.map(mark => mark.getBoundingClientRect());
            const left = Math.min(...rects.map(rect => rect.left)), right = Math.max(...rects.map(rect => rect.right));
            if (left < box.left)
                pane.scrollLeft += left - box.left;
            else if (right > box.right)
                pane.scrollLeft += Math.min(left - box.left, right - box.right);
        }
    }
    function reveal() {
        const mark = matches[active]?.marks[0];
        if (mark)
            scroller.scrollTop += readingRect(mark, scroller).top - viewportTop(scroller) - inset() - 32;
    }
    function step(delta) {
        if (!ready || matches.length < 2)
            return;
        select((active + delta + matches.length) % matches.length);
        reveal();
        flush();
    }
    const click = e => { const button = e.target.closest('[data-reader-step]'); if (button && controls.contains(button))
        step(Number(button.dataset.readerStep)); };
    const keydown = e => {
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !['ArrowUp', 'ArrowDown'].includes(e.key))
            return;
        e.preventDefault();
        step(e.key === 'ArrowUp' ? -1 : 1);
    };
    controls?.addEventListener('click', click);
    controls?.addEventListener('keydown', keydown);
    window.addEventListener('resize', inset);
    function capture() {
        if (!ready || !body.isConnected)
            return;
        latest = capturePosition(scroller, blocks);
        const value = { route, stamp, position: latest, match: matchKey(matches[active]) };
        remember(entries, key, value);
        while (entries.size > 80)
            entries.delete(entries.keys().next().value);
        if (routeOf() === route && entryOf() === stamp) {
            try {
                history.replaceState({ ...history.state, libraryReading: value }, '');
            }
            catch { }
        }
    }
    function flush() {
        clearTimeout(timer);
        timer = 0;
        capture();
        if (latest) {
            remember(positions, path, latest);
            save('localStorage', READS, positions, 50);
        }
    }
    const scroll = () => { if (!timer)
        timer = setTimeout(flush, 150); };
    const frame = requestAnimationFrame(() => {
        if (gone)
            return;
        inset();
        if (!restorePosition(scroller, blocks, position)) {
            select(matches.length ? 0 : -1);
            if (matches.length)
                reveal();
            else
                scroller.scrollTop = 0;
        }
        else if (matches.length) {
            let restored = entry?.route === route && entry?.stamp === stamp ? matches.findIndex(group => matchKey(group) === entry.match) : -1;
            if (restored < 0) {
                const top = viewportTop(scroller) + inset();
                restored = matches.reduce((best, group, index) => Math.abs(readingRect(group.marks[0], scroller).top - top)
                    < Math.abs(readingRect(matches[best].marks[0], scroller).top - top) ? index : best, 0);
            }
            select(restored);
        }
        ready = true;
        flush();
    });
    scroller.addEventListener('scroll', scroll, { passive: true });
    body.addEventListener('click', flush, true);
    window.addEventListener('pagehide', flush);
    return () => {
        flush();
        gone = true;
        cancelAnimationFrame(frame);
        scroller.removeEventListener('scroll', scroll);
        body.removeEventListener('click', flush, true);
        window.removeEventListener('pagehide', flush);
        window.removeEventListener('resize', inset);
        controls?.removeEventListener('click', click);
        controls?.removeEventListener('keydown', keydown);
        if (controls)
            controls.hidden = true;
        clearPassages(blocks);
    };
}
export function browseContext(key, search = '') {
    browsing ||= load('sessionStorage', BROWSE);
    const saved = browsing.get(key) || {}, params = new URLSearchParams(search);
    const q = params.has('q') ? params.get('q') : saved.q || '';
    const type = params.get('type') || (params.has('q') ? 'all' : saved.type || 'all');
    return { q, type, top: q === saved.q && type === saved.type ? Math.max(0, Number(saved.top) || 0) : 0 };
}
export function saveBrowseContext(key, value, { url = false } = {}) {
    browsing ||= load('sessionStorage', BROWSE);
    remember(browsing, key, { q: value.q, type: value.type, top: Math.max(0, Number(value.top) || 0) });
    save('sessionStorage', BROWSE, browsing, 30);
    if (url) {
        const next = new URL(globalThis.companyDemoLocation.href);
        for (const [name, v] of [['q', value.q], ['type', value.type === 'all' ? '' : value.type]])
            v ? next.searchParams.set(name, v) : next.searchParams.delete(name);
        history.replaceState(history.state, '', next.pathname + next.search + next.hash);
    }
}
export function readingHref(href, query, from) {
    if (!query?.trim())
        return href;
    return `${href}?${new URLSearchParams({ q: query.trim(), from })}`;
}
export function readingBack(search, base) {
    const from = new URLSearchParams(search).get('from');
    try {
        if (!from?.startsWith('/') || from.startsWith('//'))
            return null;
        const url = new URL(from, 'https://library.local');
        return url.origin === 'https://library.local' && (url.pathname === base || url.pathname.startsWith(`${base}/`))
            ? url.pathname + url.search : null;
    }
    catch {
        return null;
    }
}
