const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const g = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
export const GLYPHS = {
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 6 8 6 8-6"/>',
    'brown-dust-2': '<path d="M12 3.5 19.5 7.75v8.5L12 20.5l-7.5-4.25v-8.5zM8.5 8.5h4.75a2.25 2.25 0 0 1 0 4.5H8.5v4M8.5 13h5a2 2 0 0 1 0 4h-5V8.5"/>',
    today: '<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>',
    jane: `<g fill="currentColor" stroke="none">${Array.from({ length: 16 }, (_, i) => { const a = (i / 8 - 0.5) * Math.PI; return `<circle cx="${+(12 + 7.5 * Math.cos(a)).toFixed(2)}" cy="${+(12 + 7.5 * Math.sin(a)).toFixed(2)}" r="1.05"/>`; }).join('')}<circle cx="12" cy="12" r="1.6"/></g>`,
    company: '<path d="M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M14 9h4a1 1 0 0 1 1 1v10M3 20h18M8.5 8h2M8.5 11.5h2M8.5 15h2"/>',
    work: '<path d="m14.25 5.75 4 4M3.25 20.75l9-9M15.75 3.25l5 5-3 3-5-5z"/>',
    people: '<circle cx="9" cy="8.25" r="3"/><path d="M3.5 18.75a5.5 5.5 0 0 1 11 0M15.5 5.35a3 3 0 0 1 0 5.8M17 13.35a5.5 5.5 0 0 1 3.5 5.4"/>',
    runs: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    library: '<path d="M12 6.75C10.5 5.55 8.3 5.05 4 5.25v13c4.3-.2 6.5.3 8 1.5 1.5-1.2 3.7-1.7 8-1.5v-13c-4.3-.2-6.5.3-8 1.5zM12 6.75v13"/>',
    models: '<path d="M12 3.5 20 8l-8 4.5L4 8z"/><path d="m4 12 8 4.5 8-4.5"/><path d="m4 16 8 4.5 8-4.5"/>',
    health: '<path d="M3 12h4l2-5 4 10 2-5h6"/>',
    how: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    review: '<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M8.5 4v3M15.5 4v3M8.5 16.5v-3M12 16.5v-5M15.5 16.5v-2"/>',
    games: '<path d="M7.5 6h9a5 5 0 0 1 4.9 6l-.8 3.7a2.3 2.3 0 0 1-3.9 1.1l-2.3-2.3H9.6l-2.3 2.3a2.3 2.3 0 0 1-3.9-1.1L2.6 12A5 5 0 0 1 7.5 6z"/><path d="M7.5 9v3M6 10.5h3M15.5 10h.01M17.5 11.5h.01"/>',
    zzz: '<path d="M5 8.5h8l-8 10h8M15 5.5h4l-4 5h4"/>',
    genshin: '<circle cx="12" cy="12" r="8.5"/><path d="m12 3.5 2.25 7.25 7.25 1.25-7.25 1.25L12 20.5l-2.25-7.25L2.5 12l7.25-1.25z"/>',
    nikke: '<path d="M7 18V6l10 12V6"/>',
    music: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.5"/><path d="M12 6.25a5.75 5.75 0 0 1 5.75 5.75"/>',
    money: '<circle cx="12" cy="12" r="8.5"/><path d="M14.75 9.5c-.5-.95-1.5-1.5-2.75-1.5-1.55 0-2.75.85-2.75 2 0 2.75 5.5 1.25 5.5 4 0 1.15-1.2 2-2.75 2-1.25 0-2.25-.55-2.75-1.5M12 6.5v11"/>',
    storage: '<rect x="3" y="4.5" width="18" height="6.5" rx="2"/><rect x="3" y="13" width="18" height="6.5" rx="2"/><path d="M7 7.75h.01M7 16.25h.01M14 7.75h3M14 16.25h3"/>',
    pc: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    tv: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 21h8M8.5 3l3.5 3 3.5-3"/>',
    inbox: '<path d="M3 13l2.5-7.5A2 2 0 0 1 7.4 4h9.2a2 2 0 0 1 1.9 1.5L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/>',
    usage: '<path d="M4.5 18.25a8.5 8.5 0 1 1 15 0"/><path d="m12 14.25 3.5-4.5"/><circle cx="12" cy="14.25" r="1.25"/>',
    'jane-design': '<path d="M12 4 16.5 11h-9z"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><circle cx="16.75" cy="16.75" r="3.25"/>',
    me: '<circle cx="12" cy="7.9" r="3.75"/><path d="M4.5 19.9a7.5 7.5 0 0 1 15 0"/>',
    apps: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    releases: '<path d="M12 15.5V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4.5 14v4a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4"/>',
    'long-runs': '<circle cx="12" cy="13.5" r="6.5"/><path d="M12 13.5v-3M10 3.5h4M12 3.5V7"/>',
    'company-settings': '<path d="M4 7.5h9M17 7.5h3M4 16.5h3M11 16.5h9"/><circle cx="15" cy="7.5" r="2"/><circle cx="9" cy="16.5" r="2"/>',
    activity: '<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
    'pc-flagged': '<path d="M6.75 20.5v-17M6.75 4h10.5l-2 4 2 4H6.75"/>',
    'pc-power': '<path d="M13.5 3 5.5 13.5h6l-1 7.5 8-10.5h-6z"/>',
    'pc-jobs': '<path d="M10 7h10M10 12h10M10 17h10M4 7l1.25 1.25L7.5 6M4 12l1.25 1.25L7.5 11M4 17l1.25 1.25L7.5 16"/>',
    vault: '<rect x="3.5" y="4" width="17" height="5" rx="1.5"/><path d="M5 9v9.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V9M10 13h4"/>',
};
GLYPHS.kaushos = GLYPHS.jane.replace('<circle cx="12" cy="12" r="1.6"/>', '');
export const glyph = (id, fallback = 'apps') => g(GLYPHS[id] || GLYPHS[fallback] || GLYPHS.apps);
export function appIcon(id, { fallback = 'apps', size = 'md', state = '', stateId = '', label = '', extra = '' } = {}) {
    const icon = GLYPHS[id] ? id : null;
    const over = stateId ? `<span class="k-appicon-state" data-place-state="${esc(stateId)}">${state}</span>` : state ? `<span class="k-appicon-state">${state}</span>` : '';
    return `<span class="k-appicon ${size}${extra ? ` ${extra}` : ''}"${label ? ` role="img" aria-label="${esc(label)}"` : ' aria-hidden="true"'}${icon ? ` data-icon="${icon}"` : ''}>${glyph(id, fallback)}${over}</span>`;
}
