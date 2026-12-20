import { reducedMotion } from './motion.js';
export const STRENGTH = { mine: 100, final: 60, card: 60, say: 35, queued: 35, answer: 35, quiet: 15 };
const QUIET = STRENGTH.quiet;
const PUSH = { dur: 300, more: 220, stagger: 45, squash: .06, ease: 'cubic-bezier(.2,.8,.2,1)' };
const moved = (rows) => rows.map((r) => ({ ...r, dy: r.dy ?? r.top - (r.node.isConnected ? r.node.getBoundingClientRect().top : r.top) })).filter((r) => r.node.animate && Math.abs(r.dy) > 1);
const farthest = (moves) => moves.reduce((most, m) => Math.abs(m.dy) > Math.abs(most) ? m.dy : most, 0);
const below = (moves, fresh) => {
    const last = moves.reduce((end, m) => !end || end.compareDocumentPosition?.(m.node) & 4 ? m.node : end, null);
    return last ? fresh.filter((node) => last.compareDocumentPosition?.(node) & 4) : fresh;
};
export function chatPush(rows, fresh = [], strength = 100) {
    if (reducedMotion())
        return [];
    const moves = moved(rows), far = farthest(moves), k = strength / 100;
    if (strength <= QUIET)
        return chatRide(moves, fresh);
    if (Math.abs(far) > RELEASE_PX)
        return strength >= STRENGTH.mine ? chatThrow(moves, fresh, far) : chatRide(moves, fresh);
    return moves.reverse().map(({ node, dy }, i) => {
        const squash = Math.min(PUSH.squash * k, 12 * k / (node.offsetHeight || 1));
        return node.animate([{ transform: `translateY(${dy}px) scale(${1 + squash / 2},${1 - squash})` }, { transform: 'translateY(0) scale(1,1)' }], { id: 'k-push', duration: PUSH.dur + PUSH.more * k, delay: i * PUSH.stagger * k, easing: PUSH.ease, fill: 'backwards', composite: 'add' });
    });
}
const RIDE = { duration: 310, easing: 'cubic-bezier(.3,.7,.2,1)' };
export function chatRide(rows, fresh = []) {
    if (reducedMotion())
        return [];
    const moves = moved(rows), far = farthest(moves), long = Math.abs(far) > RELEASE_PX;
    const timing = { id: 'k-ride', ...(long ? { duration: Math.min(RELEASE.max, Math.max(RELEASE.min, Math.abs(far) * RELEASE.perPx)), easing: RELEASE.ease } : RIDE), composite: 'add' };
    return [...moves, ...(long ? below(moves, fresh).map((node) => ({ node, dy: far })) : [])].flatMap(({ node, dy, over }) => {
        if (!node.animate)
            return [];
        if (over)
            node.animate([{ zIndex: 2 }, { zIndex: 2 }], { duration: timing.duration });
        return [node.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], timing)];
    });
}
const THROW = { min: 520, max: 900, perPx: 1.1, over: .05, overMax: 14, ease: 'cubic-bezier(.2,.75,.25,1)', settle: 'cubic-bezier(.4,0,.3,1)', at: .7 };
function chatThrow(moves, fresh, far) {
    const duration = Math.min(THROW.max, Math.max(THROW.min, Math.abs(far) * THROW.perPx)), past = -Math.sign(far) * Math.min(THROW.overMax, Math.abs(far) * THROW.over);
    const timing = { id: 'k-push', duration, composite: 'add', fill: 'backwards' };
    return [...moves, ...below(moves, fresh).map((node) => ({ node, dy: far, mine: true }))].flatMap(({ node, dy, over, mine }) => {
        if (!node.animate)
            return [];
        if (over)
            node.animate([{ zIndex: 2 }, { zIndex: 2 }], { duration });
        const give = mine ? Math.min(PUSH.squash, 12 / (node.offsetHeight || 1)) : 0;
        return [node.animate([{ transform: `translateY(${dy}px)`, easing: THROW.ease }, { transform: `translateY(${past}px) scale(${1 + give / 2},${1 - give})`, offset: THROW.at, easing: THROW.settle }, { transform: 'translateY(0) scale(1,1)' }], timing)];
    });
}
export function chatMoment(fresh, { live = false, answered = false } = {}) {
    if (answered)
        return STRENGTH.answer;
    const has = (prefix) => fresh.some((n) => n.dataset.id?.startsWith(prefix));
    if (has('me:'))
        return fresh.some((n) => n.querySelector?.('.k-send-in')) ? STRENGTH.mine : STRENGTH.queued;
    if (fresh.some((n) => n.querySelector?.('.k-ask')))
        return STRENGTH.card;
    if (has('them:'))
        return live ? STRENGTH.say : STRENGTH.final;
    return fresh.every((n) => /^(worked|foot|fin|turn-live)/.test(n.dataset.id || '')) ? STRENGTH.quiet : STRENGTH.say;
}
export function chatOpen(thought, taller) {
    if (reducedMotion() || !thought?.animate || !(taller > 1))
        return;
    thought.animate([{ clipPath: `inset(${taller}px -8px -8px -8px)` }, { clipPath: 'inset(0 -8px -8px -8px)' }], { id: 'k-ride-open', duration: 360, easing: RIDE.easing });
}
export function chatEject(step) {
    if (!step?.animate || reducedMotion())
        return;
    step.animate([{ opacity: 0, transform: 'translateY(-100%)' }, { opacity: 1, transform: 'translateY(0)' }], { id: 'k-eject', ...RIDE });
}
export function chatHold(rows) {
    if (reducedMotion())
        return;
    for (const node of rows)
        node.animate?.([{ opacity: 0 }, { opacity: 0, offset: .55 }, { opacity: 1 }], { id: 'k-hold', duration: 560, easing: 'ease-out' });
}
export const RELEASE_PX = 120;
const RELEASE = { ease: 'cubic-bezier(.25,.5,.25,1)', min: 360, max: 900, perPx: .9 };
export function foldRow(row) {
    if (!row?.animate || reducedMotion())
        return Promise.resolve();
    const h = row.offsetHeight;
    return row.animate([{ height: `${h}px`, opacity: 1, overflow: 'clip' }, { height: '0px', opacity: 0, paddingBlock: 0, marginBlock: 0, overflow: 'clip' }], { id: 'k-fold-row', duration: 220, easing: PUSH.ease, fill: 'forwards' }).finished.catch(() => { });
}
