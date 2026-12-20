import { api } from './api.js';
import { esc, fmtWhen, ICONS } from './ui.js';
const LABEL = { tickets: 'Ticket', pages: 'Note', mail: 'Mail', games: 'Game run', jane: 'Jane chat' };
const GROUP = { tickets: 'Tickets', pages: 'Notes', mail: 'Mail', games: 'Game runs', jane: 'Jane chats' };
export function searchResultsHtml(items) {
    const groups = new Map();
    for (const r of items) {
        const kind = GROUP[r.source] ? r.source : 'conversations';
        if (!groups.has(kind))
            groups.set(kind, []);
        groups.get(kind).push(r);
    }
    return [...groups].map(([kind, rows]) => `<section class="cs-group" aria-label="${GROUP[kind] || 'Conversations'}"><h2 class="k-eyebrow">${GROUP[kind] || 'Conversations'} · ${rows.length}</h2><div class="k-ledger">${rows.map(r => `<a class="k-row wrap" data-link href="${esc(r.href)}"><span class="k-row-main"><span class="k-row-title">${esc(r.title)}</span><span class="k-row-sub">${esc(r.text.replace(/\s+/g, ' ').slice(0, 240))}</span><small class="k-muted">${esc(LABEL[r.source] || 'Conversation')}${r.at ? ' · ' + esc(fmtWhen(r.at)) : ''}</small></span></a>`).join('')}</div></section>`).join('');
}
let remembered = '';
export function mountSearch(root) {
    let gone = false, generation = 0, timer;
    remembered = new URL(globalThis.companyDemoLocation.href).searchParams.get('q') ?? remembered;
    root.innerHTML = `<div class="cr cs"><h1 class="k-sr-only">Search</h1>
    <form role="search"><label class="k-search">${ICONS.search || ''}<input type="search" aria-label="Search KaushOS" placeholder="Describe what you remember" value="${esc(remembered)}" maxlength="1000"></label></form>
    <p class="k-muted" role="status" data-status>Tickets, notes, mail, conversations and game runs.</p><div data-results></div></div>`;
    const input = root.querySelector('input'), status = root.querySelector('[data-status]'), results = root.querySelector('[data-results]');
    const find = async () => {
        const query = input.value.trim(), own = ++generation;
        remembered = input.value;
        const url = new URL(globalThis.companyDemoLocation.href);
        query ? url.searchParams.set('q', query) : url.searchParams.delete('q');
        history.replaceState(history.state, '', url);
        if (!query) {
            status.textContent = 'Tickets, notes, mail, conversations and game runs.';
            results.replaceChildren();
            results.removeAttribute('aria-busy');
            return;
        }
        status.textContent = 'Finding matches…';
        results.setAttribute('aria-busy', 'true');
        try {
            const d = await api('GET', '/api/company/search?q=' + encodeURIComponent(query));
            if (gone || own !== generation)
                return;
            status.textContent = d.items.length ? `${d.items.length} matches · ${d.mode === 'semantic' ? 'By meaning and words' : 'By words'}${d.at ? ' · Updated ' + fmtWhen(d.at) : ''}`
                : d.state === 'unavailable' ? 'Search is unavailable. Try again in a moment.' : d.state === 'waiting' && !d.at ? 'Search is getting ready when the PC is quiet. Try again shortly.' : 'No matches yet. Try a name or a few different words.';
            results.innerHTML = searchResultsHtml(d.items);
        }
        catch {
            if (!gone && own === generation) {
                status.textContent = 'Search could not load. Try again.';
                results.replaceChildren();
            }
        }
        finally {
            if (!gone && own === generation)
                results.removeAttribute('aria-busy');
        }
    };
    input.addEventListener('input', () => { ++generation; clearTimeout(timer); timer = setTimeout(find, 220); });
    root.querySelector('form').addEventListener('submit', e => { e.preventDefault(); clearTimeout(timer); find(); });
    if (remembered)
        find();
    return () => { gone = true; clearTimeout(timer); };
}
