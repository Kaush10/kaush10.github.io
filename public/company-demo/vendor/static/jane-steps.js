const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const STEP_GLYPH = {
    think: svg('<path d="M12 4l1.6 4.6L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.4z"/><path d="M18 15.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z"/>'),
    search: svg('<circle cx="10.5" cy="10.5" r="5.5"/><path d="M15 15l4.5 4.5"/>'),
    web: svg('<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.5 2.6 2.5 13.4 0 16M12 4c-2.5 2.6-2.5 13.4 0 16"/>'),
    look: svg('<path d="M3 12s3.3-6 9-6 9 6 9 6-3.3 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.6"/>'),
    read: svg('<path d="M7 3.5h7l4 4V20.5H7z"/><path d="M10 11h5M10 14.5h5M10 18h3"/>'),
    run: svg('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M7.5 10l2.5 2-2.5 2M12.5 14.5h4"/>'),
    music: svg('<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/>'),
    game: svg('<path d="M7 8h10a4 4 0 0 1 4 4.5l-.6 3.3a2 2 0 0 1-3.5.9L15 14H9l-1.9 2.7a2 2 0 0 1-3.5-.9L3 12.5A4 4 0 0 1 7 8z"/><path d="M8 10.5v3M6.5 12h3M15.5 11.2h.01M17 12.8h.01"/>'),
    company: svg('<path d="M4.5 20.5V6.5l7-3v17M11.5 9.5h8v11"/><path d="M7.5 9h1M7.5 12.5h1M7.5 16h1M14.5 13h2M14.5 16.5h2M3 20.5h18"/>'),
    settings: svg('<path d="M5 7h9M18 7h1M5 17h3M12 17h7"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'),
    check: svg('<path d="M3.5 12h4l2-5 4 10 2-5h5"/>'),
    edit: svg('<path d="M5 19l1-4.2L15.6 5.2a1.9 1.9 0 0 1 2.7 0l.5.5a1.9 1.9 0 0 1 0 2.7L9.2 18 5 19z"/><path d="M13.5 7.3l3.2 3.2"/>'),
    agent: svg('<circle cx="9" cy="9" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="10.5" r="2.2"/><path d="M15.8 15.2a4.4 4.4 0 0 1 4.7 3.8"/>'),
    step: svg('<path d="M8 6h12M8 12h9M8 18h6M4 6h.01M4 12h.01M4 18h.01"/>'),
};
const KINDS = [
    ['think', /^reporting|putting it in words/i],
    ['music', /spotify|song|music|playlist|volume|audio output|skipping|pausing/i],
    ['web', /\bweb\b|online|weather|news|internet|a page on/i],
    ['game', /\bgames?\b|zzz|zenless|steam|epic|hoyo|\bmods?\b|launching your/i],
    ['company', /company|request|ticket|filing/i],
    ['look', /look(?:ing|ed)?\b|screen|what's open|what’s open|eyes/i],
    ['search', /search|finding|\bfind\b/i],
    ['read', /read|note|mail|\bfiles?\b|pdf|guide|memory/i],
    ['settings', /setting|changing my/i],
    ['run', /command|running|launch|opening|\bopen\b|start|working on your pc|pc skills|clicked|typing|switching|clos(?:e|ing)/i],
    ['check', /check|health|drive|clock|what i can do|what's new|what’s new/i],
    ['think', /think|thought|answer|in words|privately|chatgpt|claude|optimizer/i],
];
export const stepKind = (text) => {
    const plain = String(text || '').replace(/[“"][^”"]*[”"]?/g, '');
    return KINDS.find(([, re]) => re.test(plain))?.[0] || 'step';
};
const glyph = (text, cls = '') => `<span class="k-step-g${cls ? ` ${cls}` : ''}" data-kind="${stepKind(text)}">${STEP_GLYPH[stepKind(text)]}</span>`;
const shotOk = (s) => /^[\w.-]+\.jpg$/.test(s || '');
export const stepShot = (entry) => shotOk(entry?.shot) ? `<a class="k-step-shot" href="/api/jane/screens/${entry.shot}" target="_blank" rel="noopener" aria-label="What Jane saw: ${esc(entry.text || 'Screen')}"><img src="/api/jane/screens/${entry.shot}" alt="" loading="lazy"></a>` : '';
export function stepBody(text, entry) {
    const e = entry && entry.text === text ? entry : {};
    const detail = e.detail ? `<span class="k-step-detail">${esc(e.detail)}</span>` : '';
    const shot = stepShot(e);
    const thought = e.thought ? `<details class="k-step-thought"><summary>Her thinking</summary><p>${esc(e.thought)}</p></details>` : '';
    return `<span class="k-step"><span>${esc(text)}</span>${detail}${shot}${thought}</span>`;
}
export function workHtml(t, open) {
    const steps = Array.isArray(t.steps) ? t.steps : [];
    if (!steps.length)
        return '';
    const trace = Array.isArray(t.trace) ? t.trace : [];
    const stopped = (i) => t.error && i === steps.length - 1;
    const kinds = [];
    for (const s of steps) {
        const k = stepKind(s);
        if (!kinds.includes(k))
            kinds.push(k);
    }
    const strip = `${kinds.slice(0, 4).map((k) => `<span class="k-step-g" data-kind="${k}">${STEP_GLYPH[k]}</span>`).join('')}${kinds.length > 4 ? `<span class="k-step-g more">+${kinds.length - 4}</span>` : ''}`;
    const peek = trace.find((e) => shotOk(e?.shot))?.shot;
    const id = esc(t.id);
    return `<div class="k-work${open ? ' open' : ''}">
    <button type="button" class="k-work-toggle" data-steps="${id}" aria-expanded="${open}" aria-controls="steps-${id}">
      <span class="k-work-glyphs" aria-hidden="true">${strip}</span><span class="k-work-label">${t.error ? 'Worked for' : 'Worked'} ${Number(t.seconds) || 0} s · ${steps.length} ${steps.length === 1 ? 'step' : 'steps'}</span>${peek ? `<img class="k-work-peek" src="/api/jane/screens/${peek}" alt="" loading="lazy">` : ''}<span class="k-work-chev" aria-hidden="true"></span></button>
    <div class="k-work-body" id="steps-${id}"${open ? '' : ' inert'}><ol>${steps.map((s, i) => `<li style="--i:${i}"${stopped(i) ? ' class="stopped"' : ''}>${glyph(s)}<span class="k-step-state" aria-label="${stopped(i) ? 'Stopped' : 'Finished'}"></span>${stepBody(s, trace[i])}</li>`).join('')}</ol></div></div>`;
}
export function trailHtml(steps) {
    const done = steps.slice(0, -1).slice(-3).reverse();
    return done.map((s, i) => `<li${i === 0 ? ' class="fresh"' : ''}>${glyph(s)}<span>${esc(s)}</span></li>`).join('');
}
export const nowGlyph = (text) => STEP_GLYPH[stepKind(text)];
