export { openViewer } from './image-view.js';
import { onRoute } from './router.js';
import { afterPaint, leave, reducedMotion, time, tokens } from './motion.js';
globalThis.addEventListener?.('kos-draft-storage-error', e => toast(e.detail));
export const $ = (s, root = document) => root.querySelector(s);
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const NOTE_KIND = { preference: 'Preference', plan: 'Plan', follow_up: 'Follow up', fact: 'Fact' };
export function noteCards(notes, foot = '') {
    const days = new Map();
    for (const n of notes) {
        const k = n.day || '';
        if (!days.has(k))
            days.set(k, []);
        days.get(k).push(n);
    }
    const label = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) : 'Undated');
    const kind = (k) => NOTE_KIND[k] || (k ? k[0].toUpperCase() + k.slice(1).replace(/_/g, ' ') : 'Note');
    return `<div class="k-notes">${[...days].map(([d, list]) => `<section><h2>${esc(label(d))}</h2>${list.map((n) => `<blockquote class="k-note"><p>${esc(String(n.quote || '').replace(/\s+/g, ' ').trim())}</p><small>${esc(kind(n.kind))}</small></blockquote>`).join('')}</section>`).join('')}${foot ? `<p class="k-notes-foot">${esc(foot)}</p>` : ''}</div>`;
}
const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
export const ICONS = {
    law: svg('<path d="M12 4v16M6 8h12M4 14l2-6 2 6a2 2 0 0 1-4 0zM16 14l2-6 2 6a2 2 0 0 1-4 0zM8 20h8"/>'),
    type: svg('<path d="M5 7V5h14v2M12 5v14M9 19h6"/>'),
    palette: svg('<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.7-.8 1.4-1.8-.4-1.2.4-2.2 1.6-2.2h1.5a4 4 0 0 0 4-4c0-5-3.8-9-8.5-9z"/><circle cx="8" cy="11" r="1"/><circle cx="11" cy="7.5" r="1"/><circle cx="15.5" cy="8.5" r="1"/>'),
    space: svg('<path d="M4 6v12M20 6v12M8 12h8M8 12l2-2M8 12l2 2M16 12l-2-2M16 12l-2 2"/>'),
    material: svg('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M4 10h16"/>'),
    selector: svg('<rect x="3" y="8" width="18" height="8" rx="3"/><rect x="5" y="10" width="7" height="4" rx="2" fill="currentColor"/>'),
    button: svg('<rect x="4" y="8" width="16" height="8" rx="3"/>'),
    field: svg('<rect x="3" y="9" width="10" height="6" rx="3"/><circle cx="16" cy="12" r="3"/>'),
    status: svg('<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7.5" opacity=".5"/>'),
    surface: svg('<rect x="4" y="5" width="16" height="14" rx="3"/>'),
    motion: svg('<path d="M3 12c3-6 6-6 9 0s6 6 9 0"/>'),
    list: svg('<path d="M8 7h12M8 12h12M8 17h12M4 7h.01M4 12h.01M4 17h.01"/>'),
    gamepad: svg('<path d="M7 9h10a4 4 0 0 1 4 4l-.5 3a2.5 2.5 0 0 1-4.3 1.2L15 16H9l-1.2 1.2A2.5 2.5 0 0 1 3.5 16L3 13a4 4 0 0 1 4-4z"/>'),
    spark: svg('<path d="m12 3.5 1.9 5.3 5.3 1.9-5.3 1.9-1.9 5.3-1.9-5.3-5.3-1.9 5.3-1.9z"/>'),
    chart: svg('<path d="M4 19h16M6 15l4-5 3 3 5-7"/>'),
    sliders: svg('<path d="M5 7h14M5 12h14M5 17h14"/><circle cx="9" cy="7" r="1.6" fill="currentColor"/><circle cx="15" cy="12" r="1.6" fill="currentColor"/><circle cx="8" cy="17" r="1.6" fill="currentColor"/>'),
    gate: svg('<path d="m12 3.5 7 2.5v6c0 4.5-3 7.5-7 8.5-4-1-7-4-7-8.5V6z"/><path d="m9 12 2 2 4-4"/>'),
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/></svg>',
    actFiled: svg('<path d="M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM12 9v6m-3-3h6"/>', 'style="stroke-width:1.5"'),
    actNamed: svg('<path d="M4 7h9M4 7v3a2 2 0 0 0 0 4v4h14v-4M12 14l7-7 2 2-7 7-3 1z"/>', 'style="stroke-width:1.5"'),
    actClass: svg('<path d="M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM9 10h6m-6 4h4"/>', 'style="stroke-width:1.5"'),
    actPriority: svg('<path d="M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM12 9v4m0 2h.01"/>', 'style="stroke-width:1.5"'),
    actGave: svg('<path d="M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM8 12h8m-3-3 3 3-3 3"/>', 'style="stroke-width:1.5"'),
    actNoted: svg('<path d="M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM8 10h8m-8 4h6"/>', 'style="stroke-width:1.5"'),
    actClosed: svg('<path d="M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM8 12l3 3 5-6"/>', 'style="stroke-width:1.5"'),
    actMail: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>', 'style="stroke-width:1.5"'),
    heart: svg('<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>', 'aria-hidden="true" style="stroke-width:1.5"'),
    actMemory: svg('<path d="M6 3h12v18l-6-4-6 4z"/>', 'style="stroke-width:1.5"'),
    actPreference: svg('<path d="M12 20S3 14 3 8a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6-9 12-9 12z"/>', 'style="stroke-width:1.5"'),
    compact: svg('<path d="m3 6 6 6-6 6m18-12-6 6 6 6"/>', 'style="stroke-width:1.5"'),
    queue: svg('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', 'style="stroke-width:1.5"'),
    steer: svg('<path d="M3 19h9a6 6 0 0 0 6-6V4M13.5 8.5 18 4l4.5 4.5"/>', 'style="stroke-width:1.6"'),
    drag: svg('<path d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01"/>'),
    pencil: svg('<path d="m4 16 12-12 4 4L8 20H4zM13 7l4 4"/>', 'style="stroke-width:1.5"'),
    claude: '<svg viewBox="0 0 256 257" fill="currentColor" aria-hidden="true"><path d="m50.228 170.321 50.357-28.257.843-2.463-.843-1.361h-2.462l-8.426-.518-28.775-.778-24.952-1.037-24.175-1.296-6.092-1.297L0 125.796l.583-3.759 5.12-3.434 7.324.648 16.202 1.101 24.304 1.685 17.629 1.037 26.118 2.722h4.148l.583-1.685-1.426-1.037-1.101-1.037-25.147-17.045-27.22-18.017-14.258-10.37-7.713-5.25-3.888-4.925-1.685-10.758 7-7.713 9.397.649 2.398.648 9.527 7.323 20.35 15.75L94.817 91.9l3.889 3.24 1.555-1.102.195-.777-1.75-2.917-14.453-26.118-15.425-26.572-6.87-11.018-1.814-6.61c-.648-2.723-1.102-4.991-1.102-7.778l7.972-10.823L71.42 0 82.05 1.426l4.472 3.888 6.61 15.101 10.694 23.786 16.591 32.34 4.861 9.592 2.592 8.879.973 2.722h1.685v-1.556l1.36-18.211 2.528-22.36 2.463-28.776.843-8.1 4.018-9.722 7.971-5.25 6.222 2.981 5.12 7.324-.713 4.73-3.046 19.768-5.962 30.98-3.889 20.739h2.268l2.593-2.593 10.499-13.934 17.628-22.036 7.778-8.749 9.073-9.657 5.833-4.601h11.018l8.1 12.055-3.628 12.443-11.342 14.388-9.398 12.184-13.48 18.147-8.426 14.518.778 1.166 2.01-.194 30.46-6.481 16.462-2.982 19.637-3.37 8.88 4.148.971 4.213-3.5 8.62-20.998 5.184-24.628 4.926-36.682 8.685-.454.324.519.648 16.526 1.555 7.065.389h17.304l32.21 2.398 8.426 5.574 5.055 6.805-.843 5.184-12.962 6.611-17.498-4.148-40.83-9.721-14-3.5h-1.944v1.167l11.666 11.406 21.387 19.314 26.767 24.887 1.36 6.157-3.434 4.86-3.63-.518-23.526-17.693-9.073-7.972-20.545-17.304h-1.36v1.814l4.73 6.935 25.017 37.59 1.296 11.536-1.814 3.76-6.481 2.268-7.13-1.297-14.647-20.544-15.1-23.138-12.185-20.739-1.49.843-7.194 77.448-3.37 3.953-7.778 2.981-6.48-4.925-3.436-7.972 3.435-15.749 4.148-20.544 3.37-16.333 3.046-20.285 1.815-6.74-.13-.454-1.49.194-15.295 20.999-23.267 31.433-18.406 19.702-4.407 1.75-7.648-3.954.713-7.064 4.277-6.286 25.47-32.405 15.36-20.092 9.917-11.6-.065-1.686h-.583L44.07 198.125l-12.055 1.555-5.185-4.86.648-7.972 2.463-2.593 20.35-13.999-.064.065Z"/></svg>',
    gemini: '<svg class="k-spark" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 1.5c.6 5.6 4.9 9.9 10.5 10.5-5.6.6-9.9 4.9-10.5 10.5C11.4 16.9 7.1 12.6 1.5 12 7.1 11.4 11.4 7.1 12 1.5z"/></svg>',
    openai: '<svg viewBox="100 100 411 411" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M252.794 108.802C289.191 99.0484 326.265 110.305 351.148 135.135C385.113 126.072 422.85 134.862 449.492 161.505C476.136 188.149 484.925 225.888 475.862 259.85V259.854C500.696 284.735 511.95 321.81 502.198 358.207C492.447 394.602 464.161 421.084 430.215 430.217C421.083 464.162 394.603 492.448 358.206 502.199C321.812 511.951 284.734 500.693 259.852 475.864C225.887 484.927 188.15 476.137 161.507 449.495C134.864 422.851 126.073 385.111 135.136 351.149C110.304 326.266 99.0496 289.192 108.801 252.795C118.552 216.4 146.84 189.918 180.784 180.785C189.917 146.841 216.396 118.553 252.794 108.802ZM374.292 407.145C374.292 411.271 372.092 415.086 368.517 417.148L283.723 466.102C302.487 480.585 327.555 486.459 352.217 479.852C386.997 470.532 410.068 439.312 410.555 405.006V317.717C410.555 315.08 409.125 312.621 406.843 311.303L374.292 292.509V407.145ZM251.868 415.897C248.296 417.959 243.893 417.959 240.317 415.897L155.526 366.942C152.366 390.436 159.811 415.08 177.866 433.136H177.863C203.325 458.594 241.896 462.962 271.85 446.232L347.449 402.586C349.735 401.268 351.148 398.8 351.148 396.163V358.579L251.868 415.897ZM368.602 220.628C366.319 219.309 363.474 219.318 361.191 220.637L328.641 239.431L427.921 296.749C431.496 298.811 433.697 302.627 433.697 306.752V404.661C455.622 395.654 473.244 376.881 479.851 352.218C489.169 317.442 473.668 281.85 444.201 264.274L368.602 220.628ZM177.303 206.34C155.377 215.348 137.756 234.122 131.148 258.783C121.832 293.561 137.331 329.153 166.799 346.727L242.398 390.373C244.68 391.692 247.525 391.684 249.807 390.366L282.357 371.572L183.078 314.253C179.504 312.189 177.303 308.375 177.303 304.251V206.34ZM259.849 279.145V331.858L305.5 358.213L351.15 331.858V279.145L305.5 252.789L259.849 279.145ZM327.276 144.9C308.512 130.418 283.445 124.543 258.782 131.15C224.002 140.471 200.931 171.691 200.445 205.995V293.286C200.445 295.923 201.875 298.381 204.158 299.7L236.707 318.493V203.856C236.707 199.731 238.909 195.916 242.483 193.853L327.276 144.9ZM433.137 177.867C407.675 152.407 369.103 148.038 339.149 164.769L263.55 208.415C261.265 209.734 259.852 212.202 259.852 214.838V252.423L359.132 195.105C362.703 193.041 367.108 193.041 370.682 195.105L455.473 244.06C458.635 220.567 451.189 195.922 433.135 177.867H433.137Z"/></svg>',
    codex: svg('<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>', 'stroke-width="2"'),
    eleven: svg('<path d="M9 5v14M15 5v14"/>', 'stroke-width="2.4"'),
    zzz: svg('<path d="M6 7h8l-8 10h8"/><path d="M15 5h4l-4 5h4"/>'),
    apps: svg('<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>'),
    pc: svg('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
    inbox: svg('<path d="M3 13l2.5-7.5A2 2 0 0 1 7.4 4h9.2a2 2 0 0 1 1.9 1.5L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/>'),
    plan: svg('<rect x="3" y="5" width="6" height="6" rx="1"/><path d="m3 17 2 2 4-4M13 7h8M13 17h8"/>'),
    archive: svg('<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4"/>'),
    trays: svg('<path d="M3 15l2-6.5A2 2 0 0 1 6.9 7h10.2a2 2 0 0 1 1.9 1.5L21 15v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 15h5l1.5 2h5L16 15h5M7 4h10"/>'),
    agents: svg('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 10h8M8 13h5"/>'),
    open: svg('<path d="M7 17 17 7M9 7h8v8"/>', 'width="15" height="15" stroke-width="2"'),
    chevron: svg('<path d="m9 5 7 7-7 7"/>', 'width="16" height="16" stroke-width="2"'),
    chevronDown: svg('<path d="m6 9 6 6 6-6"/>', 'width="20" height="20" aria-hidden="true"'),
    back: svg('<path d="m15 5-7 7 7 7"/>', 'stroke-width="2"'),
    send: svg('<path d="M12 19V5M6 11l6-6 6 6"/>', 'stroke-width="2.2"'),
    plus: svg('<path d="M12 5v14M5 12h14"/>', 'stroke-width="2"'),
    history: svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>'),
    settings: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    close: svg('<path d="M6 6l12 12M18 6 6 18"/>', 'stroke-width="2"'),
    clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', 'stroke-width="1.6"'),
    thumbUp: svg('<path d="M7 10v11"/><path d="M15 5.9 14 10h5.8a2 2 0 0 1 1.9 2.6l-2.3 7.5A2 2 0 0 1 17.5 21H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h2.8a2 2 0 0 0 1.8-1.1L12 2a3.1 3.1 0 0 1 3 3.9z"/>'),
    thumbDown: svg('<path d="M17 14V3"/><path d="M9 18.1 10 14H4.2a2 2 0 0 1-1.9-2.6l2.3-7.5A2 2 0 0 1 6.5 3H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-2.8a2 2 0 0 0-1.8 1.1L12 22a3.1 3.1 0 0 1-3-3.9z"/>'),
    mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
    keyboard: svg('<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>'),
    pin: svg('<path d="M9 3h6M10 3v6l-3 4h10l-3-4V3M12 13v8"/>'),
    mail: svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/>'),
    undo: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
    clip: svg('<path d="m21 11.5-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9"/>'),
    sync: svg('<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 3v5h5M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 21v-5h-5"/>'),
    bell: svg('<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>'),
    speaker: svg('<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>'),
    volumeDown: svg('<path d="M11 5 6 9H2v6h4l5 4zM16 9a5 5 0 0 1 0 6"/>'),
    volumeUp: svg('<path d="M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>'),
    mute: svg('<path d="M11 5 6 9H2v6h4l5 4zM17 9l5 6m0-6-5 6"/>'),
    home: svg('<path d="m3 10 9-7 9 7v10H3zM9 20v-7h6v7"/>'),
    source: svg('<rect x="5" y="3" width="16" height="15" rx="2"/><path d="M9 22h8M13 18v4M1 10h12m-4-4 4 4-4 4"/>'),
    return: svg('<path d="m9 5-5 5 5 5M4 10h10a6 6 0 0 1 0 12"/>'),
    playPause: svg('<path d="m4 4 10 8-10 8zM18 4v16M22 4v16"/>'),
    phone: svg('<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>'),
    chip: svg('<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>', 'stroke-width="1.8"'),
    play: svg('<path d="M7 4v16l13-8z"/>', 'fill="currentColor" stroke="none"'),
    search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
    chat: svg('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'),
    eye: svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    block: svg('<circle cx="12" cy="12" r="9"/><path d="m5.7 5.7 12.6 12.6"/>'),
    pen: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
    doc: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>'),
    print: svg('<path d="M7 9V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v5"/><path d="M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="7" y="14" width="10" height="7" rx="1"/>'),
    brain: svg('<path d="M9 4a3 3 0 0 0-3 3v.5A3 3 0 0 0 4 10.3a3 3 0 0 0 1 4.9V16a3 3 0 0 0 4 2.8V4.4A3 3 0 0 0 9 4zM15 4a3 3 0 0 1 3 3v.5a3 3 0 0 1 2 2.8 3 3 0 0 1-1 4.9V16a3 3 0 0 1-4 2.8V4.4A3 3 0 0 1 15 4z"/>'),
    hammer: svg('<path d="m14 6 4 4M3 21l9-9M15.5 3.5l5 5-3 3-5-5z"/>'),
    compass: svg('<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>'),
    wrench: svg('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>'),
    flag: svg('<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>'),
    info: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.75h.01"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    record: svg('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.5"/><path d="M12 6.25a5.75 5.75 0 0 1 5.75 5.75"/>'),
    keep: svg('<path d="M4 18h16M6 18v-5h4v5M10 18V6h4v12M14 18v-8h4v8"/>'),
    offline: svg('<path d="M12 4v10M8 10l4 4 4-4"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>'),
    crate: svg('<path d="M4.5 20V5.5M8.5 20V3.5M12.5 20V6"/><path d="m15.5 6.6 4 13"/>'),
    calendar: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    today: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
    company: svg('<path d="M4 20.5V5.5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v15M14 9.5h5a1 1 0 0 1 1 1v10M2.5 20.5h19M7.5 8h3M7.5 11.5h3M7.5 15h3"/>'),
    games: svg('<path d="M7.5 7h9a5 5 0 0 1 4.9 6l-.8 3.7a2.3 2.3 0 0 1-3.9 1.1L14.4 15.5H9.6l-2.3 2.3a2.3 2.3 0 0 1-3.9-1.1L2.6 13A5 5 0 0 1 7.5 7Z"/><path d="M7.5 10v3M6 11.5h3M15.5 11h.01M17.5 12.5h.01"/>'),
    me: svg('<circle cx="12" cy="8.5" r="3.75"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>'),
    people: svg('<circle cx="9" cy="9" r="3.25"/><path d="M3 19.5a6 6 0 0 1 12 0M15.5 6.1a3.25 3.25 0 0 1 0 5.8M17.5 14.3a6 6 0 0 1 3.5 5.2"/>'),
    faceid: svg('<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 9v1M15 9v1M12 9v4h-1M9 16a4 4 0 0 0 6 0"/>'),
};
export { avatar } from './person-avatar.js';
if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('error', (e) => {
        const img = e.target;
        if (img?.tagName === 'IMG' && img.dataset.initial && img.closest('.k-avatar'))
            img.replaceWith(document.createTextNode(img.dataset.initial));
    }, true);
}
export const fmtInt = (n) => (n == null ? '–' : Math.round(n).toLocaleString('en-US'));
export function fmtCompact(n) {
    if (n == null)
        return '–';
    if (Math.abs(n) >= 1e6)
        return `${(n / 1e6).toFixed(2)}M`;
    if (Math.abs(n) >= 1e4)
        return `${(n / 1e3).toFixed(1)}k`;
    return fmtInt(n);
}
export function fmtDuration(sec) {
    if (sec == null)
        return '–';
    const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
    return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
}
const timeFormatter = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
export const fmtTime = (iso) => { if (!iso)
    return '–'; const d = new Date(iso); return Number.isNaN(d.getTime()) ? 'Invalid Date' : timeFormatter.format(d); };
