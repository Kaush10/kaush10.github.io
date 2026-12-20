import { reducedMotion } from './motion.js';
const SWEEP = { pull: 260, stagger: 30, blue: 420, fan: 220, grow: 120, growFor: 520, words: 240, word: 300, wordStep: 34, fanStep: 38, fanFor: 360 };
const THROW = 'cubic-bezier(.2,.8,.2,1)', PULL = 'cubic-bezier(.5,0,.2,1)';
const centre = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
export function settleFrom(log) {
    const slot = log.querySelector(':scope > [data-id="work:live"]'), pill = slot?.querySelector('.k-turn-live > .k-agent-now');
    if (!pill)
        return null;
    const lead = pill.querySelector('.k-step-g,.k-orb');
    return { pill, rect: pill.getBoundingClientRect(), lead: lead?.getBoundingClientRect() || null,
        trail: [...slot.querySelectorAll('.k-agent-trail > li')].map((li) => ({ li, rect: li.getBoundingClientRect(), circle: li.querySelector('.k-step-g')?.getBoundingClientRect() || null })) };
}
export function settleRow(was, fresh, box) {
    if (!was || reducedMotion() || was.rect.bottom < box.top || was.rect.top > box.bottom)
        return null;
    const row = fresh.filter((n) => n.matches?.('.ca-workline') && n.querySelector('summary.k-work-toggle')).at(-1);
    if (!row)
        return null;
    for (const a of row.querySelector('details')?.getAnimations() || [])
        a.finish();
    return row;
}
export const settleBy = (row, was) => centre(was.rect).y - centre(row.querySelector('summary').getBoundingClientRect()).y;
const cleanClone = (node) => { const c = node.cloneNode(true); for (const n of [c, ...c.querySelectorAll('*')]) {
    n.removeAttribute('data-worked-clock');
    n.removeAttribute('data-worked');
} return c; };
const eachWord = (node) => {
    for (const t of [...node.childNodes]) {
        if (t.nodeType !== 3) {
            eachWord(t);
            continue;
        }
        const f = document.createDocumentFragment();
        for (const part of t.textContent.split(/(\s+)/)) {
            if (!part.trim()) {
                f.append(part);
                continue;
            }
            const s = document.createElement('span');
            s.dataset.w = '';
            s.textContent = part;
            f.append(s);
        }
        t.replaceWith(f);
    }
};
export function chatSettle(row, was) {
    const sum = row.querySelector('summary'), label = sum.querySelector('.k-work-label'), chev = sum.querySelector('.k-work-chev'), glyphs = [...sum.querySelectorAll('.k-work-glyphs .k-step-g')];
    const v = SWEEP, total = v.grow + v.growFor, finalW = sum.offsetWidth, labelW = label?.offsetWidth || 0, sumR = sum.getBoundingClientRect(), rowR = row.getBoundingClientRect(), words = label?.innerHTML;
    const parts = [], go = (n, k, o) => { const a = n.animate(k, o); parts.push(a); return a; };
    row.setAttribute('data-settling', '');
    const lit = document.createElement('span');
    lit.className = 'ca-settle-lit';
    lit.setAttribute('aria-hidden', 'true');
    lit.setAttribute('data-k-keep', '');
    const old = [...was.pill.children].map(cleanClone);
    lit.append(...old);
    sum.prepend(lit);
    label?.style.setProperty('--k-settle-label', `${labelW}px`);
    go(sum, [{ width: `${was.rect.width}px` }, { width: `${was.rect.width}px`, offset: v.grow / total, easing: THROW }, { width: `${finalW}px` }], { duration: total, fill: 'both' });
    go(lit, [{ opacity: 1 }, { opacity: 0 }], { duration: v.blue, easing: 'ease-in-out', fill: 'forwards' });
    for (const n of old.filter((x) => !x.matches('.k-step-g,.k-orb')))
        go(n, [{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: 'forwards' });
    let trail = null;
    if (was.trail.length && was.lead) {
        trail = document.createElement('ol');
        trail.className = 'k-agent-trail ca-settle-trail';
        trail.setAttribute('aria-hidden', 'true');
        trail.setAttribute('data-k-keep', '');
        trail.append(...was.trail.map((t) => cleanClone(t.li)));
        const first = was.trail[0].rect;
        for (const [name, px] of [['x', sumR.left - rowR.left + first.left - was.rect.left], ['y', sumR.top - rowR.top + first.top - was.rect.top], ['w', first.width]])
            trail.style.setProperty(`--k-settle-${name}`, `${px}px`);
        row.append(trail);
        const to = centre(was.lead);
        [...trail.children].reverse().forEach((li, i) => {
            const from = was.trail[was.trail.length - 1 - i], at = i * v.stagger, circle = li.querySelector('.k-step-g'), words = li.lastElementChild;
            if (words && words !== circle)
                go(words, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(calc(var(--k-s2) * -1))' }], { duration: 130, delay: at, easing: 'ease-in', fill: 'both' });
            go(li, [{ opacity: getComputedStyle(li).opacity }, { opacity: 1 }], { duration: 120, delay: at, fill: 'both' });
            if (circle && from.circle) {
                const c = centre(from.circle), scale = was.lead.width / (from.circle.width || 1);
                go(circle, [{ transform: 'none' }, { transform: `translate(${to.x - c.x}px,${to.y - c.y}px) scale(${scale})` }], { duration: v.pull, delay: at, easing: PULL, fill: 'both' });
            }
        });
        go(trail, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, delay: v.fan + (was.trail.length - 1) * v.stagger, fill: 'forwards' });
    }
    glyphs.forEach((g, i) => {
        const dx = (was.lead || was.rect).left - g.getBoundingClientRect().left;
        go(g, [{ transform: `translateX(${dx}px)`, opacity: 0 }, { opacity: 1, offset: .22 }, { transform: 'none', opacity: 1 }], { duration: v.fanFor, delay: v.fan + i * v.fanStep, easing: THROW, fill: 'backwards' });
    });
    if (label) {
        eachWord(label);
        const list = [...label.querySelectorAll('[data-w]')], step = Math.min(v.wordStep, v.word / Math.max(1, list.length));
        list.forEach((w, i) => go(w, [{ opacity: 0 }, { opacity: 1 }], { duration: v.word, delay: v.words + i * step, easing: 'ease-out', fill: 'backwards' }));
    }
    if (chev)
        go(chev, [{ opacity: 0 }, { opacity: 1 }], { duration: 180, delay: total - 180, fill: 'backwards' });
    Promise.allSettled(parts.map((a) => a.finished)).then(() => {
        if (label?.querySelector('[data-w]'))
            label.innerHTML = words;
        lit.remove();
        trail?.remove();
        label?.style.removeProperty('--k-settle-label');
        row.removeAttribute('data-settling');
        for (const a of parts)
            a.cancel();
    });
    return parts;
}
