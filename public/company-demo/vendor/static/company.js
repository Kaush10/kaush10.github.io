import { esc, providerMark } from './ui.js';
const cap = (w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : '');
export function modelName(m) {
    const s = String(m || '');
    const c = s.match(/^(?:claude-)?(opus|sonnet|haiku|fable)(?:-(\d+)(?:-(\d)(?!\d))?)?/i);
    if (c)
        return `${cap(c[1])}${c[2] ? ` ${c[2]}${c[3] ? `.${c[3]}` : ''}` : ''}`;
    const g = s.match(/^gpt-([\d.]+)(?:-([a-z]+))?/i);
    if (g)
        return `GPT-${g[1]}${g[2] ? ` ${cap(g[2])}` : ''}`;
    const gm = s.match(/^gemini-([\d.]+)-([a-z]+?)(?:-(low|medium|high))?$/i);
    return gm ? `Gemini ${gm[1]} ${cap(gm[2])}` : s;
}
export const effortName = (e) => (e === 'xhigh' ? 'X-high' : cap(e));
export const brainShort = (b) => (b?.model ? [(b.instanceId === 'antigravity' || /^gemini-/i.test(b.model) ? 'Antigravity / ' : '') + modelName(b.model), effortName(b.effort || /-(low|medium|high)$/.exec(String(b.model).startsWith('gemini') ? b.model : '')?.[1])].filter(Boolean).join(' · ') : '');
export const brainChip = (b) => (b?.model
    ? `<span class="k-model">${providerMark(b.model)}<span>${esc((b.instanceId === 'antigravity' || /^gemini-/i.test(b.model) ? 'Antigravity / ' : '') + modelName(b.model))}</span>${b.effort ? `<span class="k-model-effort">${esc(cap(b.effort))}</span>` : ''}</span>`
    : '');
export function since(iso, now = Date.now()) {
    if (!Number.isFinite(Date.parse(iso)))
        return 'Time unavailable';
    const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
    return m < 1 ? 'just now' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