const dayFormatter = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
export function fmtDay(iso) {
    const d = new Date(iso), now = new Date();
    if (d.toDateString() === now.toDateString())
        return 'Today';
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    if (yesterday.toDateString() === d.toDateString())
        return 'Yesterday';
    return Number.isNaN(d.getTime()) ? 'Invalid Date' : dayFormatter.format(d);
}
export function fmtWhen(iso) {
    if (!iso)
        return 'never';
    const day = fmtDay(iso);
    return `${day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : day} ${fmtTime(iso)}`;
}
export function ago(iso) {
    const s = (Date.now() - new Date(iso)) / 1000;
    return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : fmtWhen(iso);
}
export function resetsIn(iso) {
    if (!iso)
        return '';
    const m = Math.max(0, Math.round((new Date(iso) - Date.now()) / 60000));
    if (m < 60)
        return `${m} min`;
    if (m < 1440)
        return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
    return `${Math.floor(m / 1440)} d${Math.floor((m % 1440) / 60) ? ` ${Math.floor((m % 1440) / 60)} h` : ''}`;
}
export function readStamp(iso, word = 'Read') {
    const t = Date.parse(iso || '');
    if (!Number.isFinite(t))
        return '';
    const s = (Date.now() - t) / 1000, days = Math.floor(s / 86400), at = new Date(t).toISOString();
    return `<time${days ? ' class="k-faint"' : ''} datetime="${esc(iso)}">${word} ${days ? `${days} day${days === 1 ? '' : 's'} ago` : ago(at)}</time>`;
}
export const LONG_TURN = 90 * 60e3;
export function worked(iso, now = globalThis.companyDemoLocation.now) {
    const s = Math.max(0, now - Date.parse(iso)) / 1000;
    return !Number.isFinite(s) ? '' : s < 60 ? `${Math.floor(s)}s` : fmtDuration(s);
}
let ticking = null, clockText = worked;
const tickWorked = () => {
    const now = globalThis.companyDemoLocation.now;
    document.querySelectorAll('[data-worked]').forEach((n) => {
        const text = ('workedClock' in n.dataset ? clockText : worked)(n.dataset.worked, now);
        if (n.textContent !== text)
            n.textContent = text;
        const long = now - Date.parse(n.dataset.worked) >= LONG_TURN;
        n.classList.toggle('long', long);
    });
};
export const startWorkedClocks = (format) => { if (format)
    clockText = format; if (!ticking && typeof document !== 'undefined')
    ticking = setInterval(tickWorked, 1000); };
