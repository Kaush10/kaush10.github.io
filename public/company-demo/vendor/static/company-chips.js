const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const line = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const GLYPH = {
    file: line('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="M10 13h6M10 17h4"/>'),
    ticket: line('<path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 9v1M14 14v1"/>'),
    release: line('<path d="M12 3c3.5 2 5 5.5 5 9l-2.5 3h-5L7 12c0-3.5 1.5-7 5-9Z"/><circle cx="12" cy="10" r="1.6"/><path d="M9.5 17.5 8 21M14.5 17.5 16 21"/>'),
    link: line('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
    wait: line('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    mail: line('<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4 7.5 8 6 8-6"/>'),
    proposal: '<i class="ca-chip-dot" aria-hidden="true"></i>',
};
const fileName = (p) => String(p).split(/[\\/]/).filter(Boolean).pop() || String(p);
const chip = (kind, words, { href = '', tip = '', blank = false, state = '', act = '' } = {}) => {
    const body = `${GLYPH[kind]}<span>${esc(words)}</span>${state ? `<small>${esc(state)}</small>` : ''}`, tipped = tip ? ` data-tip="${esc(tip)}"` : '';
    if (act)
        return `<button type="button" class="k-focus-chip ca-chip" data-kind="${kind}" ${act}${tipped}>${body}</button>`;
    return href ? `<a class="k-focus-chip ca-chip" data-kind="${kind}" href="${esc(href)}"${tipped}${blank ? ' target="_blank" rel="noopener"' : ' data-link'}>${body}</a>` : `<span class="k-focus-chip ca-chip" data-kind="${kind}"${tipped}>${body}</span>`;
};
export const readablePath = (value) => {
    const rel = String(value).replace(/\\/g, '/').replace(/^[a-z]:\/agents\//i, '').replace(/^\.?\//, '');
    return /^[\w./ -]+\.md$/.test(rel) && !rel.split('/').includes('..') ? rel : '';
};
const proposalUrl = (text) => /\/proposals\/((?:[\w.%-]+\/)*[\w.%-]+\.html)(?![\w/])/.exec(String(text).replace(/\\/g, '/'))?.[0] || '';
const proposalChip = (url, titles, unviewed) => chip(unviewed?.has(url) ? 'proposal' : 'file', titles.get(url) || fileName(url), { href: url, tip: url, blank: true });
function codeChip(text, titles, states, tickets, unviewed) {
    const value = text.trim(), url = proposalUrl(value);
    if (url)
        return proposalChip(url, titles, unviewed);
    if (/^20\d\d-\d\d-\d\d-[a-z0-9-]{4,}$/.test(value)) {
        const t = tickets?.(value);
        return chip('ticket', t?.title || value.slice(11).replace(/-/g, ' '), { href: `/apps/company/work/${value}`, tip: value, state: t?.word || '' });
    }
    if (/^(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,12}$/.test(value))
        return chip('release', value.slice(0, 8), { href: `/apps/company/releases#${value}`, tip: value, state: states?.(value) || '' });
    if (/\s/.test(value) || !/[\w-]+\.(?:js|mjs|css|md|json|html|ps1|txt|py|ts|tsx|jsx|yml|yaml|svg)$/i.test(value))
        return null;
    const rel = readablePath(value);
    return chip('file', fileName(value), { tip: value, act: rel ? `data-read="${esc(rel)}"` : '' });
}
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SKIP = /(<a\b[\s\S]*?<\/a>|<button\b[\s\S]*?<\/button>|<code>[\s\S]*?<\/code>|<[^>]+>)/i;
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
function markChips(html, marks) {
    const lookup = new Map();
    for (const m of marks)
        for (const w of m.words)
            if (String(w).length >= 6 && !lookup.has(esc(w).toLowerCase()))
                lookup.set(esc(w).toLowerCase(), m);
    if (!lookup.size)
        return html;
    const find = new RegExp(`(?<![\\w-])(${[...lookup.keys()].sort((a, b) => b.length - a.length).map(escRe).join('|')})(?![\\w-])`, 'gi');
    return html.split(SKIP).map((part, i) => (i % 2 ? part : part.replace(find, (hit) => {
        const m = lookup.get(hit.toLowerCase());
        return chip(m.kind, unesc(hit), { act: `data-${m.kind}-chip="${esc(m.id ?? '')}"` });
    }))).join('');
}
const BARE = /(?<![\w/.-])(\/proposals\/(?:[\w.%-]+\/)*[\w.%-]+\.html|20\d\d-\d\d-\d\d-[a-z0-9-]{4,})(?![\w/-])/g;
const bareChips = (html, titles, states, tickets, unviewed) => html.split(SKIP).map((part, i) => (i % 2 ? part : part.replace(BARE, (hit) => codeChip(hit, titles, states, tickets, unviewed) || hit))).join('');
export function chipify(html, { refs = [], states = null, tickets = null, unviewed = null, marks = [] } = {}) {
    const titles = new Map(refs.map((r) => [r.url, r.title]));
    return String(html).split(/(<pre[\s\S]*?<\/pre>)/i).map((part, i) => (i % 2 ? part : markChips(bareChips(part
        .replace(/<code>([^<]+)<\/code>/g, (whole, text) => codeChip(text.replace(/&amp;/g, '&'), titles, states, tickets, unviewed) || whole)
        .replace(/<a\b[^>]*\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (whole, href, words) => {
        if (whole.includes('ca-chip'))
            return whole;
        const url = proposalUrl(href);
        if (url)
            return proposalChip(url, titles, unviewed);
        if (!/^https?:/i.test(href) || !/^https?:/i.test(words.trim()))
            return whole;
        try {
            return chip('link', new URL(href).hostname.replace(/^www\./, ''), { href, tip: href, blank: true });
        }
        catch {
            return whole;
        }
    }), titles, states, tickets, unviewed), marks))).join('');
}
export const readerHtml = ({ name, path, html = '', when = '', gone = false }, closeIcon = '') => `<div class="k-subchat"><header class="k-subchat-head"><span class="k-subchat-who"><b>${esc(name)}</b><small>${esc(when ? `${path} · ${when}` : path)}</small></span><button class="k-icon-btn" type="button" data-subchat-close aria-label="Close">${closeIcon}</button></header>${gone ? '<p class="ca-empty k-muted">This file isn’t there any more. It may have moved or been recycled.</p>' : `<div class="k-prose ca-reader-body">${html}</div>`}</div>`;
