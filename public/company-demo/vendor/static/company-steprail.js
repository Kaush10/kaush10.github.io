const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const line = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const G = {
    check: line('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
    dash: line('<path d="M7 12h10"/>'),
    x: line('<path d="M7 7l10 10M17 7 7 17"/>'),
    pause: line('<path d="M9 7v10M15 7v10"/>'),
    back: line('<path d="M9 7 4 12l5 5"/><path d="M4 12h11a5 5 0 0 1 5 5"/>'),
};
export function ringHtml({ value = null, tone = 'run', size = '', inner = '', label = '', mark = false } = {}) {
    const v = value == null ? null : Math.max(0, Math.min(1, value)), share = v == null ? 0 : v * 100;
    const known = v != null, cap = known && v > 0 && v < 1 ? 'round' : 'butt';
    return `<span class="${size === 'sm' ? 'k-ring sm' : size === 'lg' ? 'k-ring lg' : 'k-ring'}" data-tone="${tone}"${known && !mark ? ` role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(share)}"` : ''}${label ? ` aria-label="${esc(label)}"` : ''}><svg viewBox="0 0 36 36" aria-hidden="true"><circle class="k-ring-track" cx="18" cy="18" r="15.5"/>${known ? `<circle class="k-ring-fill" cx="18" cy="18" r="15.5" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${(100 - share).toFixed(2)}" stroke-linecap="${cap}"/>` : ''}</svg>${known ? '' : '<span class="k-ring-orbit" aria-hidden="true"></span>'}${inner}</span>`;
}
export const TONE_OF = { done: 'done', skip: 'idle', run: 'run', wait: 'wait', slow: 'slow', stall: 'stall', hold: 'hold', back: 'back', bad: 'stall', todo: 'idle' };
const stopRing = s => {
    const tone = TONE_OF[s.state];
    if (s.state === 'done')
        return ringHtml({ value: 1, tone, mark: true, inner: `<i>${G.check}</i>` });
    if (s.state === 'skip')
        return ringHtml({ value: 0, tone, mark: true, inner: `<i>${G.dash}</i>` });
    if (s.state === 'bad')
        return ringHtml({ value: s.value ?? 1, tone, mark: true, inner: `<i>${G.x}</i>` });
    if (s.state === 'todo')
        return ringHtml({ value: 0, tone, mark: true });
    if (s.state === 'hold')
        return ringHtml({ value: s.value ?? 0, tone, inner: `<i>${G.pause}</i>` });
    if (s.state === 'back')
        return ringHtml({ value: s.value ?? null, tone, inner: `<i>${G.back}</i>` });
    return ringHtml({ value: s.value ?? null, tone, inner: s.value == null ? '' : `<b>${Math.floor(s.value * 100)}</b>` });
};
export const railHtml = (steps, open = '') => `<ol class="k-steprail" style="--n:${steps.length}" aria-label="Release steps">${steps.map(s => `<li data-key="step-${s.id}" data-state="${s.state}" data-tone="${TONE_OF[s.state]}"${['run', 'wait', 'slow', 'stall', 'back', 'hold'].includes(s.state) ? ' aria-current="step"' : ''}><button type="button" class="k-steprail-stop" data-pop="${s.id}" aria-haspopup="dialog" aria-expanded="${open === s.id}" aria-label="${esc(s.name)}: ${esc(s.say || s.state)}">${stopRing(s)}<b>${esc(s.name)}</b><time>${esc(s.time || '')}</time></button></li>`).join('')}</ol>`;