export function workedTag(iso) {
    if (!Number.isFinite(Date.parse(iso)))
        return '';
    startWorkedClocks();
    const long = Date.now() - Date.parse(iso) >= LONG_TURN;
    return `<span class="k-worked${long ? ' long' : ''}" data-worked="${esc(iso)}">${worked(iso)}</span>`;
}
export function sheet(title, html, { onClose, wide = false } = {}) {
    const scrim = document.createElement('div');
    scrim.className = 'k-scrim';
    const el = document.createElement('section');
    el.className = wide ? 'k-sheet wide' : 'k-sheet';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', title);
    el.innerHTML = `<header class="k-sheet-head"><h2>${esc(title)}</h2><button class="k-icon-btn" data-close aria-label="Close">${ICONS.close}</button></header><div class="k-sheet-body">${html}</div>`;
    let closed = false;
    const close = (instant = false) => {
        if (closed)
            return;
        closed = true;
        offRoute();
        if (instant === true) {
            scrim.remove();
            el.remove();
        }
        else {
            leave(scrim);
            leave(el, matchMedia('(min-width: 700px)').matches ? { y: '8px', scale: 0.98 } : { y: '100%', fade: false });
        }
        document.removeEventListener('keydown', onKey);
        onClose?.();
    };
    const onKey = (e) => e.key === 'Escape' && close();
    const offRoute = onRoute(() => close(true));
    scrim.addEventListener('click', () => close());
    el.querySelector('[data-close]').addEventListener('click', () => close());
    document.addEventListener('keydown', onKey);
    document.body.append(scrim, el);
    return { el, body: el.querySelector('.k-sheet-body'), close: () => close() };
}
let toastTimer = null;
export const BRAIN_WHY = {
    private: 'Personal chat on this PC',
    agent: 'Handled on this PC',
    action: 'A task on your PC',
    off: 'Private mode was off',
    game: 'A game was running',
    gpu: 'The GPU was busy',
    lowpower: 'Claude was out of usage',
    chatgpt: 'ChatGPT handled this turn',
    company: 'A checked company report, no model',
    asked: 'You asked',
};
export const isOpenAI = (model) => /gpt|codex|\bsol\b/i.test(String(model || ''));
export const isGemini = (model) => /gemini|argon|antigravity/i.test(String(model || ''));
export const providerMark = (model) => (isGemini(model) ? `<span class="k-gemini-mark">${ICONS.gemini}</span>` : isOpenAI(model) ? `<span class="k-openai-mark">${ICONS.openai}</span>` : /claude|opus|sonnet|haiku|fable/i.test(String(model || '')) ? `<span class="k-claude-mark">${ICONS.claude}</span>` : '');
const BRAIN_NAME = { claude: 'Claude', codex: 'ChatGPT', antigravity: 'Gemini', local: 'Private' };
export function answerIdentity(brain, { provider, model } = {}) {
    const recorded = { claude: 'Claude', anthropic: 'Claude', codex: 'ChatGPT', openai: 'ChatGPT', chatgpt: 'ChatGPT', antigravity: 'Gemini', gemini: 'Gemini', google: 'Gemini', local: 'Private', private: 'Private' };
    return { name: provider ? recorded[provider] || 'Unknown' : BRAIN_NAME[brain] || 'Provider not recorded', model: typeof model === 'string' && model.trim() ? model : 'Model not recorded' };
}
export const replyText = (turn) => turn.error && /Traceback|NoneType|AttributeError|TypeError|object has no attribute/i.test(turn.reply || '')
    ? "Jane couldn't finish that reply. Please try again." : turn.reply;
