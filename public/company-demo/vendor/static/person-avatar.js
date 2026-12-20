const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function avatar(p = {}, { size = '', gone = false, key = null } = {}) {
    const initial = esc((p.name || '?').trim()[0]?.toUpperCase() || '?');
    const id = p.id || p.staffId;
    const inner = id && p.picture === true ? `<img src="/staff/${esc(id)}.sm.svg" alt="" data-initial="${initial}">` : initial;
    return `<span${key != null ? ` data-key="${esc(key)}"` : ''} class="k-avatar${size ? ` ${size}` : ''}${gone ? ' gone' : ''}" aria-hidden="true">${inner}</span>`;
}
