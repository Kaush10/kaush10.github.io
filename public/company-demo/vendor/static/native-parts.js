const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function placePill(pill, row) {
    if (!pill)
        return;
    if (!row) {
        pill.style.opacity = '0';
        return;
    }
    const y = `translateY(${row.offsetTop}px)`, h = `${row.offsetHeight}px`, first = pill.style.opacity !== '1';
    if (!first && pill.style.transform === y && pill.style.height === h)
        return;
    if (first)
        pill.style.transition = 'opacity var(--k-fast)';
    Object.assign(pill.style, { transform: y, height: h, opacity: '1' });
    if (first)
        requestAnimationFrame(() => { pill.style.transition = ''; });
}
export function statusLine(box, text, { shimmer = true } = {}) {
    if (!box)
        return;
    const now = box.querySelector(':scope > span:not(.out)');
    if (now && now.textContent === text) {
        now.classList.toggle('now', shimmer);
        return;
    }
    if (now) {
        now.classList.remove('in');
        now.classList.add('out');
        setTimeout(() => now.remove(), 200);
    }
    for (const gone of box.querySelectorAll(':scope > span.out'))
        if (gone !== now)
            gone.remove();
    if (!text)
        return;
    const span = document.createElement('span');
    span.className = `${now ? 'in' : ''}${shimmer ? ' now' : ''}`.trim();
    span.textContent = text;
    box.append(span);
}
const BARS = { low: 1, fast: 1, medium: 2, balanced: 2, high: 3, deep: 3, xhigh: 4, max: 4, ultrathink: 4 };
export function modelLine(brain, { cls = '' } = {}) {
    const name = brain?.label || brain?.model;
    if (!name)
        return '';
    const n = typeof brain.bars === 'number' ? brain.bars : BARS[String(brain.effort || '').toLowerCase()] || 0;
    const said = [name, brain.effortLabel || brain.effort].filter(Boolean).join(', ');
    return `<span class="k-model-line${cls ? ` ${cls}` : ''}" aria-label="${escHtml(said)}"><span>${escHtml(name)}</span>${n ? `<i aria-hidden="true">${[1, 2, 3, 4].map((i) => `<span${i <= n ? ' class="on"' : ''}></span>`).join('')}</i>` : ''}</span>`;
}