export const answerEffort = (effort) => typeof effort === 'string' && effort.trim() ? effort : 'Effort not recorded';
export function ranWords(turn) {
    const name = turn.provider === 'local' ? 'Private' : answerIdentity(turn.brain, { provider: turn.provider || (turn.brain === 'chatgpt' ? 'chatgpt' : undefined) }).name;
    if (name === 'Private')
        return 'on this PC';
    if (!['Claude', 'ChatGPT', 'Gemini'].includes(name))
        return '';
    const why = BRAIN_WHY[turn.brain_why] || '';
    if (!why || why.startsWith(name) || ['agent', 'private', 'action', 'company'].includes(turn.brain_why))
        return name;
    return `${name}, ${/^(Claude|ChatGPT|Gemini)\b/.test(why) ? why : why.charAt(0).toLowerCase() + why.slice(1)}`;
}
export function brainIcon(brain, { provider } = {}) {
    const { name } = answerIdentity(brain, { provider });
    return name === 'Private' ? ICONS.chip : name === 'ChatGPT' ? ICONS.openai : name === 'Claude' ? ICONS.claude : '';
}
export function brainMark(brain, why, { pill = false, provider, model, effort, showModel = false, showName = false } = {}) {
    const { name, model: actualModel } = answerIdentity(brain, { provider, model });
    const actualEffort = answerEffort(effort);
    const icon = brainIcon(brain, { provider });
    if (!icon)
        return '';
    const hasModel = actualModel !== 'Model not recorded';
    const line = [name, hasModel ? `Model: ${actualModel}` : '', actualEffort !== 'Effort not recorded' ? `Effort: ${actualEffort}` : '', BRAIN_WHY[why] || ''].filter(Boolean).join(' · ');
    const label = showModel && hasModel ? `${name} · ${actualModel}` : name;
    return pill
        ? `<span role="button" tabindex="0" class="k-pill-hit" data-brain-why="${esc(line)}" aria-label="${esc(line)}"><span class="k-pill sm plain">${icon}${esc(label)}</span></span>`
        : `<button type="button" data-brain-why="${esc(line)}" aria-label="${esc(line)}">${icon}${showModel ? esc(label) : showName ? esc(name) : ''}</button>`;
}
document.addEventListener?.('click', (e) => {
    const b = e.target.closest?.('[data-brain-why]');
    if (!b)
        return;
    e.preventDefault();
    e.stopPropagation();
    b.blur?.();
    sheet('Who answered', `<p class="k-muted">${esc(b.dataset.brainWhy)}</p>`);
}, true);
const TONES = new Set(['bad', 'warn', 'work', 'ok']);
const SHEETS = '.k-sheet:not([inert]), .ph-sheet:not([inert])';
const roomRow = () => {
    for (const s of ['.ca-head', '.chat-top', '.os-header', '.app-header', '.ph-thread-top']) {
        for (const h of document.querySelectorAll(s)) {
            const r = h.getBoundingClientRect();
            if (r.width > 0 && r.height > 0 && r.bottom > 0 && !h.closest('[inert], [hidden]'))
                return r;
        }
    }
    return null;
};
export function toast(text, action) {
    let choice = action;
    const old = document.querySelector('.k-toast:not([inert])');
    if (old)
        leave(old, { y: '-8px' });
    const el = document.createElement('div');
    const bad = action?.tone === 'bad';
    el.className = `k-toast${TONES.has(action?.tone) ? ` ${action.tone}` : ''}`;
    const openSheet = [...document.querySelectorAll('.k-sheet')].pop();
    if (openSheet && openSheet.offsetTop + openSheet.offsetHeight < innerHeight - 48)
        el.classList.add('over-sheet');
    el.setAttribute('role', bad ? 'alert' : 'status');
    const message = document.createElement('span');
    message.textContent = text;
    el.append(message);
    const go = () => { if (!el.isConnected || el.hasAttribute('inert'))
        return; if (document.querySelector('.k-toast:not([inert])') === el)
        clearTimeout(toastTimer); leave(el, { y: '-8px' }); };
    if (action?.label) {
        const b = document.createElement('button');
        b.type = 'button';
        if (action.keyStyle === 'text')
            b.className = 'k-key text';
        b.dataset.toastAction = '';
        b.textContent = action.label;
        b.onclick = () => {
            go();
            choice.run();
        };
        el.append(b);
    }
    if (bad) {
        const x = document.createElement('button');
        x.type = 'button';
        x.className = 'k-toast-close';
        x.setAttribute('aria-label', 'Dismiss');
        x.innerHTML = ICONS.close || '×';
        x.onclick = go;
        el.append(x);
    }
    document.body.append(el);
    const gap = parseFloat(getComputedStyle(document.body).getPropertyValue('--k-toast-gap')) || parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--k-s2')) || 8;
    const cover = [...document.querySelectorAll(SHEETS)].pop();
    const shown = sel => [...document.querySelectorAll(sel)].map(h => !h.closest('[inert], [hidden]') && (!cover || cover.contains(h)) && h.getBoundingClientRect()).find(r => r && r.width > 0 && r.height > 0);
    const docked = el.classList.contains('over-sheet');
    let above = docked ? null : shown('[data-toast-above]'), floor = above || docked ? null : shown('[data-toast-floor]'), bar = above || floor;
    const row = bar || docked || cover ? null : roomRow();
    const lid = !bar && !docked && cover ? cover.getBoundingClientRect() : null;
    if (lid && lid.top - gap - el.offsetHeight >= gap)
        above = bar = lid;
    el.classList.toggle('k-toast-placed', !!(bar || row));
    if (bar) {
        el.style.top = `${Math.round(above ? bar.top - gap - el.offsetHeight : Math.min(bar.bottom, innerHeight) - 3 * gap - el.offsetHeight)}px`;
        el.style.left = `${Math.round(bar.left + bar.width / 2)}px`;
        el.style.setProperty('--k-enter-rise', `${gap}px`);
    }
    else if (row) {
        el.style.top = `${Math.round(row.bottom + gap)}px`;
        el.style.left = `${Math.round(row.left + row.width / 2)}px`;
    }
    if (bar || row) {
        const watch = new MutationObserver(() => {
            if (!el.isConnected || el.hasAttribute('inert'))
                return watch.disconnect();
            if (![...document.querySelectorAll(SHEETS)].some(s => s !== cover))
                return;
            watch.disconnect();
            afterPaint(() => {
                if (!el.isConnected || el.hasAttribute('inert'))
                    return;
                const place = () => { el.classList.remove('k-toast-placed'); el.style.removeProperty('top'); el.style.removeProperty('left'); el.style.removeProperty('--k-enter-rise'); };
                if (!el.animate) {
                    place();
                    return;
                }
                const css = getComputedStyle(el), reduced = reducedMotion(), enter = tokens(document.documentElement, 'enter');
                const fade = el.animate([{ opacity: css.opacity }, { opacity: 0 }], { duration: time(css.getPropertyValue(reduced ? '--k-dur-1' : '--k-dur-out'), reduced ? 120 : 160), easing: css.getPropertyValue('--k-ease-in').trim() || 'ease-in', fill: 'forwards' });
                fade.finished.then(() => {
                    if (!el.isConnected || el.hasAttribute('inert')) {
                        fade.cancel();
                        return;
                    }
                    el.getAnimations().forEach(a => { if (a.animationName === 'k-rise')
                        a.cancel(); });
                    place();
                    el.animate(reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: `translateY(${enter.rise}px)`, filter: enter.blur ? `blur(${enter.blur}px)` : 'none' }, { opacity: 1, transform: 'none', filter: 'none' }], { duration: reduced ? time(css.getPropertyValue('--k-dur-1'), 120) : enter.dur, easing: enter.ease });
                    fade.cancel();
                }, () => { });
            });
        });
        watch.observe(document.body, { childList: true });
    }
    const wait = action?.duration ?? (bad ? (action?.label ? 0 : 8000) : action?.label ? 8000 : 4000);
    const arm = (ms) => { clearTimeout(toastTimer); if (ms > 0)
        toastTimer = setTimeout(go, ms); };
    arm(wait);
    if (wait > 0) {
        const hold = () => clearTimeout(toastTimer), resume = () => { if (el.isConnected && !el.matches(':hover, :focus-within'))
            arm(2000); };
        el.addEventListener('pointerenter', hold);
        el.addEventListener('focusin', hold);
        el.addEventListener('pointerleave', resume);
        el.addEventListener('focusout', resume);
    }
    go.update = (text, next = {}) => {
        if (!el.isConnected || el.hasAttribute('inert'))
            return false;
        choice = next;
        message.textContent = text;
        el.classList.toggle('bad', next.tone === 'bad');
        el.classList.toggle('warn', next.tone === 'warn');
        el.classList.toggle('work', next.tone === 'work');
        el.classList.toggle('ok', next.tone === 'ok');
        el.setAttribute('role', next.tone === 'bad' ? 'alert' : 'status');
        let b = el.querySelector('[data-toast-action]');
        if (next.label && !b) {
            b = document.createElement('button');
            b.type = 'button';
            b.dataset.toastAction = '';
            b.onclick = () => { go(); choice.run(); };
            el.append(b);
        }
        if (b) {
            b.hidden = !next.label;
            b.textContent = next.label || '';
        }
        arm(next.duration ?? (next.tone === 'bad' ? 0 : next.label ? 8000 : 4000));
        return true;
    };
    return go;
}
export function confirmSheet(question, { detail = '', yes = 'OK', no = 'Cancel', tone = '', keyStyle = '' } = {}) {
    return new Promise((resolve) => {
        let answer = false;
        const s = sheet(question, `${detail ? `<p>${esc(detail)}</p>` : ''}<div class="k-confirm-acts"><button type="button" class="${keyStyle === 'text' ? 'k-key text quiet' : 'k-btn ghost'}" data-no>${esc(no)}</button><button type="button" class="${keyStyle === 'text' ? 'k-key text primary' : 'k-btn glass'}" data-yes>${esc(yes)}</button></div>`, { onClose: () => resolve(answer) });
        if (keyStyle === 'text' && tone === 'bad') {
            const yes = s.body.querySelector('[data-yes]');
            yes.classList.add('danger');
            yes.insertAdjacentHTML('afterbegin', ICONS.close);
        }
        s.el.classList.add('k-confirm');
        if (tone === 'bad')
            s.el.classList.add('bad');
        s.el.setAttribute('role', 'alertdialog');
        s.body.querySelector('[data-no]').addEventListener('click', () => s.close());
        s.body.querySelector('[data-yes]').addEventListener('click', () => { answer = true; s.close(); });
        if (matchMedia('(pointer: fine)').matches)
            s.body.querySelector('[data-yes]').focus();
    });
}
export async function copyText(text, done = 'Copied.') {
    try {
        await navigator.clipboard.writeText(text);
        toast(done);
    }
    catch {
        const s = sheet('Copy this', `<textarea class="k-input" rows="6" readonly>${esc(text)}</textarea>`);
        const ta = s.body.querySelector('textarea');
        ta.focus();
        ta.select();
    }
}
export function emitter() {
    const subs = {};
    return {
        on(type, fn) {
            (subs[type] ??= new Set()).add(fn);
            return () => subs[type].delete(fn);
        },
        emit(type, data) {
            for (const fn of subs[type] || [])
                fn(data);
        },
    };
}
