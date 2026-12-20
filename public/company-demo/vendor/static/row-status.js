import { live, store } from './live.js';
export function overall(s) {
    const issues = [];
    if (!s)
        return issues;
    if (s.jane && !s.jane.up)
        issues.push('Jane is offline');
    if (s.zzz?.today?.status === 'failed')
        issues.push('the ZZZ run failed');
    for (const a of s.apps || [])
        if (a.up === false)
            issues.push(`${a.name} is offline`);
    if (s.pc?.headroomGB != null && s.pc.headroomGB < 8)
        issues.push('memory is running low');
    return issues;
}
const clock = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export function fillRowStatus(scope = document, { down = false } = {}) {
    const issues = overall(store.status);
    for (const node of scope.querySelectorAll('[data-os-status]')) {
        const tone = store.moving ? '' : down ? 'bad' : !store.status ? '' : issues.length ? 'bad' : 'ok';
        node.dataset.tone = tone;
        const phone = document.body.classList.contains('ph');
        node.querySelector('[data-os-state]').textContent = store.moving ? 'Updating…' : down ? 'Reconnecting…' : store.busy ? 'Catching up…' : !store.status ? 'Checking' : issues.length ? `${issues.length} to look at` : phone ? 'All normal' : 'All systems normal';
        node.querySelector('[data-os-clock]').textContent = clock();
    }
}
export function mountRowStatus(scope) {
    let down = false;
    const fill = () => fillRowStatus(scope, { down });
    const off = [live.on('status', () => { down = false; fill(); }), live.on('down', () => { down = true; fill(); }), live.on('connection', fill)];
    const timer = setInterval(fill, 10000);
    fill();
    return () => { off.forEach(stop => stop()); clearInterval(timer); };
}
