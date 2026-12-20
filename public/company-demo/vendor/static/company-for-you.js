const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const line = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const G = {
    tray: line('<path d="M3 13l2.5-7.5A2 2 0 0 1 7.4 4h9.2a2 2 0 0 1 1.9 1.5L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/>'),
    ask: line('<path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 17h-8l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 5Z"/>'),
    doc: line('<path d="M7 3.5h7L19 8.5V20a.5.5 0 0 1-.5.5h-11A.5.5 0 0 1 7 20Z"/><path d="M14 3.5v5h5"/>'),
    send: line('<path d="M12 19V5M6 11l6-6 6 6"/>'),
    inbox: line('<path d="M3 13l2.5-7.5A2 2 0 0 1 7.4 4h9.2a2 2 0 0 1 1.9 1.5L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/>'),
    clock: line('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    x: line('<path d="M7 7l10 10M17 7 7 17"/>'),
};
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const fold = rows => { const out = [], seen = new Map(); for (const r of rows) {
    if (!r.group) {
        out.push(r);
        continue;
    }
    const g = seen.get(r.group);
    if (g)
        g.n++;
    else {
        const row = { ...r, n: 1 };
        seen.set(r.group, row);
        out.push(row);
    }
} return out; };
const sides = rows => ({ needs: rows.filter(r => r.side === 'need'), looks: rows.filter(r => r.side === 'look'), theirs: rows.filter(r => r.side === 'agent') });
export function forYouKeyHtml(rows, { who = 'them', open = false, short = false } = {}) {
    const { needs, looks, theirs } = sides(fold(rows));
    const bit = (list, tone, word) => (list.length ? `<span class="ca-foryou-bit" data-tone="${tone}"><i aria-hidden="true"></i><b>${list.length}</b>${short ? '' : `<span>${esc(word)}</span>`}</span>` : '');
    const said = [needs.length ? plural(needs.length, 'needs you', 'need you') : '', looks.length ? plural(looks.length, 'proposal', 'proposals') : '', theirs.length ? `${theirs.length} waiting on ${who}` : ''].filter(Boolean).join(', ');
    return `<button type="button" class="${rows.length ? 'ca-foryou' : 'k-icon-btn ca-foryou-none'}" data-for-you aria-haspopup="dialog" aria-expanded="${open}" aria-label="${esc(said || 'Nothing waiting')}">${rows.length ? bit(needs, 'you', needs.length === 1 ? 'needs you' : 'need you') + bit(looks, 'look', looks.length === 1 ? 'proposal' : 'proposals') + bit(theirs, 'theirs', who) : G.tray}</button>`;
}
const title = r => (r.n > 1 ? (typeof r.many === 'function' ? r.many(r.n) : r.many) : r.what);
const wordsHtml = r => `<small>${esc(r.kind)}</small><b>${esc(title(r))}</b>`;
const hook = r => (r.side === 'need' ? ' data-foryou-answer' : r.href ? ` data-proposal-jump="${esc(r.href)}"` : r.moment ? ` data-foryou-moment="${esc(r.moment)}"` : r.spot ? ` data-foryou-spot="${esc(r.spot)}"` : '');
const keys = r => {
    if (r.side === 'need')
        return `<span class="ca-pending-keys amber"><button type="button" class="ca-pending-go" data-foryou-answer>Answer</button><button type="button" class="ca-pending-x" data-foryou-aside aria-label="Set aside">${G.x}</button></span>`;
    if (r.href)
        return `<span class="ca-pending-keys"><a class="ca-pending-go" href="${esc(r.href)}" target="_blank" rel="noopener">Open</a><button type="button" class="ca-pending-x" data-proposal-viewed="${esc(r.href)}"${r.version ? ` data-proposal-version="${esc(r.version)}"` : ''} aria-label="Close ${esc(r.what)}">${G.x}</button></span>`;
    return r.stop ? '<span class="ca-pending-keys"><button type="button" class="ca-pending-go" data-foryou-stop>Stop</button></span>' : '';
};
const rowHtml = r => `<li data-side="${r.side}" data-key="${esc(r.key || r.href || r.moment || `${r.kind}:${title(r)}`)}"><i class="ca-fy-tile" aria-hidden="true">${G[r.glyph] || G.clock}</i><button type="button" class="ca-foryou-words"${hook(r)}>${wordsHtml(r)}</button>${keys(r)}</li>`;
const group = (name, list) => (list.length ? `<section><h4>${esc(name)}<small>${list.length}</small></h4><ul>${list.map(rowHtml).join('')}</ul></section>` : '');
export function forYouPanelHtml(rows, { who = 'them' } = {}) {
    const { needs, looks, theirs } = sides(fold(rows));
    return `<div class="k-popout wide ca-foryou-pop" role="dialog" aria-label="For you" tabindex="-1">${rows.length ? group('Needs you', needs) + group('Proposals', looks) + group(`Waiting on ${who}`, theirs) : '<p class="k-popout-say">Nothing is waiting between you and this agent.</p>'}</div>`;
}
