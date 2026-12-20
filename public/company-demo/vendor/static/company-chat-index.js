const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const CHIP = /<(a|span|button)\s[^>]*?class="k-focus-chip ca-chip" data-kind="(\w+)"[^>]*>((?:<svg[\s\S]*?<\/svg>|<i[^>]*><\/i>)<span>([\s\S]*?)<\/span>(?:<small>[\s\S]*?<\/small>)?)<\/\1>/g;
export const INDEX_FILTERS = [['all', 'All'], ['files', 'Files'], ['tickets', 'Tickets'], ['releases', 'Releases']];
const SHELF = { file: 'files', proposal: 'files', link: 'files', ticket: 'tickets', release: 'releases' };
export function indexEntries(items, html) {
    const seen = new Map();
    for (const item of items)
        for (const [, , kind, body, words] of String(html(item)).matchAll(CHIP)) {
            const key = `${kind}:${words}`;
            seen.delete(key);
            seen.set(key, { key, kind, body, at: item.at, id: item.id });
        }
    return [...seen.values()].reverse();
}
const whenWords = (at, now) => {
    const d = new Date(at), start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), days = Math.round((start(now) - start(d)) / 864e5);
    return days === 0 ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : days === 1 ? 'Yesterday' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};
export function indexHtml(entries, { filter = 'all', closeIcon = '', earlier = false, now = new Date() } = {}) {
    const rows = entries.filter((e) => filter === 'all' || SHELF[e.kind] === filter);
    const seg = INDEX_FILTERS.map(([value, label]) => `<button type="button" data-index-filter="${value}" aria-pressed="${value === filter}">${label}</button>`).join('');
    const list = rows.map((e) => `<li><button type="button" class="ca-index-row" data-index-jump="${esc(e.id)}"><span class="k-focus-chip ca-chip" data-kind="${esc(e.kind)}">${e.body}</span><time>${esc(whenWords(e.at, now))}</time></button></li>`).join('');
    return `<div class="k-subchat"><header class="k-subchat-head"><span class="k-subchat-who"><b>In this chat</b><small>${entries.length} ${entries.length === 1 ? 'thing' : 'things'}</small></span><button class="k-icon-btn" type="button" data-subchat-close aria-label="Close">${closeIcon}</button></header><div class="ca-index"><span class="k-seg" role="group" aria-label="Show">${seg}</span>${rows.length ? `<ul class="ca-index-list">${list}</ul>` : `<p class="ca-empty k-muted">${entries.length ? 'None of these in this chat.' : 'Files, tickets and releases this chat mentions show here.'}</p>`}${earlier ? '<button type="button" class="k-btn ghost tap" data-index-earlier>Look further back</button>' : ''}</div></div>`;
}
