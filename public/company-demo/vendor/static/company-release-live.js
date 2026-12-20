import { avatar } from './ui.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const line = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const G = {
    check: line('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
    dash: line('<path d="M7 12h10"/>'),
    x: line('<path d="M7 7l10 10M17 7 7 17"/>'),
    pause: line('<path d="M9 7v10M15 7v10"/>'),
    back: line('<path d="M9 7 4 12l5 5"/><path d="M4 12h11a5 5 0 0 1 5 5"/>'),
    open: line('<path d="M8 16 16 8M9 8h7v7"/>'),
    chev: line('<path d="m6 9 6 6 6-6"/>'),
    doc: line('<path d="M7 3.5h7L19 8.5V20a.5.5 0 0 1-.5.5h-11A.5.5 0 0 1 7 20Z"/><path d="M14 3.5v5h5"/>'),
};
export const clock = ms => { const s = Math.max(0, Math.round(ms / 1000)); return s < 3600 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 3600)}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
export const span = ms => { const s = Math.round(ms / 1000); return s < 60 ? `${Math.max(1, s)}s` : s < 3600 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` : `${Math.round(s / 60)}m`; };
import { ringHtml, railHtml, TONE_OF } from './company-steprail.js';
export { ringHtml, railHtml };
export const termHtml = (m, open = '') => { const last = m.trail.length - 1; return `<section class="k-term" aria-label="What the release is on right now"><header class="k-term-head"><span>release ${esc(m.commit)}</span><button type="button" class="k-term-open" data-pop="log" aria-haspopup="dialog" aria-expanded="${open === 'log'}">Full log${G.open}</button></header><ol class="k-term-lines" aria-live="polite">${m.trail.slice(-3).map((l, i, shown) => `<li data-key="log-${esc(l.at)}-${esc(l.text.slice(0, 18))}"${l.tone ? ` data-tone="${l.tone}"` : ''}><time>${esc(l.at)}</time><span>${l.html || esc(l.text)}${i === shown.length - 1 && m.tone !== 'done' && m.tone !== 'idle' ? `<i class="k-term-caret" data-tone="${m.tone}" aria-hidden="true"></i>` : ''}</span></li>`).join('')}</ol></section>`; };
const meterTone = v => (v >= 90 ? 'stall' : v >= 75 ? 'slow' : 'idle');
const read = (label, v) => `<span class="rl-pc-read"><span>${label}</span><span class="k-gauge" data-tone="${meterTone(v ?? 0)}" style="--v:${v ?? 0}"><i></i></span><b>${v == null ? '–' : `${v}%`}</b></span>`;
export const pcHtml = (pc, open = '') => {
    const readings = `${read('CPU', pc?.cpu)}${read('Memory', pc?.mem)}${read('Disk', pc?.disk)}`;
    if (!pc)
        return `<div class="rl-pc" aria-hidden="true">${readings}<span class="rl-pc-top"></span></div>`;
    return `<button type="button" class="rl-pc" data-pop="pc" aria-haspopup="dialog" aria-expanded="${open === 'pc'}" aria-label="This PC${pc.stale ? ', not connected, last reading' : ''}: CPU ${pc.cpu}%, memory ${pc.mem}%, disk ${pc.disk}%. Open">${readings}<span class="rl-pc-top">${pc.stale ? '<span class="rl-pc-off"><i aria-hidden="true"></i>Not connected</span>' : pc.top?.[0] ? `<b>${esc(pc.top[0].name)}</b> ${pc.top[0].cpu}%${pc.top[0].why ? ` · ${esc(pc.top[0].why)}` : ''}` : ''}</span></button>`;
};
const faces = (list, size = 'sm') => `<span class="rl-faces">${list.slice(0, 3).map(p => avatar(p, { size })).join('')}</span>`;
export function liveCardHtml(m, open = '') {
    return `<section class="${m.tone === 'idle' ? 'rl-now k-card k-glass-clear' : 'rl-now k-card k-lit-glass'}" data-state="${m.tone === 'idle' ? 'idle' : 'run'}" data-tone="${m.tone}"${m.tone === 'idle' ? ' data-rest' : ''} aria-label="Live release"><header class="rl-now-head">${faces(m.faces)}<div class="rl-now-who"><b>${esc(m.head)}</b><small>${m.model ? `<span>${esc(m.model)}</span><span>·</span>` : ''}${m.sub ? `<span>${esc(m.sub)}</span><span>·</span>` : ''}<code>${esc(m.commit)}</code></small></div><div class="rl-now-right"><span class="k-state-tag" data-tone="${m.tone}"><i aria-hidden="true"></i><span>${esc(m.state)}</span></span><button type="button" class="rl-time"${m.since ? ` data-ships-since="${m.since}"` : ''} data-pop="time" aria-haspopup="dialog" aria-expanded="${open === 'time'}" aria-label="${esc(m.clockSays || 'Release elapsed')}. Where the time went">${esc(m.clock)}</button></div></header><h3 class="rl-now-title"><a href="${esc(m.href || '#')}" data-link>${esc(m.title)}</a><button type="button" class="rl-key" data-pop="changes" aria-haspopup="dialog" aria-expanded="${open === 'changes'}">${m.count ?? m.changes.length} ${(m.count ?? m.changes.length) === 1 ? 'change' : 'changes'}${G.chev}</button></h3>${railHtml(m.steps, open)}<div class="rl-now-window">${termHtml(m, open)}${pcHtml(m.pc, open)}</div></section>`;
}
const row = (mark, tone, text, right = '', current = false) => `<li${current ? ' aria-current="step"' : ''}><i class="rl-pop-mark" data-tone="${tone}">${mark}</i><span>${esc(text)}</span>${right ? `<time>${esc(right)}</time>` : ''}</li>`;
const stageRow = s => row(s.state === 'done' ? G.check : s.state === 'bad' ? G.x : s.state === 'todo' ? '' : ringHtml({ value: s.value ?? null, tone: s.tone || 'run', size: 'sm' }), s.state === 'done' ? 'done' : s.state === 'bad' ? 'stall' : s.tone || 'idle', s.name, s.time || '', s.state === 'run');
const stepOf = (m, id) => m.steps.find(s => s.id === id) || { stages: [], rows: [], time: '', say: '', name: '' };
const POPS = {
    changes: m => ({ title: `${m.count ?? m.changes.length} changes`, right: m.commits ? `${m.commits} commits` : '', body: `<ul class="k-popout-rows">${m.changes.map(c => `<li>${c.owner ? faces([c.owner], 'xs') : ''}<span>${esc(c.title)}</span><small>${esc(c.owner?.name || '')}</small></li>`).join('')}</ul>` }),
    line: m => { const s = m.steps[0]; return { title: 'In line', right: s.time, body: `<p class="k-popout-say">${esc(s.say)}</p><ul class="k-popout-rows">${(s.rows || []).map(r => `<li><span>${esc(r[0])}</span><small>${esc(r[1])}</small></li>`).join('')}</ul>` }; },
    merge: m => { const s = stepOf(m, 'merge'); return { title: 'Merge', right: s.time, body: `<p class="k-popout-say">${esc(s.say)}</p><ul class="k-popout-rows">${(s.rows || []).map(r => `<li><span>${esc(r[0])}</span><small>${esc(r[1])}</small></li>`).join('')}</ul>` }; },
    build: m => { const s = stepOf(m, 'build'); return { title: 'Build', right: s.time, body: `<p class="k-popout-say">Copies the commit into its own folder, so what's tested is exactly what goes live.</p><ul class="k-popout-rows">${s.stages.map(stageRow).join('')}</ul>` }; },
    tests: m => { const s = m.steps[2]; return { title: 'Tests', right: s.time, body: `<p class="k-popout-say">${esc(s.say)}</p><ul class="k-popout-rows">${(s.rows || []).map(r => `<li><span>${esc(r[0])}</span><small>${esc(r[1])}</small></li>`).join('')}</ul>${s.failures?.length ? `<p class="rl-pop-section">Failing</p><ul class="k-popout-rows">${s.failures.map(f => row(G.x, 'stall', f)).join('')}</ul>` : ''}${s.more || ''}` }; },
    verify: m => { const s = stepOf(m, 'verify'); return { title: s.name, right: s.usual ? `${s.time} · usually ${s.usual}` : s.time, body: `<p class="k-popout-say">Reads every file in the release and proves it hasn't changed since it was built.</p><ul class="k-popout-rows">${s.stages.map(stageRow).join('')}</ul>` }; },
    restart: m => { const s = m.steps[4]; return { title: 'Restart', right: s.time, body: `<p class="k-popout-say">Swaps the running server for the new one. KaushOS may blink for a moment.</p><ul class="k-popout-rows">${s.stages.map(stageRow).join('')}</ul>` }; },
    health: m => { const s = m.steps[5]; return { title: 'Health', right: s.time, body: `<p class="k-popout-say">Asks the new server who it is and whether it's well. If it isn't, the previous release comes straight back.</p><ul class="k-popout-rows">${s.stages.map(stageRow).join('')}</ul>` }; },
    golive: m => { const s = stepOf(m, 'golive'); return { title: 'Going live', right: s.time, body: `<p class="k-popout-say">Starts the new server beside the running one, then asks if it's well. If it isn't, the previous release comes straight back.</p><ul class="k-popout-rows">${s.stages.map(stageRow).join('')}</ul>` }; },
    live: m => { const s = stepOf(m, 'live'); return { title: 'Live', right: s.time, body: `<p class="k-popout-say">${esc(s.say)}</p><ul class="k-popout-rows">${(s.rows || []).map(r => `<li><span>${esc(r[0])}</span><small>${esc(r[1])}</small></li>`).join('')}</ul>` }; },
    'live-changes': m => ({ title: 'What went live', right: `${m.liveTickets.length} changes`, body: `<ul class="k-popout-rows">${m.liveTickets.map(t => `<li>${t.owner ? faces([t.owner], 'xs') : ''}<span>${esc(t.title)}</span><small>${esc(t.owner?.name || '')}</small></li>`).join('')}</ul>` }),
    log: m => ({ title: 'Everything so far', right: `release ${m.commit}`, wide: true, body: `<ol class="rl-pop-log">${m.trail.map(l => `<li${l.tone ? ` data-tone="${l.tone}"` : ''}><time>${esc(l.at)}</time><span>${l.html || esc(l.text)}</span></li>`).join('')}</ol>` }),
    pc: m => { const p = m.pc; if (!p)
        return { title: 'This PC', body: '<p class="k-popout-say">No reading right now.</p>' }; const n = Math.max(1, p.spark.length - 1), hi = 100, d = p.spark.map((v, i) => `${i ? 'L' : 'M'}${(i / n * 100).toFixed(1)} ${(40 - v / hi * 38).toFixed(1)}`).join(' '); return { title: 'This PC', right: p.stale ? 'Not connected' : 'last 2 min', wide: true, body: `<svg class="rl-pop-spark" viewBox="0 0 100 40" preserveAspectRatio="none" data-tone="${meterTone(p.cpu ?? 0) === 'idle' ? 'run' : meterTone(p.cpu ?? 0)}" aria-label="CPU over the last two minutes"><path d="${d}"/></svg><p class="rl-pop-section">Using the most</p><ul class="k-popout-rows">${p.top.map(t => `<li><span>${esc(t.name)}${t.why ? ` · ${esc(t.why)}` : ''}</span><small>${t.cpu}%</small></li>`).join('')}</ul><p class="rl-pop-section">Work slots</p><ul class="k-popout-rows">${p.lanes.map(l => `<li><i class="rl-pop-mark" data-tone="${l.tone}">${l.tone === 'idle' ? G.dash : ringHtml({ value: null, tone: l.tone, size: 'sm' })}</i><span>${esc(l.label)}</span><small>${esc(l.who)}</small></li>`).join('')}</ul>` }; },
    time: m => { const timed = m.steps.filter(s => s.ms != null), hi = Math.max(...timed.flatMap(s => [s.ms, s.usualMs || 0])) || 1; return { title: 'Where the time went', right: 'line marks usual', wide: true, body: `<ul class="rl-pop-bars">${timed.map(s => `<li><span>${esc(s.name)}</span><span class="rl-span" data-tone="${TONE_OF[s.state]}"><i style="--v:${(s.ms / hi * 100).toFixed(1)}"></i>${s.usualMs ? `<u style="--u:${(s.usualMs / hi * 100).toFixed(1)}"></u>` : ''}</span><small>${esc(span(s.ms))}${s.usualMs ? ` / ${esc(span(s.usualMs))}` : ''}</small></li>`).join('')}</ul>` }; },
};
export const popHtml = (kind, m) => { const p = POPS[kind]?.(m); return p ? `<div class="k-popout${p.wide ? ' wide' : ''}" role="dialog" aria-label="${esc(p.title)}" data-pop-panel="${kind}" tabindex="-1"><header class="k-popout-head"><b>${esc(p.title)}</b><small>${esc(p.right || '')}</small></header>${p.body}</div>` : ''; };
export function mountPops(room, getModel, redraw) {
    let open = '', from = null;
    const close = () => { room.querySelector('[data-pop-panel]')?.remove(); const was = from; open = ''; from = null; room.querySelectorAll('[data-pop][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false')); was?.focus?.({ preventScroll: true }); };
    const show = (kind, key) => {
        room.querySelector('[data-pop-panel]')?.remove();
        room.insertAdjacentHTML('beforeend', popHtml(kind, getModel()));
        const panel = room.querySelector('[data-pop-panel]');
        if (!panel)
            return;
        open = kind;
        from = key;
        room.querySelectorAll('[data-pop]').forEach(b => b.setAttribute('aria-expanded', String(b === key)));
        const box = room.getBoundingClientRect(), k = key.getBoundingClientRect(), w = panel.offsetWidth;
        const left = Math.max(8, Math.min(k.left - box.left + k.width / 2 - w / 2, box.width - w - 8));
        panel.style.setProperty('--pop-x', `${left}px`);
        panel.style.setProperty('--pop-y', `${k.bottom - box.top + 6}px`);
        panel.style.setProperty('--from', `${k.left - box.left + k.width / 2 - left}px`);
        panel.focus({ preventScroll: true });
    };
    room.addEventListener('click', e => { const key = e.target.closest('[data-pop]'); if (key) {
        e.preventDefault();
        if (open === key.dataset.pop)
            close();
        else
            show(key.dataset.pop, key);
        return;
    } if (open && !e.target.closest('[data-pop-panel]'))
        close(); });
    room.addEventListener('keydown', e => { if (e.key === 'Escape' && open) {
        e.preventDefault();
        close();
    } });
    const update = paint => {
        if (!open)
            return;
        if (!from?.isConnected)
            from = room.querySelector(`[data-pop="${open}"]`);
        const panel = room.querySelector('[data-pop-panel]'), html = from && popHtml(open, getModel());
        if (!panel || !html)
            return close();
        const next = document.createElement('div');
        next.innerHTML = html;
        paint(panel, next.firstElementChild.innerHTML);
    };
    return { update, open: kind => { const key = room.querySelector(`[data-pop="${kind}"]`); if (key)
            show(kind, key); }, close, get kind() { return open; }, refresh() { if (open && from?.isConnected)
            show(open, from);
        else if (open)
            close(); redraw?.(); } };
}
