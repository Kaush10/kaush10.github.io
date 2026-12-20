import { haptic } from './haptic.js';
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export function dragSort(event, item, { list, items, key, scroller = null, axis = 'grid', onDrop = () => { }, onCancel = () => { } }) {
    let picked = haptic.effect('reorder-pickup', event);
    const start = item.getBoundingClientRect();
    const ghost = item.cloneNode(true);
    ghost.classList.add('k-drag-ghost');
    ghost.removeAttribute('id');
    ghost.setAttribute('aria-hidden', 'true');
    Object.assign(ghost.style, { position: 'fixed', left: `${start.left}px`, top: `${start.top}px`, width: `${start.width}px`, height: `${start.height}px`, margin: '0', zIndex: '1000', pointerEvents: 'none' });
    let host = document.body;
    try {
        host = item.closest('dialog:modal') || document.body;
    }
    catch { }
    host.append(ghost);
    item.classList.add('k-drag-hole');
    const before = items().map(key).join();
    const offset = { x: event.clientX - start.left, y: event.clientY - start.top };
    let x = event.clientX, y = event.clientY, frame = 0, scrollFrame = 0, done = false;
    const place = () => {
        frame = 0;
        ghost.style.transform = `translate(${x - offset.x - start.left}px, ${y - offset.y - start.top}px) scale(1.04)`;
        const all = items(), others = all.filter((n) => n !== item);
        if (!others.length)
            return;
        const k = others.filter((n) => {
            const r = n.getBoundingClientRect(), cy = r.top + r.height / 2;
            if (axis === 'y')
                return r.top + Math.min(r.height / 2, 40) < y;
            return cy < y - r.height / 2 || (Math.abs(cy - y) <= r.height / 2 && r.left + r.width / 2 < x);
        }).length;
        if (all.indexOf(item) === k)
            return;
        glide(all, () => (k < others.length ? list.insertBefore(item, others[k]) : others.at(-1).after(item)));
    };
    const glide = (all, move) => {
        const was = new Map(all.map((n) => [n, n.getBoundingClientRect()]));
        move();
        if (reduced())
            return;
        for (const n of all) {
            if (n === item)
                continue;
            const a = was.get(n), b = n.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
            if (!dx && !dy)
                continue;
            n.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
        }
    };
    const autoscroll = () => {
        scrollFrame = 0;
        if (!scroller || done)
            return;
        const r = scroller.getBoundingClientRect(), edge = 56;
        const speed = y < r.top + edge ? -Math.ceil((r.top + edge - y) / 4) : y > r.bottom - edge ? Math.ceil((y - (r.bottom - edge)) / 4) : 0;
        if (!speed)
            return;
        scroller.scrollTop += speed;
        if (!frame)
            frame = requestAnimationFrame(place);
        scrollFrame = requestAnimationFrame(autoscroll);
    };
    const move = (e) => {
        if (e.pointerId !== event.pointerId)
            return;
        if (!picked)
            picked = haptic.effect('reorder-pickup', e);
        e.preventDefault();
        x = e.clientX;
        y = e.clientY;
        if (!frame)
            frame = requestAnimationFrame(place);
        if (!scrollFrame)
            scrollFrame = requestAnimationFrame(autoscroll);
    };
    const cleanup = () => {
        done = true;
        cancelAnimationFrame(frame);
        cancelAnimationFrame(scrollFrame);
        removeEventListener('pointermove', move, true);
        removeEventListener('pointerup', up, true);
        removeEventListener('pointercancel', cancel, true);
        removeEventListener('keydown', onKey, true);
    };
    const settle = (then) => {
        const r = item.getBoundingClientRect();
        const end = `translate(${r.left - start.left}px, ${r.top - start.top}px) scale(1)`;
        const finish = () => { ghost.remove(); item.classList.remove('k-drag-hole'); then(); };
        if (reduced() || !ghost.animate)
            return finish();
        ghost.animate([{ transform: ghost.style.transform || 'none' }, { transform: end }], { duration: 200, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }).finished.then(finish, finish);
    };
    function up(e) {
        if (e.pointerId !== event.pointerId)
            return;
        haptic.effect('reorder-drop', e);
        cleanup();
        const order = items().map(key);
        settle(() => onDrop(order, order.join() !== before));
    }
    function cancel() {
        cleanup();
        const all = items(), original = before.split(',');
        glide(all, () => { for (const id of original) {
            const n = all.find((m) => key(m) === id);
            if (n)
                list.append(n);
        } });
        settle(() => onCancel());
    }
    function onKey(e) { if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cancel();
    } }
    addEventListener('pointermove', move, { capture: true, passive: false });
    addEventListener('pointerup', up, true);
    addEventListener('pointercancel', cancel, true);
    addEventListener('keydown', onKey, true);
    place();
    return { cancel };
}
