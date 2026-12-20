import { api } from './api.js';
import { esc, confirmSheet, toast } from './ui.js';
import { stableHTML } from './stable-html.js';
export const storageSize = bytes => !Number.isFinite(bytes) ? 'Not measured' : new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(bytes / (bytes >= 1e9 ? 1e9 : 1e6)) + (bytes >= 1e9 ? ' GB' : ' MB');
const when = at => at ? new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'No completed reading yet';
const reviewedPath = name => Array.from(name).map(char => esc(char) + (/[/\\_-]/.test(char) ? '<wbr>' : '')).join('');
const day = at => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
export function storageGrowth(growth) {
    if (!growth)
        return 'Growth needs two comparable readings at least an hour apart.';
    const days = (Date.parse(growth.to) - Date.parse(growth.from)) / 86400000;
    return `${growth.bytes < 0 ? '−' : '+'}${storageSize(Math.abs(growth.bytes))} since ${day(growth.from)} · about ${storageSize(Math.abs(growth.bytes / days))} a day`;
}
export function companyStorageHtml(data) {
    const cleanup = data.cleanup || {}, busy = cleanup.state === 'running';
    const groups = [...data.groups || []].sort((a, b) => (b.bytes ?? -1) - (a.bytes ?? -1));
    return `<section class="k-group" aria-label="Drive space"><div class="k-stat-row"><div class="k-stat"><div class="k-stat-value">${storageSize(data.drive?.free)}</div><div class="k-stat-label">free on C: ${data.drive?.total ? `· ${Math.round(data.drive.free / data.drive.total * 100)}% of ${storageSize(data.drive.total)}` : ''}</div></div></div><p class="k-muted">${esc(data.at ? `${data.complete ? 'Measured' : 'Partial reading'} ${when(data.at)}` : 'First Company reading pending.')} ${data.status === 'paused' ? 'Paused until the PC is idle.' : ''}</p><div class="cc-google-actions"><button class="k-btn tap ghost" data-storage-refresh${data.preview ? ' disabled' : ''}>Update reading</button><a class="k-btn tap ghost" href="/apps/storage" data-link>All drive storage</a></div><p class="k-card-foot">Scans run at low priority after 10 minutes idle, and pause for games or releases.${data.skipped ? ` ${data.skipped} inaccessible or linked items were skipped; sizes may be lower than Windows reports.` : ''}</p></section>
    <section class="k-group" aria-label="Company storage groups"><h2 class="k-eyebrow">What builds up</h2><div class="k-card k-glass cc-store"><div class="k-list">${groups.map(row => `<details class="k-fold" data-key="storage-${esc(row.id)}"><summary class="k-row"><span class="k-row-main">${esc(row.name)}</span><span class="k-muted">${row.partial && row.bytes !== null ? 'At least ' : ''}${storageSize(row.bytes)}</span></summary><div class="cc-store-more"><p>${esc(row.keep)}</p><p>${esc(storageGrowth(row.growth))}</p>${row.review ? `<button class="k-btn tap" data-storage-review="${esc(row.id)}"${busy || !data.canRecycle ? ' disabled' : ''}>Review eligible items</button>` : ''}</div></details>`).join('')}</div></div><details class="k-fold"><summary>How sizes are measured</summary><p class="k-muted">File sizes, largest first. Shared release art counts in each copy; these totals are not additional physical disk usage. Drive free space comes directly from Windows.</p></details></section>
    <section class="k-group cc-store-review" aria-label="Cleanup review" data-key="storage-review"><h2 class="k-eyebrow">Review before recycling</h2><p class="k-muted">Backups, logs, run history, configuration, chat files and NIKKE evidence stay. Recycling keeps recovery available; it does not free space until the existing Bin policy runs.</p>${cleanup.state === 'review' ? `<div class="k-card k-glass"><h3>${cleanup.items.length} eligible item${cleanup.items.length === 1 ? '' : 's'} · ${storageSize(cleanup.bytes)}</h3><p class="k-muted">Checked ${esc(when(cleanup.at))}. The same identities, references and age rules are checked again before moving anything.</p><ul class="k-ledger">${cleanup.items.map((row, i) => `<li data-key="review-${i}"><span class="k-ledger-label">${reviewedPath(row.name)}</span><span class="k-ledger-value">${storageSize(row.bytes)}</span></li>`).join('')}</ul>${cleanup.items.length ? '<button class="k-btn tap" data-storage-apply>Move reviewed items to Recycle Bin</button>' : '<p>No eligible items. Current work and protected records stayed.</p>'}<p class="k-card-foot">${esc(Object.entries(cleanup.kept || {}).map(([reason, count]) => `${count} kept: ${reason}`).join(' · '))}</p></div>` : `<p role="status">${esc(cleanup.message || 'Open a group and review what its existing cleanup rules allow. No files are selected yet.')}${cleanup.state === 'done' ? ` ${cleanup.recycled} moved; ${cleanup.kept} kept.` : ''}</p>`}${data.preview ? '<p class="k-muted">Preview: saved readings only. Review and recycle in the live Company app.</p>' : ''}</section>`;
}
export function mountCompanyStorage(root, status, { request = api, onValue = () => { } } = {}) {
    let stopped = false, data, timer, pending = false, reading = false;
    root.removeAttribute('aria-busy');
    root.innerHTML = '<p class="k-muted" aria-busy="true">Reading saved storage sizes…</p>';
    const draw = () => {
        if (stopped || !data)
            return;
        const open = new Set([...root.querySelectorAll('details[open]')].map(el => el.dataset.key));
        stableHTML(root, companyStorageHtml(data));
        for (const el of root.querySelectorAll('details'))
            el.open = open.has(el.dataset.key);
        onValue(storageSize(data.drive?.free) + ' free');
    };
    const load = async () => {
        if (stopped || reading)
            return;
        reading = true;
        try {
            const next = await request('GET', '/api/storage/company');
            if (!stopped) {
                data = next;
                draw();
                status.textContent = '';
            }
        }
        catch {
            if (!stopped)
                status.textContent = 'Storage could not refresh. Your last reading is still here.';
        }
        finally {
            reading = false;
            if (!stopped)
                timer = setTimeout(load, data?.cleanup?.state === 'running' ? 2000 : 15000);
        }
    };
    const act = async (event) => {
        const button = event.target.closest('button');
        if (!button || !root.contains(button) || pending)
            return;
        pending = true;
        button.disabled = true;
        try {
            if (button.hasAttribute('data-storage-refresh')) {
                await request('POST', '/api/storage/company/refresh', {});
                if (!stopped)
                    status.textContent = 'Update requested. The scanner waits until the PC is idle; saved sizes remain visible.';
            }
            else if (button.dataset.storageReview) {
                const result = await request('POST', '/api/storage/company/review', { group: button.dataset.storageReview });
                if (!stopped) {
                    data.cleanup = result;
                    draw();
                    root.querySelector('[data-key="storage-review"]')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
                }
            }
            else if (button.hasAttribute('data-storage-apply')) {
                const review = data.cleanup;
                if (await confirmSheet(`Move ${review.items.length} reviewed items to the Recycle Bin?`, { detail: `${storageSize(review.bytes)}. Protected records stay. Space is not freed yet.`, yes: 'Move to Recycle Bin' })) {
                    const result = await request('POST', '/api/storage/company/apply', { id: review.id, confirmed: true });
                    if (!stopped) {
                        data.cleanup = result;
                        draw();
                    }
                }
            }
        }
        catch (error) {
            if (!stopped)
                toast(error.message || 'Storage action could not finish.');
        }
        finally {
            pending = false;
            if (!stopped) {
                button.disabled = false;
                if (button.hasAttribute('data-storage-apply') && button.isConnected)
                    button.focus({ preventScroll: true });
                clearTimeout(timer);
                timer = setTimeout(load, 1000);
            }
        }
    };
    root.addEventListener('click', act);
    load();
    return () => { stopped = true; clearTimeout(timer); root.removeEventListener('click', act); };
}
