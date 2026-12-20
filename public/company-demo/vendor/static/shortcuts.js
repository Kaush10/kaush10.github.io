export const SHORTCUTS = [
    ...[['+', 'better', 'Better answer'], ['-', 'worse', 'Worse answer']].map(([keys, id, label]) => ({ id: `jane.rate-${id}`, keys, label, scope: 'Jane · focused answer', hint: 'tooltip', local: true, present: '.ja .jc-answer-feedback, .ja-pop .jc-answer-feedback', src: ['jane-app.js', 'jane-answer-feedback.js', 'chat.js'] })),
    { id: 'jane.mic', keys: 'mod+m', label: 'Start or stop dictation', scope: 'Jane', hint: 'tooltip', local: true, present: '.ja [data-mic]:not([hidden])', src: ['jane-app.js'] },
    ...[['=', 'zoom-in', 'Zoom in'], ['shift+=', 'zoom-plus', 'Zoom in'], ['-', 'zoom-out', 'Zoom out'], ['0', 'fit', 'Fit image'], ['r', 'rotate', 'Rotate image'], ['home', 'first', 'First image'], ['end', 'last', 'Last image']].map(([keys, id, label]) => ({ id: `viewer.${id}`, keys, label, scope: 'Image viewer', hint: 'sheet', local: true, present: '.k-viewer', src: ['image-viewer.js'] })),
    { id: 'search.focus', keys: 'f', label: 'Search this page', scope: 'Everywhere', hint: 'inline', src: ['shortcuts.js'] },
    { id: 'ask', keys: 'mod+k', label: 'Ask Jane', scope: 'Everywhere', hint: 'tooltip', src: ['ask-jane.js', 'archive/js/corner.js'] },
    { id: 'help', keys: '?', label: 'Keyboard shortcuts', scope: 'Everywhere', hint: 'sheet', src: ['shortcuts.js'] },
    { id: 'field.leave', keys: 'esc', label: 'Leave the box you’re typing in', scope: 'Everywhere', hint: 'sheet', local: true, src: ['field-escape.js'] },
    ...[0, 1, 2, 3, 4, 5].map(n => ({ id: `archive.stars-${n}`, keys: String(n), label: n ? `${n} stars` : 'Clear stars', scope: 'Archive viewer', hint: 'sheet', local: true, present: '#viewer', src: ['archive/js/viewer.js', 'archive/js/gallery.js'] })),
    ...[['p', 'pick', 'Pick'], ['x', 'reject', 'Reject'], ['u', 'unmark', 'Unmark'], ['h', 'lock', 'Lock Archive']].map(([keys, id, label]) => ({ id: `archive.${id}`, keys, label, scope: 'Archive viewer', hint: 'sheet', local: true, present: '#viewer', src: ['archive/js/viewer.js', 'archive/js/gallery.js'] })),
    { id: 'chat.send', keys: 'enter', label: 'Send', scope: 'Chat', hint: 'tooltip', local: true, present: '[data-keys~="chat.send"]', src: ['company-app.js', 'chat.js'] },
    { id: 'chat.queue', keys: 'enter', label: 'Queue', scope: 'Chat', hint: 'tooltip', local: true, present: '[data-keys~="chat.queue"]', src: ['company-app.js'] },
    { id: 'chat.send-now', keys: 'mod+enter', label: 'Send now', scope: 'Chat', hint: 'tooltip', local: true, present: '[data-keys~="chat.send-now"]', src: ['company-app.js'] },
    { id: 'chat.newline', keys: 'shift+enter', label: 'New line', scope: 'Chat', hint: 'sheet', local: true, present: '.k-composer textarea', src: ['company-app.js', 'chat.js'] },
    { id: 'ticket.send', keys: 'mod+enter', label: 'Add ticket or send report', scope: 'New ticket', hint: 'sheet', local: true, present: 'dialog.k-new-panel[open]:not(.closing) textarea[name="ask"]', src: ['work-new.js'] },
    { id: 'inbox.next', keys: 'j', label: 'Next item', scope: 'Inbox', hint: 'sheet', src: ['inbox.js'] },
    { id: 'inbox.prev', keys: 'k', label: 'Previous item', scope: 'Inbox', hint: 'sheet', src: ['inbox.js'] },
    { id: 'inbox.archive', keys: 'e', label: 'Archive', scope: 'Inbox', hint: 'sheet', src: ['inbox.js'] },
    { id: 'inbox.read', keys: 'u', label: 'Mark read or unread', scope: 'Inbox', hint: 'sheet', src: ['inbox.js'] },
    { id: 'inbox.reply', keys: 'r', label: 'Reply', scope: 'Inbox', hint: 'sheet', src: ['inbox.js'] },
    ...[['/', 'search', 'Search, filter or act'], ['j', 'next', 'Next conversation'], ['k', 'prev', 'Previous conversation'], ['e', 'archive', 'Archive'],
        ['h', 'snooze', 'Snooze'], ['z', 'undo', 'Undo'], ['s', 'flag', 'Flag'], ['p', 'pin', 'Pin'], ['u', 'unread', 'Mark read or unread'], ['d', 'handled', 'Mark handled'], ['v', 'move', 'Move to a place'], ['r', 'reply', 'Reply'], ['c', 'compose', 'New message'], ['esc', 'back', 'Back to the list']]
        .map(([keys, id, label]) => ({ id: `mail.${id}`, keys, label, scope: 'Mail', hint: ['archive', 'snooze', 'flag', 'pin', 'unread', 'handled', 'move', 'reply', 'compose'].includes(id) ? 'tooltip' : 'sheet', src: ['mail-reader.js'] })),
    { id: 'mail.undo-mod', keys: 'mod+z', label: 'Undo', scope: 'Mail', hint: 'sheet', src: ['mail-reader.js'] },
    { id: 'mail.print', keys: 'mod+p', label: 'Print the message or conversation', scope: 'Mail', hint: 'tooltip', src: ['mail-reader.js'] },
    ...[['f', 'forward', 'Forward'], ['a', 'reply-all', 'Reply all'], ['m', 'mute', 'Mute or unmute the conversation'], ['mod+f', 'find', 'Find in conversation']]
        .map(([keys, id, label]) => ({ id: `mail.${id}`, keys, label, scope: 'Mail', hint: 'sheet', src: ['mail-reader.js', 'mail-reader-actions.js'] })),
    { id: 'mail.compose-send', keys: 'mod+enter', label: 'Send', scope: 'Mail', hint: 'tooltip', local: true, present: '.k-sheet [data-compose]', src: ['mail-compose-sheet.js'] },
    { id: 'mail.compose-snippets', keys: 'mod+shift+s', label: 'Snippets', scope: 'Mail', hint: 'tooltip', local: true, present: '.k-sheet [data-compose]', src: ['mail-compose-sheet.js'] },
    ...[['b', 'bold', 'Bold'], ['i', 'italic', 'Italic'], ['k', 'link', 'Add a link']]
        .map(([key, id, label]) => ({ id: `mail.compose-${id}`, keys: `mod+${key}`, label, scope: 'Mail message editor', hint: 'sheet', local: true, present: '[data-compose] [data-rich-body]:not([hidden])', src: ['mail-compose-rich.js'] })),
    { id: 'mail.markup-undo', keys: 'mod+z', label: 'Undo the last mark', scope: 'Mail attachment editor', hint: 'sheet', local: true, present: '[data-markup-sheet]', src: ['mail-markup.js'] },
    { id: 'mail.snippet-save', keys: 'mod+enter', label: 'Save the snippet', scope: 'Mail', hint: 'sheet', local: true, present: '[data-snips] [data-snip-text]', src: ['mail-snippets.js'] },
    { id: 'mail.signature-save', keys: 'mod+enter', label: 'Save the signature', scope: 'Mail', hint: 'sheet', local: true, present: '[data-sig-text]', src: ['mail-compose-signatures.js'] },
    { id: 'mail.words-read', keys: 'mod+enter', label: 'Read a rule in your words', scope: 'Mail', hint: 'sheet', local: true, present: '.k-sheet [data-words-text]', src: ['mail-reader.js'] },
    ...[['mod+a', 'all', 'Select all shown (up to 100)'], ['mod+shift+a', 'clear', 'Clear selection'], ['x', 'toggle', 'Toggle selection'], ['r', 'mark', 'Mark reviewed']]
        .map(([keys, id, label]) => ({ id: `money.review-${id}`, keys, label, scope: 'Money · focused transaction', hint: 'sheet', local: true, present: '#money-root .money-review-item', src: ['money-review.js'] })),
    { id: 'money.search', keys: '/', label: 'Search transactions', scope: 'Money', hint: 'sheet', local: true, present: '.money-v2 .app', src: ['money/app.js'] },
    { id: 'file.save', keys: 'mod+s', label: 'Save the file', scope: 'Files', hint: 'sheet', src: ['company-staff-files.js'] },
    { id: 'note.save', keys: 'mod+enter', label: 'Save the line', scope: 'What Jane knows', hint: 'sheet', local: true, present: '.mk-editor textarea', src: ['me-knows.js'] },
];
const byId = new Map(SHORTCUTS.map((s) => [s.id, s]));
export const shortcut = (id) => byId.get(id) || null;
export const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
const NAMES = { mac: { mod: '⌘', shift: '⇧', alt: '⌥', enter: '↵', esc: 'Esc' }, other: { mod: 'Ctrl', shift: 'Shift', alt: 'Alt', enter: 'Enter', esc: 'Esc' } };
export function capsFor(keys, mac = isMac()) {
    const names = NAMES[mac ? 'mac' : 'other'];
    if (keys === '+')
        return ['+'];
    return String(keys).split('+').map((k) => names[k] || (k.length === 1 ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1)));
}
const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function kbd(keys, mac = isMac()) {
    return `<kbd class="k-kbd-group">${capsFor(keys, mac).map((c) => `<kbd class="k-kbd">${escHtml(c)}</kbd>`).join('')}</kbd>`;
}
export function keyRows(ids, mac = isMac(), label = '') {
    const rows = String(ids || '').split(/\s+/).map(shortcut).filter(Boolean);
    return rows.map((s) => `<span class="k-tip-row"><span>${escHtml(rows.length === 1 && label || s.label)}</span>${kbd(s.keys, mac)}</span>`).join('');
}
export function matches(e, keys, mac = isMac()) {
    const parts = String(keys).split('+'), key = parts.at(-1), want = new Set(parts.slice(0, -1));
    const mod = mac ? e.metaKey : e.ctrlKey, other = mac ? e.ctrlKey : e.metaKey;
    if (mod !== want.has('mod') || other || !!e.altKey !== want.has('alt'))
        return false;
    if (keys === '+')
        return e.key === '+';
    if (key === '-')
        return e.key === '-' && !e.shiftKey;
    if (key.length === 1 && !/[a-z0-9]/i.test(key))
        return e.key === key;
    if (!!e.shiftKey !== want.has('shift'))
        return false;
    return key === 'enter' ? e.key === 'Enter' : key === 'esc' ? e.key === 'Escape' : String(e.key).toLowerCase() === key;
}
const typing = (el) => !!el?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
const visible = (el) => !!el && el.getClientRects().length > 0 && !el.closest('[hidden], [inert]');
const bound = [];
let rehint = () => { };
export function bind(id, run, { when } = {}) {
    if (!byId.has(id))
        throw new Error(`Shortcut ${id} is not declared in shortcuts.js`);
    const b = { id, run, when };
    bound.push(b);
    rehint();
    return () => { const i = bound.indexOf(b); if (i >= 0) {
        bound.splice(i, 1);
        rehint();
    } };
}
export function dispatch(e, mac = isMac()) {
    if (e.defaultPrevented || e.isComposing || e.keyCode === 229)
        return false;
    for (let i = bound.length - 1; i >= 0; i--) {
        const b = bound[i], s = byId.get(b.id);
        if (!matches(e, s.keys, mac))
            continue;
        if (typing(e.target) && !/mod\+|alt\+/.test(s.keys))
            continue;
        if (b.when && !b.when())
            continue;
        e.preventDefault();
        b.run(e);
        return true;
    }
    return false;
}
export function pageSearch(doc = document) {
    const all = [...doc.querySelectorAll('input[type="search"]')].filter(visible);
    const own = all.filter((i) => !i.closest('.k-launcher'));
    return own.find((i) => !i.closest('nav, aside, .ca-list, .k-sheet, [role="dialog"]')) || own[0] || null;
}
const SEARCH_KEYS = ['search.focus', 'mail.search'];
export function searchKey() {
    const owner = new Map();
    for (let i = bound.length - 1; i >= 0; i--) {
        const s = byId.get(bound[i].id);
        if (!owner.has(s.keys))
            owner.set(s.keys, s.id);
    }
    for (let i = bound.length - 1; i >= 0; i--) {
        const s = byId.get(bound[i].id);
        if (SEARCH_KEYS.includes(s.id) && owner.get(s.keys) === s.id)
            return s.keys;
    }
    return null;
}
function hintSearch() {
    const input = pageSearch(), keys = input && searchKey();
    document.querySelectorAll('.k-search-key[data-f]').forEach((k) => { if (k.previousElementSibling !== input || k.dataset.f !== keys)
        k.remove(); });
    if (!input || !keys || input.nextElementSibling?.matches('.k-search-key[data-f]'))
        return;
    const host = input.parentElement;
    if (getComputedStyle(host).position === 'static')
        host.classList.add('k-search-host');
    input.insertAdjacentHTML('afterend', `<span class="k-search-key" data-f="${keys}" aria-hidden="true">${kbd(keys)}</span>`);
}
export function sheetHtml(doc = document, mac = isMac()) {
    const live = new Map();
    for (let i = bound.length - 1; i >= 0; i--) {
        const b = bound[i], s = byId.get(b.id);
        if (!live.has(s.keys) && (!b.when || b.when()))
            live.set(s.keys, b.id);
    }
    const here = SHORTCUTS.filter((s) => s.local ? !s.present || !!doc.querySelector(s.present) : live.get(s.keys) === s.id);
    const groups = [...new Set(here.map((s) => s.scope))];
    const rows = (g) => here.filter((s) => s.scope === g).reduce((list, s) => {
        const row = list.find((r) => r.label === s.label);
        if (row)
            row.keys.push(s.keys);
        else
            list.push({ label: s.label, keys: [s.keys] });
        return list;
    }, []);
    const keys = (list) => list.length === 1 ? kbd(list[0], mac) : `<span class="k-kbd-group">${list.map((k) => kbd(k, mac)).join('<span class="k-faint">or</span>')}</span>`;
    return `<div class="k-keys-sheet">${groups.map((g) => `<section><h3 class="k-eyebrow">${escHtml(g)}</h3><ul class="k-ledger dense">${rows(g)
        .map((r) => `<li><span class="k-ledger-label">${escHtml(r.label)}</span>${keys(r.keys)}</li>`).join('')}</ul></section>`).join('')}
    <p class="k-faint">Keys work in the scope shown above. Single keys wait while you type.</p></div>`;
}
let open = null;
export async function showShortcuts() {
    if (open?.el.isConnected)
        return open.close();
    const { sheet } = await import('./ui.js');
    open = sheet('Keyboard shortcuts', sheetHtml());
    return open;
}
if (typeof document !== 'undefined' && document.documentElement?.dataset && !document.documentElement.dataset.keys) {
    document.documentElement.dataset.keys = '1';
    bind('search.focus', () => { const i = pageSearch(); i.focus(); i.select?.(); }, { when: () => !!pageSearch() });
    bind('help', showShortcuts);
    document.addEventListener('keydown', (e) => dispatch(e));
    let queued = 0;
    const later = () => { if (!queued)
        queued = requestAnimationFrame(() => { queued = 0; hintSearch(); }); };
    rehint = later;
    new MutationObserver(records => {
        if (records.some(record => [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType === 1 &&
            (node.matches('input[type="search"]') || node.querySelector('input[type="search"]')))))
            later();
    }).observe(document.body, { childList: true, subtree: true });
    later();
}
