import { textPreview } from './text-preview.js';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const VERB = { filed: 'Filed a ticket · ', named: 'Named it ', class: 'Made ', priority: 'Marked ', gave: 'Gave ', noted: 'Wrote on ', closed: 'Closed ', mail: 'Mailed ', memory: 'Saved to memory', preference: 'Saved your preference' };
export function actionsHtml(actions = [], { icons = {}, time = () => '', avatar = () => '', key = '', open = false } = {}) {
    if (!actions.length)
        return '';
    const first = (a) => String(a.text || a.detail || '').split(/\n+|\s+-\s+(?=\S)/).map((l) => textPreview(l.replace(/^[\s#>*\-•]+/, ''))).find(Boolean) || '';
    const savedCard = (a, i) => {
        const glyph = icons[a.kind === 'memory' ? 'actMemory' : 'actPreference'] || icons.actNoted || '';
        const note = `${a.count > 1 ? ` · ${a.count === 2 ? 'twice' : `${a.count} times`}` : ''}${first(a) ? ` · ${first(a)}` : ''}`;
        const body = `<i class="k-act-g" aria-hidden="true">${glyph}</i><span><b>${esc(VERB[a.kind])}</b><small>${esc(note)}</small></span><time class="k-message-time">${esc(time(a.at))}</time>${icons.chevron || ''}`;
        return a.href ? `<a class="k-act k-message k-saved" href="${esc(a.href)}" data-link data-action-id="${esc(a.id)}">${body}</a>` : `<button type="button" class="k-act k-message k-saved" data-saved-action="${esc(key)}:${i}" data-action-id="${esc(a.id)}">${body}</button>`;
    };
    const row = (a, i) => {
        if (a.kind === 'memory' || a.kind === 'preference')
            return savedCard(a, i);
        const detail = a.kind === 'gave' && a.owner ? ` to ${a.owner.name}` : a.kind === 'priority' ? ` ${a.detail}` : a.kind === 'class' ? ` a ${a.detail}` : a.detail && a.detail !== a.title ? ` · ${a.detail}` : '';
        const times = a.count > 1 ? ` · ${a.count === 2 ? 'twice' : `${a.count} times`}` : '', moved = a.status ? ` · moved to ${a.status}` : '';
        const sentence = `<span>${esc(VERB[a.kind] || '')}<b>${esc(a.title || '')}</b><small>${esc(`${times}${moved}${a.kind === 'noted' || !times ? detail : ''}`)}</small></span>`;
        const body = `<i class="k-act-g" aria-hidden="true">${icons[`act${a.kind[0].toUpperCase()}${a.kind.slice(1)}`] || icons.actNoted || ''}</i>${sentence}${a.kind === 'filed' && a.owner ? avatar(a.owner) : ''}<time class="k-message-time">${esc(time(a.at))}</time>${icons.chevron || ''}`;
        return a.href ? `<a class="k-act k-message" href="${esc(a.href)}" data-link data-action-id="${esc(a.id)}">${body}</a>` : `<button type="button" class="k-act k-message" data-saved-action="${esc(key)}:${i}" data-action-id="${esc(a.id)}">${body}</button>`;
    };
    return `<div class="k-acts" data-id="acts:${esc(key)}">${actions.map((a, i) => i < 3 || actions.length <= 4 || open ? row(a, i) : '').join('')}${actions.length > 4 ? `<button type="button" class="k-act k-act-more" data-more-actions="${esc(key)}" aria-expanded="${open}">${open ? 'Fewer actions' : `${actions.length - 3} more actions`}</button>` : ''}</div>`;
}
export function compactionHtml(it, time) {
    const tokens = value => Number.isFinite(value) && value >= 0 ? new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value).toLowerCase() : null;
    const before = tokens(it.before), after = tokens(it.after);
    const counts = before !== null && after !== null ? `<span class="k-num" aria-label="${it.before.toLocaleString('en')} to ${it.after.toLocaleString('en')} tokens">${before} → ${after} tokens</span>` : '';
    return `<div class="k-compacted k-message" data-id="${esc(it.id)}"><div class="k-compacted-line"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21 3-6 6m0-6v6h6M3 21l6-6m-6 0h6v6"/></svg><span>Context compacted</span><span class="k-compacted-more"><span>${counts}<time class="k-message-time">${esc(time(it.at))}</time></span></span></div>${it.summary ? `<p class="k-compacted-summary">${esc(it.summary)}</p>` : ''}</div>`;
}
