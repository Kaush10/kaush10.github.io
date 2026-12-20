import { api } from './api.js';
import { esc, ICONS, toast } from './ui.js';
import { stableHTML } from './stable-html.js';
import { captureList, arrive, fold as foldPanel, reducedMotion, time } from './motion.js';
import { haptic } from './haptic.js';
import { queueHtml, queueRowKey as rowKey } from './company-queue-parts.js';
export { queueHtml, pcWaitHtml, pcSlotHtml } from './company-queue-parts.js';
const outFor = (el) => time(getComputedStyle(el).getPropertyValue('--k-panel-dur'), 240) || 240;
export function mountQueue({ root, strip, form, ta, personId, saved, getThread, getQueue, refresh, grow, getStaged, drawAttachments, why, adopt = () => null, accepted = () => { }, forget = () => { }, promote = () => null, mine = () => null, held = () => [] }) {
    const foldKey = `company.queue.fold:${personId}`, busy = new Map(), failed = new Map();
    const left = new Set(), edits = new Map();
    const soon = new Map(), firing = new Set();
    const rowAt = (key) => [...(lastQueue?.items || []), ...pending].find((i) => rowKey(i) === key);
    const goNow = (row) => {
        if (!row)
            return;
        const key = rowKey(row);
        if (soon.has(key))
            return;
        const eventId = !row.id && String(row.key || '').startsWith('o:') ? row.key.slice(2) : null;
        if (saved.queueEdit?.id && saved.queueEdit.id === row.id)
            restoreDraft();
        soon.set(key, { queueId: row.id || null, eventId, undo: row.id ? adopt(row) : eventId ? promote(eventId) : null });
    };
    let gone = false, lastQueue = null, pending = [], drag = null, press = null, shown = false, leaving = false;
    let drawn = new Map(), outTimer = null;
    const out = new Map(), born = new Map();
    let fold = false;
    try {
        fold = localStorage.getItem(foldKey) === 'yes';
    }
    catch { }
    const folded = () => fold;
    const post = (action, body) => api('POST', `/api/company/threads/${getThread()}/queue/${action}`, body);
    const editStrip = () => {
        const want = !!saved.queueEdit;
        if (want)
            strip.innerHTML = '<span>Editing queued message</span><button type="button" data-queue-edit-cancel>Cancel</button>';
        if (shown)
            foldPanel(strip, want);
        else
            strip.hidden = !want;
        form.classList.toggle('k-chatbox-editing', !!saved.queueEdit);
    };
    function restoreDraft() {
        const edit = saved.queueEdit;
        if (!edit)
            return;
        ta.value = edit.draft.text;
        getStaged().splice(0, getStaged().length, ...edit.draft.staged);
        saved.queueEdit = null;
        editStrip();
        grow();
        drawAttachments();
    }
    function draw(queue = lastQueue || getQueue(), optimistic = pending) {
        if (gone || drag)
            return;
        lastQueue = queue || { items: [] };
        pending = optimistic;
        const live = [...(lastQueue.items || []).filter((i) => !left.has(i.id)).map((i) => edits.has(i.id) ? { ...i, text: edits.get(i.id) } : i), ...pending].filter((i) => !soon.has(rowKey(i)));
        const now = Date.now(), keys = new Set(live.map(rowKey)), still = reducedMotion() || !shown || root.hidden;
        [...drawn.keys()].forEach((k, index) => { if (!keys.has(k) && !out.has(k) && !still)
            out.set(k, { item: drawn.get(k), index, until: now + outFor(root) + 60 }); });
        for (const [k, o] of out)
            if (o.until <= now || keys.has(k) || !live.length)
                out.delete(k);
        for (const k of keys)
            if (!drawn.has(k) && !born.has(k) && !still)
                born.set(k, now);
        for (const [k, t] of born)
            if (now - t > 900 || !keys.has(k))
                born.delete(k);
        const rows = live.map((i) => (born.has(rowKey(i)) ? { ...i, entering: true } : i));
        for (const [, o] of [...out].sort((a, b) => a[1].index - b[1].index))
            rows.splice(Math.min(o.index, rows.length), 0, { ...o.item, leaving: true });
        drawn = new Map(live.map((i) => [rowKey(i), i]));
        clearTimeout(outTimer);
        if (out.size || born.size)
            outTimer = setTimeout(() => { if (!gone)
                draw(); }, Math.max(16, Math.min(...[...out.values()].map((o) => o.until - now), ...[...born.values()].map((t) => t + 900 - now))));
        for (const [k, s] of soon) {
            const m = s.eventId ? mine(s.eventId) : null, qid = s.queueId || m?.queueId;
            if (s.eventId && (!m || m.state === 'delivered')) {
                soon.delete(k);
                continue;
            }
            if (!qid)
                continue;
            const item = [...(lastQueue.items || []), ...held()].find((i) => i.id === qid);
            if (!item) {
                if (!s.eventId)
                    soon.delete(k);
                continue;
            }
            if (item.delivery === 'sending') {
                soon.delete(k);
                continue;
            }
            if (busy.has(item.id) || firing.has(k))
                continue;
            firing.add(k);
            setTimeout(() => { firing.delete(k); if (!gone && soon.delete(k))
                change('steer', item).catch(() => s.undo?.()); }, 0);
        }
        const html = queueHtml({ ...lastQueue, items: rows }, { folded: folded(), busy, failed, why: why(lastQueue), soon });
        if (!html && shown && !root.hidden) {
            const out = leaving ? null : foldPanel(root, false);
            if (out) {
                leaving = true;
                out.finished.then(() => { if (leaving) {
                    leaving = false;
                    stableHTML(root, '');
                } }, () => { });
            }
            if (leaving) {
                form.classList.toggle('k-chatbox-queued', false);
                editStrip();
                return;
            }
        }
        const move = captureList(root, { selector: '[data-queue-id]', key: (n) => n.dataset.id });
        const fresh = stableHTML(root, html);
        const show = !!root.innerHTML;
        if (show && shown && (root.hidden || leaving))
            foldPanel(root, true);
        else
            root.hidden = !show;
        leaving = false;
        form.classList.toggle('k-chatbox-queued', show);
        move();
        arrive(fresh);
        editStrip();
        shown = true;
    }
    function startEdit(item) {
        if (busy.has(item.id) || saved.saving)
            return;
        if (saved.queueEdit?.id === item.id) {
            ta.focus();
            return;
        }
        if (saved.queueEdit)
            restoreDraft();
        saved.queueEdit = { id: item.id, text: plain(item.text), draft: { text: ta.value, staged: [...getStaged()] } };
        getStaged().length = 0;
        ta.value = plain(item.text);
        editStrip();
        drawAttachments();
        grow();
        ta.focus();
    }
    async function change(action, item, extra = {}) {
        if (busy.has(item.id))
            return;
        if (action === 'steer' && saved.queueEdit?.id === item.id)
            restoreDraft();
        failed.delete(item.id);
        busy.set(item.id, action);
        if (action === 'cancel' || action === 'steer')
            left.add(item.id);
        const undo = action === 'steer' ? adopt(item) : null;
        if (action === 'edit')
            edits.set(item.id, extra.text);
        draw();
        let r;
        try {
            r = await post(action, { id: item.id, ...extra });
        }
        catch (e) {
            undo?.();
            left.delete(item.id);
            edits.delete(item.id);
            failed.set(item.id, { action, extra });
            busy.delete(item.id);
            if (!gone)
                draw();
            toast(e.status === 403 ? 'Only Kaush can change this queue.' : e.message);
            throw e;
        }
        try {
            if (action === 'steer')
                accepted(item.id, r);
            if (action === 'cancel' || action === 'steer')
                lastQueue = { ...lastQueue, items: lastQueue.items.filter(i => i.id !== item.id) };
            if (action === 'edit')
                lastQueue = { ...lastQueue, items: lastQueue.items.map(i => i.id === item.id ? { ...i, text: extra.text } : i) };
            if (action !== 'cancel' && action !== 'steer')
                left.delete(item.id);
            edits.delete(item.id);
            if (action === 'cancel') {
                forget(item.id);
                if (saved.queueEdit?.id === item.id)
                    restoreDraft();
                if (r?.undo)
                    toast('Removed', { label: 'Undo', duration: 6000, run: async () => { try {
                            await post('undo', { id: r.undo });
                            left.delete(item.id);
                            await refresh();
                        }
                        catch (err) {
                            toast(err.message, { tone: 'bad' });
                        } } });
            }
            try {
                if (await refresh() === false)
                    toast('Queue updated. Reopen the chat to refresh it.');
            }
            catch {
                toast('Queue updated. Reopen the chat to refresh it.');
            }
            return r;
        }
        finally {
            busy.delete(item.id);
            if (!gone)
                draw();
        }
    }
    root.addEventListener('click', async (e) => {
        if (e.target.closest('[data-queue-send-all]')) {
            for (const item of [...(lastQueue?.items || []), ...pending])
                if (!left.has(item.id) && !item.leaving)
                    goNow(item);
            draw();
            return;
        }
        if (e.target.closest('[data-queue-fold]')) {
            fold = !fold;
            try {
                localStorage.setItem(foldKey, fold ? 'yes' : 'no');
            }
            catch { }
            root.querySelectorAll('[data-queue-fold]').forEach(button => button.setAttribute('aria-expanded', String(!fold)));
            const list = root.querySelector('.k-queue-body');
            if (!fold) {
                foldPanel(list, true);
                draw();
                return;
            }
            const out = foldPanel(list, false);
            if (out)
                out.finished.then(() => { if (fold)
                    draw(); }, () => { });
            else
                draw();
            return;
        }
        if (e.target.closest('[data-queue-resume]')) {
            try {
                await post('resume', {});
                await refresh();
            }
            catch (err) {
                toast(err.message, { tone: 'bad' });
            }
            return;
        }
        const row = e.target.closest('[data-queue-id]'), item = lastQueue?.items.find((i) => i.id && i.id === row?.dataset.queueId);
        if (row && e.target.closest('[data-queue-steer]') && (!item || busy.has(item.id))) {
            goNow(rowAt(row.dataset.id.replace(/^queue:/, '')));
            draw();
            return;
        }
        if (!item)
            return;
        if (e.target.closest('[data-queue-edit]'))
            return startEdit(item);
        try {
            if (e.target.closest('[data-queue-retry]')) {
                const retry = failed.get(item.id);
                if (retry)
                    await change(retry.action, item, retry.extra);
            }
            if (e.target.closest('[data-queue-steer]'))
                await change('steer', item);
            if (e.target.closest('[data-queue-remove]'))
                await change('cancel', item);
        }
        catch { }
    });
    root.addEventListener('change', async (e) => {
        const box = e.target.closest('[data-queue-all]');
        if (!box)
            return;
        box.disabled = true;
        let accepted = false;
        try {
            await post('send-all', { on: box.checked });
            accepted = true;
        }
        catch (err) {
            box.checked = !box.checked;
            toast(err.status === 403 ? 'Only Kaush can change this queue.' : err.message);
        }
        finally {
            box.disabled = false;
        }
        if (accepted)
            try {
                await refresh();
            }
            catch {
                toast('Queue updated. Reopen the chat to refresh it.');
            }
    });
    strip.addEventListener('click', () => { if (!saved.saving)
        restoreDraft(); });
    const escape = (e) => { if (e.key === 'Escape' && saved.queueEdit) {
        e.preventDefault();
        e.stopPropagation();
        if (!saved.saving)
            restoreDraft();
    } };
    ta.addEventListener('keydown', escape, true);
    async function reorder(id, beforeId) {
        const item = lastQueue.items.find((i) => i.id === id);
        if (!item || id === beforeId)
            return;
        const old = [...lastQueue.items], rows = old.filter((i) => i.id !== id), at = rows.findIndex((i) => i.id === beforeId);
        rows.splice(at < 0 ? rows.length : at, 0, item);
        lastQueue.items = rows;
        draw();
        try {
            await change('reorder', item, { beforeId });
        }
        catch {
            lastQueue.items = old;
            draw();
        }
    }
    root.addEventListener('keydown', (e) => {
        const handle = e.target.closest('[data-queue-handle]');
        if (!handle || !e.altKey || !['ArrowUp', 'ArrowDown'].includes(e.key))
            return;
        e.preventDefault();
        const id = handle.closest('[data-queue-id]').dataset.queueId, index = lastQueue.items.findIndex((i) => i.id === id);
        if (e.key === 'ArrowUp' && index > 0) {
            haptic.effect('reorder-drop', e);
            reorder(id, lastQueue.items[index - 1].id);
        }
        if (e.key === 'ArrowDown' && index < lastQueue.items.length - 1) {
            haptic.effect('reorder-drop', e);
            reorder(id, lastQueue.items[index + 2]?.id || null);
        }
    });
    root.addEventListener('pointerdown', (e) => {
        const handle = e.target.closest('[data-queue-handle]');
        if (!handle || handle.disabled)
            return;
        const row = handle.closest('[data-queue-id]'), id = row.dataset.queueId;
        const start = () => { drag = { id, row, y: e.clientY, picked: haptic.effect('reorder-pickup', e) }; handle.setPointerCapture(e.pointerId); row.classList.add('dragging'); };
        if (e.pointerType === 'mouse') {
            e.preventDefault();
            start();
        }
        else
            press = { timer: setTimeout(start, 320), y: e.clientY };
    });
    root.addEventListener('pointermove', (e) => {
        if (press && !drag && Math.abs(e.clientY - press.y) > 8) {
            clearTimeout(press.timer);
            press = null;
        }
        if (!drag)
            return;
        e.preventDefault();
        if (!drag.picked)
            drag.picked = haptic.effect('reorder-pickup', e);
        const before = captureList(root, { selector: '[data-queue-id]', key: (n) => n.dataset.id });
        const rows = [...root.querySelectorAll('[data-queue-id]')].filter((n) => n !== drag.row && n.dataset.native === drag.row.dataset.native);
        const target = rows.find((n) => e.clientY < n.getBoundingClientRect().top + n.offsetHeight / 2);
        root.querySelector('.k-queue-list').insertBefore(drag.row, target || null);
        if (!reducedMotion())
            before();
    }, { passive: false });
    const drop = (cancelled = false) => {
        if (press) {
            clearTimeout(press.timer);
            press = null;
        }
        if (!drag)
            return;
        const { id, row } = drag, beforeId = row.nextElementSibling?.dataset.queueId || null;
        row.classList.remove('dragging');
        drag = null;
        if (cancelled)
            draw();
        else
            reorder(id, beforeId);
    };
    root.addEventListener('pointerup', e => { if (drag)
        haptic.effect('reorder-drop', e); drop(); });
    root.addEventListener('pointercancel', () => drop(true));
    return {
        draw,
        async saveEdit() {
            if (!saved.queueEdit)
                return false;
            if (saved.saving)
                return true;
            const item = lastQueue?.items.find((i) => i.id === saved.queueEdit.id);
            if (!item) {
                toast('That message already left the queue. Cancel editing to keep your draft.');
                return true;
            }
            const text = ta.value;
            restoreDraft();
            change('edit', item, { text }).catch(() => { });
            return true;
        },
        editing: () => !!saved.queueEdit,
        sendNow(key) { goNow(rowAt(key) || { key }); draw(); },
        dispose() { gone = true; clearTimeout(outTimer); if (press)
            clearTimeout(press.timer); ta.removeEventListener('keydown', escape, true); }
    };
}
