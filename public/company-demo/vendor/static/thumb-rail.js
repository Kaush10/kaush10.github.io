const stops = (n, at) => Array.from({ length: n }, (_, i) => `<span class="k-thumbrail-stop${i === at ? ' on' : ''}" data-stop="${i}"><i style="--h:${8 + Math.round(i * 16 / Math.max(1, n - 1))}px"></i></span>`).join('');
export const thumbRailHtml = (n, at, label) => `<div class="k-thumbrail" role="slider" tabindex="0" aria-label="${label}" aria-valuemin="0" aria-valuemax="${n - 1}" aria-valuenow="${at}" style="--n:${n};--at:${at}"><span class="k-thumbrail-thumb"></span>${stops(n, at)}</div>`;
export function thumbRail(rail, { onMove = () => { }, onPick = () => { } } = {}) {
    const parts = [...rail.querySelectorAll('.k-thumbrail-stop')], n = parts.length;
    let level = parts.findIndex((p) => p.classList.contains('on'));
    const show = (i, thumb = i) => {
        rail.style.setProperty('--at', thumb);
        if (i === level)
            return;
        level = i;
        rail.setAttribute('aria-valuenow', i);
        parts.forEach((p, k) => p.classList.toggle('on', k === i));
        onMove(i);
    };
    const down = (start) => {
        if (start.button)
            return;
        start.preventDefault();
        rail.focus({ preventScroll: true });
        const box = rail.getBoundingClientRect(), inset = parseFloat(getComputedStyle(rail).paddingLeft) || 0, step = (box.width - inset * 2) / n;
        const spot = (x) => Math.max(0, Math.min(n - 1, (x - box.left - inset - step / 2) / step));
        let moved = false;
        rail.setPointerCapture(start.pointerId);
        const move = (e) => {
            if (!moved && Math.abs(e.clientX - start.clientX) < 3)
                return;
            moved = true;
            rail.classList.add('dragging');
            const at = spot(e.clientX);
            show(Math.round(at), at);
        };
        const up = (e) => {
            rail.removeEventListener('pointermove', move);
            rail.removeEventListener('pointerup', up);
            rail.removeEventListener('pointercancel', up);
            rail.classList.remove('dragging');
            const i = Math.round(spot(e.clientX));
            show(i);
            onPick(i);
        };
        rail.addEventListener('pointermove', move);
        rail.addEventListener('pointerup', up);
        rail.addEventListener('pointercancel', up);
    };
    const key = (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')
            return;
        e.preventDefault();
        const i = Math.max(0, Math.min(n - 1, level + (e.key === 'ArrowRight' ? 1 : -1)));
        show(i);
        onPick(i);
    };
    rail.addEventListener('pointerdown', down);
    rail.addEventListener('keydown', key);
    return () => { rail.removeEventListener('pointerdown', down); rail.removeEventListener('keydown', key); };
}
