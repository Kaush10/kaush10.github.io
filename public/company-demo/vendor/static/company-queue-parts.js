import { esc, ICONS } from './ui.js';
export const pcWaitHtml = () => `<span class="k-pc-wait" data-queue-ink role="status" aria-label="Waiting for the PC">${ICONS.pc}<i aria-hidden="true"></i></span>`;
export const pcSlotHtml = (on) => `<span class="ca-pc-slot${on ? '' : ' out'}" data-queue-ink><span data-queue-ink>${pcWaitHtml()}</span></span>`;
const plain = (text) => String(text || '').replace(/^Kaush says:\s*/, '').replace(/^\[Video preview: [^\r\n]*\]\n?/gm, '').replace(/^\[file: (.+)\]$/gm, (_, p) => p.split(/[\\/]/).pop().replace(/^tmp-[a-f0-9]{32}-|^\d{14}-/, '')).trim();
export const queueRowKey = (item) => item.key || item.id || item.at;
export function queueHtml(queue, { folded = false, busy = new Map(), failed = new Map(), why = '', pending = [] } = {}) {
    const rows = [...(queue?.items || []), ...pending], live = rows.filter((i) => !i.leaving);
    if (!live.length)
        return '';
    const kept = live.filter((i) => i.kept), reason = queue.held ? 'Paused · Resume when ready' : rows.find((i) => i.reason)?.reason ? why : kept.length && kept.length === live.length ? 'Next waits for Send now' : '';
    const all = queue?.native && !queue.unavailable && live.length > 1 ? `<label class="k-check k-queue-all"><input type="checkbox" data-queue-all${queue.sendAll === false ? '' : ' checked'}><span>Send together</span></label>` : '';
    const send = live.length > 1 ? `<button type="button" class="k-btn sm send k-queue-send" data-queue-send-all aria-label="Send all queued messages now">${ICONS.send}<span>Send now</span></button>` : '';
    return `<div class="k-queue-head"><button type="button" data-queue-fold aria-expanded="${!folded}">${ICONS.queue}<b data-queue-ink>Queued ${live.length}</b>${reason ? `<span data-queue-ink>${esc(reason)}</span>` : ''}</button>${all}${queue?.held ? '<button type="button" class="k-btn sm ghost" data-queue-resume>Resume</button>' : ''}<button type="button" class="k-icon-btn sm k-queue-fold" data-queue-fold aria-expanded="${!folded}" aria-label="${folded ? 'Expand' : 'Collapse'} queued messages">${ICONS.chevronDown}</button>${send}</div><div class="k-queue-body"${folded ? ' hidden' : ''}><div class="k-queue-list">${rows.map((item) => {
        const state = busy.get(item.id) || (failed.has(item.id) ? 'failed' : item.delivery) || 'queued';
        const failure = { cancel: 'Didn’t remove', reorder: 'Didn’t move', edit: 'Didn’t save edit', steer: 'Didn’t send' }[failed.get(item.id)?.action] || 'Didn’t send';
        const label = state === 'cancel' ? 'Removing' : state === 'failed' ? `${failure} · Try again` : plain(item.text).replace(/\[file:[^\]]+\]/g, 'Attachment');
        const act = item.act || '', receipt = pcSlotHtml(act === 'slow');
        return `<div class="k-queue-row${['sending', 'steer', 'edit'].includes(state) ? ' k-shimmer' : ''}${state === 'failed' ? ' failed' : ''}${item.leaving ? ' leaving' : item.entering ? ' entering' : ''}" data-queue-id="${esc(item.id || '')}" data-id="queue:${esc(queueRowKey(item))}"${item.leaving ? ' inert aria-hidden="true"' : ''} data-native="${item.kept ? 'kept' : !!item.native}"${item.answer ? ' data-answer' : ''}${act ? ` data-act="${act}"` : ''}>
      <button type="button" class="k-queue-handle" data-queue-handle aria-label="Reorder message. Alt plus Up or Down" data-tip="Drag to reorder"${!item.id || item.answer || busy.has(item.id) ? ' disabled' : ''}>${ICONS.drag}</button>
      <button type="button" class="k-queue-text" ${item.answer && state !== 'failed' ? 'disabled' : `${state === 'failed' ? 'data-queue-retry' : 'data-queue-edit'} data-tip="${state === 'failed' ? 'Try again' : 'Edit'}"${busy.has(item.id) ? ' disabled' : ''}`}>${esc(label || 'Attachment')}</button>
      <span class="k-queue-actions" data-queue-ink><button type="button" class="${state === 'failed' ? 'k-btn sm ghost' : 'k-icon-btn sm'}" ${state === 'failed' ? 'data-queue-retry' : 'data-queue-steer'} aria-label="${state === 'failed' ? 'Try again' : 'Send now'}" data-tip="${state === 'failed' ? 'Try again' : 'Send now'}"${state === 'steer' ? ' disabled' : ''}>${ICONS.steer}${state === 'failed' ? '<span>Try again</span>' : ''}</button>${item.answer ? '' : `<button type="button" class="k-icon-btn sm" data-queue-remove aria-label="Remove queued message" data-tip="Remove"${!item.id || busy.has(item.id) ? ' disabled' : ''}>${ICONS.close}</button>`}</span>${receipt}</div>`;
    }).join('')}</div></div>`;
}
