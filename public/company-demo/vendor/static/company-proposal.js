import { esc, fmtTime, ICONS } from './ui.js';
export const proposalChipHtml = (list) => {
    if (!list?.length)
        return '';
    const tip = list.length > 1 ? `${list.length} proposals to see: ${list.map((p) => p.title).join(', ')}` : `Proposal to see: ${list[0].title}`;
    return `<span class="k-pill sm proposal" data-tip="${esc(tip)}"><span class="k-sr-only">${esc(tip)}</span><span aria-hidden="true">${list.length > 1 ? `${list.length} proposals` : 'Proposal'}</span></span>`;
};
export function proposalCardHtml(p, { pending = false } = {}) {
    const viewed = !!p.viewed;
    const by = p.author ? ` · ${esc(p.author)}` : '';
    const when = p.at ? `<time datetime="${esc(p.at)}">${esc(fmtTime(p.at))}</time>` : '';
    const seen = viewed ? `<span class="k-proposal-seen">${ICONS.check || ''}Viewed</span>`
        : `<button type="button" class="k-btn soft" data-proposal-viewed="${esc(p.url)}"${p.version ? ` data-proposal-version="${esc(p.version)}"` : ''}${pending ? ' disabled' : ''}>${pending ? 'Saving…' : 'Viewed'}</button>`;
    return `<section class="k-proposal"${viewed ? ' data-viewed' : ''} data-proposal="${esc(p.url)}"${p.version ? ` data-proposal-version="${esc(p.version)}"` : ''} aria-label="${esc(`Proposal: ${p.title}`)}">
<p class="k-proposal-eyebrow"><i class="k-proposal-dot" aria-hidden="true"></i><span class="k-proposal-kind">Proposal</span><span>${by}</span>${when ? `<span class="k-proposal-when">${when}</span>` : ''}</p>
<h3 class="k-proposal-title">${esc(p.title)}</h3>
<div class="k-proposal-acts"><a class="k-btn primary" href="${esc(p.url)}" target="_blank" rel="noopener">Open<span aria-hidden="true" class="k-proposal-go">${ICONS.open || '↗'}</span></a>${seen}</div>
</section>`;
}
export function proposalPillHtml(p, { pending = false } = {}) {
    const viewed = !!p.viewed, word = viewed ? 'Viewed' : p.updated ? 'Updated' : 'Proposal';
    const mark = viewed ? '' : `<button type="button" class="k-turn-go ca-seen" data-proposal-viewed="${esc(p.url)}"${p.version ? ` data-proposal-version="${esc(p.version)}"` : ''} aria-label="Mark ${esc(p.title)} as viewed"${pending ? ' disabled' : ''}>${ICONS.check || ''}</button>`;
    return `<p class="k-turn-end" data-state="${viewed ? 'viewed' : 'proposal'}"${viewed ? ' data-viewed' : ''} data-proposal="${esc(p.url)}"${p.version ? ` data-proposal-version="${esc(p.version)}"` : ''}><i aria-hidden="true"></i><b>${word}</b><a class="k-turn-link" href="${esc(p.url)}" target="_blank" rel="noopener"><span class="k-turn-what">${esc(p.title)}</span><span class="k-turn-go" aria-hidden="true">${ICONS.open || '↗'}</span><span class="k-sr-only">Open the proposal</span></a>${mark}</p>`;
}
export const proposalCardsHtml = (list, opts) => (list || []).map((p) => proposalCardHtml(p, { pending: opts?.pending?.has(p.url) })).join('');
