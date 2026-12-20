import { esc, fmtWhen, ICONS } from './ui.js';
export function schedulesHtml(data, { error = false } = {}) {
    const heading = '<h3 class="k-eyebrow ap-h">Schedules</h3>';
    if (error)
        return `${heading}<p class="ap-quiet" role="status">Schedules couldn’t load. <button class="k-btn ghost tap" type="button" data-cp-schedules-retry>Try again</button></p>`;
    if (!data?.items.length)
        return '';
    return `${heading}<div>${data.items.map(j => {
        const state = j.word === 'Paused' ? 'Paused' : j.word === 'Running' ? 'Dispatching now'
            : j.nextRun ? `Next ${fmtWhen(j.nextRun)}` : j.schedule === 'When its webhook arrives' ? 'Waiting for its webhook' : 'On';
        return `<a class="k-row wrap" data-key="schedule:${esc(j.id)}" href="/pc/jobs/${encodeURIComponent(j.id)}" data-link data-jump>
      <span class="k-row-main"><span class="k-row-title">${esc(j.title)}</span>
      <span class="k-row-sub">${esc([j.previousChat ? 'Earlier chat' : '', j.schedule].filter(Boolean).join(' · '))}</span>
      <span class="k-row-sub">${esc(state)}${j.result === 'Dispatch failed' ? ' · Last dispatch failed' : ''}</span></span>${ICONS.chevron}</a>`;
    }).join('')}</div><p class="k-faint fine">Read ${esc(fmtWhen(data.at))}</p>`;
}
