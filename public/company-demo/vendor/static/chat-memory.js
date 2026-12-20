import { DraftMemory } from './chat-draft-sync.js';
const draftMemory = new DraftMemory({ warn: detail => globalThis.dispatchEvent?.(new CustomEvent('kos-draft-storage-error', { detail })) });
const views = new Map();
let draftBack = null;
export function onChatDraftBack(fn) { draftBack = fn; return () => { if (draftBack === fn)
    draftBack = null; }; }
export const chatDraftBack = event => draftBack?.(event) === true;
let storageWarned = false;
function read(store, prefix, key, fallback) {
    try {
        return JSON.parse(globalThis[store].getItem(prefix + key)) || fallback;
    }
    catch {
        return fallback;
    }
}
function write(store, prefix, key, value) {
    try {
        globalThis[store].setItem(prefix + key, JSON.stringify(value));
        return true;
    }
    catch {
        return false;
    }
}
export function chatDraft(key) {
    return draftMemory.get(key);
}
export const onChatDrafts = fn => draftMemory.on(fn);
export function connectChatDrafts(request, live) {
    void draftMemory.connect(request);
    const refresh = () => { if (!document.hidden)
        void draftMemory.refresh(); };
    const flush = () => { void draftMemory.flush(); };
    const off = live?.on('chat-drafts', refresh);
    addEventListener('focus', refresh);
    addEventListener('pageshow', refresh);
    addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', refresh);
    return () => { off?.(); removeEventListener('focus', refresh); removeEventListener('pageshow', refresh); removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', refresh); draftMemory.disconnect(); };
}
export function saveChatDraft(key, text, staged = [], extra = {}) {
    const value = { text, staged: staged.filter(f => f.path && !f.busy).map(({ path, label, image, size, url }) => ({ path, label, image, size, url, preview: url || '' })), ...Object.fromEntries(Object.entries(extra).filter(([, value]) => value != null)) };
    const persisted = draftMemory.save(key, value);
    if (!persisted && !storageWarned && (text || staged.length)) {
        storageWarned = true;
        globalThis.dispatchEvent?.(new CustomEvent('kos-draft-storage-error', { detail: 'This browser could not save your draft. Keep this tab open and copy the text before reloading or closing it.' }));
    }
    if (persisted)
        storageWarned = false;
    return persisted;
}
export function returnedChatDraft(kept, effect) {
    if (effect.editDraft)
        return { ...effect.editDraft, edit: { ...effect.editDraft.edit, before: kept } };
    return { ...kept, text: kept.text ? `${effect.text}\n${kept.text}` : effect.text };
}
export async function keepDraftUntilSent(key, words, send, { save = saveChatDraft, typedSince = () => false } = {}) {
    save(key, words, []);
    const result = await send();
    if (!typedSince())
        save(key, '', []);
    return result;
}
export function chatView(key) {
    return views.get(key) || read('sessionStorage', 'kos.chat.view.', key, null);
}
export function captureChatView(log, pinned, extra = {}) {
    if (pinned)
        return { top: log.scrollTop, pinned, ...extra };
    const top = log.getBoundingClientRect().top;
    const direct = log.querySelectorAll(':scope > [data-key]');
    const rows = direct.length ? direct : log.querySelectorAll('[data-key]');
    let lo = 0, hi = rows.length;
    while (lo < hi) {
        const at = (lo + hi) >>> 1;
        if (rows[at].getBoundingClientRect().bottom <= top)
            lo = at + 1;
        else
            hi = at;
    }
    const row = rows[lo];
    return { top: log.scrollTop, pinned, anchor: row?.dataset.key, offset: row ? row.getBoundingClientRect().top - top : 0, ...extra };
}
export function restoreChatView(log, value) {
    if (!value)
        return false;
    if (value.pinned)
        log.scrollTop = log.scrollHeight;
    else {
        const row = [...log.querySelectorAll('[data-key]')].find(n => n.dataset.key === value.anchor);
        const next = row ? log.scrollTop + row.getBoundingClientRect().top - log.getBoundingClientRect().top - value.offset : value.top || 0;
        if (Math.abs(next - log.scrollTop) >= 1)
            log.scrollTop = next;
    }
    return true;
}
export function saveChatView(key, log, pinned, extra) {
    const value = captureChatView(log, pinned, extra);
    views.set(key, value);
    write('sessionStorage', 'kos.chat.view.', key, value);
    return value;
}
export function trackChatView(keyOf, log, follow, extra = () => ({})) {
    let timer = null, last = null, key = null;
    const flush = () => {
        clearTimeout(timer);
        timer = null;
        if (last)
            write('sessionStorage', 'kos.chat.view.', key, last);
    };
    const capture = () => {
        if (!log.isConnected || !log.querySelector('[data-key]'))
            return;
        key = typeof keyOf === 'function' ? keyOf() : keyOf;
        last = captureChatView(log, follow.pinned, extra());
        views.set(key, last);
        if (!timer)
            timer = setTimeout(flush, 200);
    };
    const hide = () => { capture(); flush(); };
    log.addEventListener('scroll', capture, { passive: true });
    window.addEventListener('pagehide', hide);
    return () => { hide(); log.removeEventListener('scroll', capture); window.removeEventListener('pagehide', hide); };
}
export function chatBottom(log, button, follow) {
    const paint = () => { button.hidden = follow.pinned || log.scrollHeight - log.scrollTop - log.clientHeight <= 40; };
    const click = () => follow.toBottom();
    log.addEventListener('scroll', paint, { passive: true });
    button.addEventListener('click', click);
    return { paint, off: () => { log.removeEventListener('scroll', paint); button.removeEventListener('click', click); } };
}
export function promptRecall(input, history, attached = () => false) {
    let index = null, list = [];
    const reset = () => { index = null; };
    const key = e => {
        if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || attached())
            return;
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')
            return;
        if (input.selectionStart !== input.selectionEnd)
            return;
        if (index == null) {
            if (e.key !== 'ArrowUp' || input.value)
                return;
            list = history().filter(Boolean);
            if (!list.length)
                return;
            index = list.length;
        }
        else if (e.key === 'ArrowUp' ? input.selectionStart !== 0 : input.selectionEnd !== input.value.length)
            return;
        e.preventDefault();
        index = Math.max(0, Math.min(list.length, index + (e.key === 'ArrowUp' ? -1 : 1)));
        input.value = list[index] || '';
        input.removeEventListener('input', reset);
        input.dispatchEvent(new Event('input'));
        input.addEventListener('input', reset);
        const caret = e.key === 'ArrowUp' ? 0 : input.value.length;
        input.setSelectionRange(caret, caret);
    };
    input.addEventListener('keydown', key);
    input.addEventListener('input', reset);
    return () => { input.removeEventListener('keydown', key); input.removeEventListener('input', reset); };
}
