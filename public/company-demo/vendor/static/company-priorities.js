const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const UP = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
export const priorityOrder = ({ areas = [], priorities = [] }) => [...priorities, ...areas.filter(area => !priorities.includes(area))];
export function raisePriority(settings, area) {
    const order = priorityOrder(settings), at = order.indexOf(area);
    if (at < 0)
        return settings.priorities || [];
    if (!settings.priorities?.length)
        return [area, ...order.filter(value => value !== area)];
    if (at > 0)
        [order[at - 1], order[at]] = [order[at], order[at - 1]];
    return order;
}
export function priorityRowsHtml(settings, { disabled = false } = {}) {
    const ranked = settings.priorities?.length > 0;
    return priorityOrder(settings).map((area, index) => `<li class="k-row wrap">${ranked ? `<span class="cs-prio-n k-num">${index + 1}</span>` : ''}<span class="cs-prio-name k-row-main k-row-title">${esc(area)}</span>${ranked && index === 0 ? '<span class="k-pill sm plain">Top</span>' : `<button type="button" class="k-btn ghost tap" data-up="${esc(area)}" aria-label="${esc(ranked ? `Move ${area} up` : `Put ${area} first`)}"${disabled ? ' disabled' : ''}>${ranked ? UP : 'Put first'}</button>`}</li>`).join('');
}
