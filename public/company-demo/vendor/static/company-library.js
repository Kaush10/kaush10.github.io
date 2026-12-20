import { preview } from '../../previews.js';
import { linkHref } from './internal-links.js';
import { api, libraryQueue, onLibraryQueue } from './api.js';
import { live, liveRefresh } from './live.js';
import { keepFile, dropFile } from './device-files.js';
import { esc, noteCards, sheet, toast, openViewer, ICONS } from './ui.js';
import { md } from './md.js';
import { navigate } from './router.js';
import { glyph } from './app-icons.js';
import { captureList } from './motion.js';
import { stableHTML } from './stable-html.js';
import { browseContext, saveBrowseContext, readingHref, readingBack, trackLibraryReading } from './library-reading.js';
import { glassSidebar } from './glass-sidebar.js';
import { retainRoom } from './retained-room.js';
import { LIBRARY_TYPES, libraryNavigation } from './library-navigation.js';
import { APPLE_PHOTO_ACCEPT, isPhotoFile, isApplePhoto } from './photo-types.js';
const OPENING = `<div data-loading role="status" aria-label="Opening" style="min-height:calc(100vh - 180px)"><span class="k-skeleton w60" style="height:28px;margin-bottom:24px"></span>${'<span class="k-skeleton"></span>'.repeat(5)}<span class="k-skeleton w60"></span>${'<span class="k-skeleton"></span>'.repeat(6)}</div>`;
const CATALOG_OPENING = `<div class="lb-opening" data-loading role="status" aria-label="Opening the Library"><div aria-hidden="true">
  <section class="k-sec" style="margin-top:var(--k-s3);"><h2><span class="k-skeleton" style="width:80px;height:27px"></span></h2></section>
  <div class="k-shelf">${'<div class="k-tile"><span class="k-tile-prev k-skeleton" style="height:auto"></span><span style="height:38px"><span class="k-skeleton w60"></span><span class="k-skeleton w40" style="margin-top:6px"></span></span></div>'.repeat(5)}</div>
  <section class="k-sec"><h2><span class="k-skeleton" style="width:90px;height:27px"></span></h2><span class="k-btn soft" style="visibility:hidden">New folder</span></section>
  <div class="k-folders">${'<div class="k-folder"><span class="k-folder-stack k-skeleton"></span><span class="k-skeleton w60" style="height:24px;margin-top:0"></span></div>'.repeat(12)}</div>
</div></div>`;
export const LIBRARY = '/library';
const memory = { cat: null, q: '', type: 'all', scroll: {}, from: null, navModes: {} };
let room = null;
const base = () => room?.base || LIBRARY;
const enc = (p) => p.split('/').map(encodeURIComponent).join('/');
const itemHref = (i) => `${base()}/${enc(i.path)}`;
const folderHref = (id) => (room?.id === id ? room.base : `${base()}/folder/${encodeURIComponent(id)}`);
const raw = path => preview(path.split('/').at(-1).split('.')[0]);
const day = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const sv = (d) => `<svg class="lb-g" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const GLYPH = {
    doc: sv('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 15.5h6M9 19h4"/>'),
    note: sv('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 2.5v3M15 2.5v3M9 10h6M9 13.5h6M9 17h3"/>'),
    memory: sv('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M18.5 16l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>'),
    data: sv('<path d="M9 4c-2 0-3 1-3 3v2.5c0 1-.8 2-2 2.5 1.2.5 2 1.5 2 2.5V17c0 2 1 3 3 3M15 4c2 0 3 1 3 3v2.5c0 1 .8 2 2 2.5-1.2.5-2 1.5-2 2.5V17c0 2-1 3-3 3"/>'),
    image: sv('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4.5 4 3.5 2.5-2 4.5 4"/>'),
    pdf: sv('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M8.5 17.5h7" stroke-width="2.4"/>'),
    link: sv('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
    folder: sv('<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>'),
    search: sv('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
    plus: sv('<path d="M12 5v14M5 12h14"/>'),
    pin: sv('<path d="M9 3h6l-1 6 4 4H6l4-4z"/><path d="M12 13v8"/>'),
    open: sv('<path d="M7 17 17 7M9 7h8v8"/>'),
    all: sv('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
};
const TYPE = { doc: 'Doc', note: 'Note', memory: 'Memory', data: 'Data', image: 'Picture', pdf: 'PDF', link: 'Link', folder: 'Folder' };
const CHIPS = LIBRARY_TYPES;
const NONE = { image: 'No pictures yet.', pdf: 'No PDFs yet.', link: 'No links yet.' };
const when = (iso) => { const d = (Date.now() - Date.parse(iso)) / 864e5; return d < 1 ? 'today' : d < 2 ? 'yesterday' : new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
const size = (b) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
let stylesReady;
function css() {
    if (stylesReady)
        return stylesReady;
    const existing = document.querySelector('link[data-library-css]');
    if (existing?.sheet)
        return stylesReady = Promise.resolve();
    const l = existing || document.createElement('link');
    stylesReady = new Promise(resolve => {
        l.addEventListener('load', resolve, { once: true });
        l.addEventListener('error', resolve, { once: true });
    });
    if (!existing) {
        l.rel = 'stylesheet';
        l.href = '/company-demo/vendor/static/company-library.css';
        l.dataset.libraryCss = '';
        document.head.append(l);
    }
    return stylesReady;
}
const pendingSrc = new Map();
function withPending(cat) {
    const rows = cat ? libraryQueue.rows() : [];
    if (!rows.length)
        return cat;
    const next = { ...cat, pins: [...cat.pins], folders: cat.folders.map(f => ({ ...f, items: [...f.items] })) };
    for (const row of rows) {
        const e = row.effect || {};
        if (e.kind === 'pin') {
            next.pins = next.pins.filter(i => i.path !== e.path);
            if (e.on && e.item)
                next.pins.unshift(e.item);
        }
        else if (e.kind === 'rename') {
            const f = next.folders.find(x => x.id === e.id);
            if (f)
                f.label = e.label;
        }
        else if (e.kind === 'add') {
            const f = next.folders.find(x => x.id === e.folder), path = `pending:${row.id}`;
            if (f && !f.items.some(i => i.path === path))
                f.items.unshift({ ...e.item, path, updated: new Date(row.at).toISOString(), pending: true, late: Date.now() - row.at > 2000, src: pendingSrc.get(row.body?.blob) });
        }
    }
    return next;
}
function keepChange(path, body, effect) {
    try {
        void libraryQueue.enqueue(path, body, effect).catch(() => { });
        return true;
    }
    catch {
        return false;
    }
}
const pendingLate = () => libraryQueue.rows().filter(r => Date.now() - r.at < 2000).map(r => 2050 - (Date.now() - r.at));
const mark = (text, q) => (q ? esc(text).replace(new RegExp(esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), (m) => `<mark>${m}</mark>`) : esc(text));
function peek(i, q) {
    const hist = i.status === 'historical' ? '<span class="k-tile-badge">History</span>' : '';
    if (i.type === 'image' && (!i.pending || i.src))
        return `<span class="k-tile-prev pic"><img src="${i.src || raw(i.path)}" alt="" decoding="async"></span>`;
    if (i.type === 'pdf' || i.type === 'link' || i.type === 'folder') {
        const line = i.type === 'pdf' ? (i.pages ? `${i.pages} page${i.pages === 1 ? '' : 's'}` : size(i.size)) : i.type === 'link' ? i.site || 'Link' : `${i.count} page${i.count === 1 ? '' : 's'}`;
        return `<span class="k-tile-prev glyph">${hist}<span>${GLYPH[i.type]}<small>${esc(line)}</small></span></span>`;
    }
    const text = i.snippet || i.preview || i.what;
    return `<span class="k-tile-prev"${i.snippet ? '' : ' aria-hidden="true"'}>${hist}<b>${esc(i.title)}</b><span>${mark(text, i.snippet ? q : '')}</span></span>`;
}
const metaOf = (i, inFolder) => (inFolder ? `${TYPE[i.type]} · ${when(i.updated)}` : `${i.folder?.label || TYPE[i.type]} · ${when(i.updated)}`);
const pendingTile = (i, inFolder) => `<span class="k-tile" aria-disabled="true">${peek(i, '')}
  <span class="k-tile-foot">${GLYPH[i.type]}<span><b>${esc(i.title)}</b><small>${esc(i.late ? 'Waiting for your PC' : metaOf(i, inFolder))}</small></span></span></span>`;
const tile = (i, { inFolder = true, q = '' } = {}) => i.pending ? pendingTile(i, inFolder) : `<a class="k-tile" href="${esc(readingHref(itemHref(i), q, globalThis.companyDemoLocation.pathname + globalThis.companyDemoLocation.search))}" data-link>${peek(i, q)}
  <span class="k-tile-foot">${GLYPH[i.type]}<span><b>${esc(i.title)}</b><small>${esc(metaOf(i, inFolder))}</small></span></span></a>`;
function folderBox(f) {
    const top = [...f.items].sort((x, y) => (y.type === 'image') - (x.type === 'image')).slice(0, 3).reverse();
    const inner = (i) => (i.type === 'image' && (!i.pending || i.src) ? `<img src="${i.src || raw(i.path)}" alt="" decoding="async">`
        : ['pdf', 'link', 'folder'].includes(i.type) ? `<b>${esc(i.title)}</b><span class="k-folder-kind">${GLYPH[i.type]}${esc(i.type === 'link' ? i.site || 'Link' : i.type === 'pdf' ? 'PDF' : `${i.count} pages`)}</span>`
            : `<b>${esc(i.title)}</b>${esc((i.preview || i.what || '').slice(0, 110))}`);
    const stack = top.length
        ? top.map((i) => `<span class="k-folder-peek" aria-hidden="true">${inner(i)}</span>`).join('')
        : `<span class="k-folder-peek empty">${GLYPH.plus}<span>Pictures, PDFs, links</span></span>`;
    return `<a class="k-folder${f.id === 'archive' ? ' quiet' : ''}" href="${folderHref(f.id)}" data-link>
    <span class="k-folder-stack n${Math.max(1, top.length)}">${stack}</span>
    <span class="k-folder-foot">${GLYPH[f.id === 'jane' ? 'memory' : 'folder']}<b>${esc(f.label)}</b><small>${f.items.length || ''}</small></span></a>`;
}
const chipsHtml = (on, types) => `<div class="k-filters lb-types" role="group" aria-label="Show only">${CHIPS.filter(([t]) => !types || t === 'all' || types.has(t)).map(([t, l]) => `<button type="button" class="k-filter" data-type="${t}" aria-pressed="${t === on}"><span class="k-chip lg">${t === 'all' ? '' : GLYPH[t]}${l}</span></button>`).join('')}</div>`;
const everything = (cat) => {
    const seen = new Map();
    for (const f of cat.folders)
        for (const i of f.items)
            if (!seen.has(i.path))
                seen.set(i.path, { ...i, folder: { id: f.id, label: f.label } });
    return [...seen.values()].sort((a, b) => b.updated.localeCompare(a.updated));
};
function homeHtml(cat) {
    const live = cat.folders.filter((f) => f.id !== 'archive');
    const archive = cat.folders.find((f) => f.id === 'archive');
    return `${cat.pins.length ? `<section class="k-sec"><h2>Pinned</h2></section><div class="k-shelf">${cat.pins.map((i) => tile(i)).join('')}</div>` : ''}
    <section class="k-sec"><h2>Folders</h2><button type="button" class="k-btn soft" data-new-folder>${GLYPH.plus}New folder</button></section>
    <div class="k-folders">${live.map(folderBox).join('')}${archive ? folderBox(archive) : ''}</div>`;
}
function typeHtml(cat, type) {
    const hits = everything(cat).filter((i) => i.type === type);
    if (!hits.length)
        return `<div class="lb-none"><p>${NONE[type] || 'Nothing here yet.'}</p><a class="k-btn ghost" href="${folderHref('saved')}" data-link>Add to Saved</a></div>`;
    return `<section class="k-sec"><h2>${esc(CHIPS.find(([t]) => t === type)[1])}</h2><small>${hits.length}</small></section><div class="k-tiles">${hits.map((i) => tile(i, { inFolder: false })).join('')}</div>`;
}
function resultsHtml(res, type) {
    const hits = res.hits.filter((i) => type === 'all' || i.type === type);
    if (!hits.length)
        return `<div class="lb-none"><p>Nothing in the Library matches “${esc(res.q)}”${type === 'all' ? '' : ' of that kind'}.</p></div>`;
    const more = res.total > res.hits.length ? ` of ${res.total}` : '';
    return `<section class="k-sec"><h2>${hits.length}${more} found</h2></section><div class="k-tiles">${hits.map((i) => tile(i, { inFolder: false, q: res.q })).join('')}</div>`;
}
const toBase64 = (file) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(new Error('Couldn’t read that file.'));
    r.readAsDataURL(file);
});
const fileType = file => isPhotoFile(file) ? 'image' : file.type === 'application/pdf' ? 'pdf' : 'note';
async function upload(folder, files, done) {
    const left = [];
    let kept = 0;
    for (const file of files) {
        const key = await keepFile(file).catch(() => null);
        if (key && keepChange('/api/library/add', { folder, name: file.name, blob: key }, { kind: 'add', folder, item: { title: file.name.replace(/\.[^.]+$/, ''), type: fileType(file) } })) {
            kept += 1;
            if (fileType(file) === 'image' && !isApplePhoto(file))
                pendingSrc.set(key, URL.createObjectURL(file));
        }
        else {
            if (key)
                void dropFile(key);
            left.push(file);
        }
    }
    if (kept) {
        toast(kept === 1 ? 'Added.' : `Added ${kept}.`);
        done();
    }
    if (left.length) {
        toast(left.length === 1 ? `${left[0].name} can’t be kept on this device, so it is sending now. Stay on this page until it’s added.`
            : `${left.length} files can’t be kept on this device, so they are sending now. Stay on this page until they’re added.`);
        return uploadNow(folder, left, done);
    }
}
async function uploadNow(folder, files, done) {
    let added = 0;
    for (const [n, file] of [...files].entries()) {
        if (files.length > 1)
            toast(`Adding ${n + 1} of ${files.length}…`);
        try {
            await api('POST', '/api/library/add', { folder, name: file.name, data: await toBase64(file) });
            added += 1;
        }
        catch (e) {
            toast(`${file.name}: ${e.message}`);
        }
    }
    if (added) {
        toast(added === 1 ? 'Added.' : `Added ${added}.`);
        done();
    }
}
function addSheet(folder, done) {
    const s = sheet('Add to this folder', `<div class="lb-addsheet">
    <button type="button" class="k-row wrap" data-pick>${GLYPH.image}<span class="k-row-main"><b class="k-row-title">Pictures, PDFs or notes</b><small class="k-row-sub">From this device. Up to 25 MB each.</small></span></button>
    <input type="file" multiple accept="image/png,image/jpeg,image/gif,image/webp,${APPLE_PHOTO_ACCEPT},application/pdf,.md,.txt" hidden data-files>
    <form class="lb-linkform" data-linkform><label class="k-search">${GLYPH.link}<input type="url" required placeholder="Paste a link" aria-label="Link" data-url inputmode="url" autocomplete="off"></label>
      <input class="k-input k-well" type="text" placeholder="Name (optional)" aria-label="Name" maxlength="120" data-title autocomplete="off">
      <button type="submit" class="k-btn primary">Save link</button></form></div>`);
    const files = s.el.querySelector('[data-files]');
    s.el.querySelector('[data-pick]').addEventListener('click', () => files.click());
    files.addEventListener('change', () => { if (files.files.length) {
        s.close();
        upload(folder, files.files, done);
    } });
    s.el.querySelector('[data-linkform]').addEventListener('submit', async (e) => {
        e.preventDefault();
        const url = s.el.querySelector('[data-url]').value, title = s.el.querySelector('[data-title]').value;
        let site = '';
        try {
            const u = new URL(url.trim());
            if (/^https?:$/.test(u.protocol))
                site = u.hostname.replace(/^www\./, '');
        }
        catch { }
        if (site && keepChange('/api/library/add', { folder, url, title }, { kind: 'add', folder, item: { title: title.trim() || site, type: 'link', site } })) {
            s.close();
            toast('Link saved.');
            done();
            return;
        }
        try {
            await api('POST', '/api/library/add', { folder, url, title });
            s.close();
            toast('Link saved.');
            done();
        }
        catch (err) {
            toast(err.message, { tone: 'bad' });
        }
    });
}
function newFolderSheet(go) {
    const s = sheet('New folder', `<form class="lb-linkform" data-newform><input class="k-input k-well" type="text" required maxlength="40" placeholder="Name" aria-label="Folder name" data-name autocomplete="off"><button type="submit" class="k-btn primary">Make folder</button></form>`);
    const name = s.el.querySelector('[data-name]');
    setTimeout(() => name.focus(), 50);
    s.el.querySelector('[data-newform]').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
            const f = await api('POST', '/api/library/folders', { label: name.value });
            s.close();
            memory.cat = null;
            go(folderHref(f.id));
        }
        catch (err) {
            toast(err.message, { tone: 'bad' });
        }
    });
}
function renameFolderSheet(folder, done) {
    const s = sheet('Rename folder', `<form class="lb-linkform" data-renameform><input class="k-input k-well" type="text" required maxlength="40" aria-label="Folder name" data-name value="${esc(folder.label)}" autocomplete="off"><div class="lb-binacts"><button type="button" class="k-btn soft" data-cancel>Cancel</button><button type="submit" class="k-btn primary lg">Save name</button></div></form>`);
    const name = s.el.querySelector('[data-name]'), form = s.el.querySelector('form'), save = form.querySelector('[type="submit"]');
    let saving = false;
    setTimeout(() => { if (name.isConnected) {
        name.focus();
        name.select();
    } }, 50);
    s.el.querySelector('[data-cancel]').addEventListener('click', s.close);
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (saving)
            return;
        saving = true;
        save.disabled = true;
        const label = name.value.trim();
        if (label && keepChange('/api/library/folders/rename', { id: folder.id, label: name.value }, { kind: 'rename', id: folder.id, label })) {
            s.close();
            done({ id: folder.id, label });
            toast('Folder renamed.');
            saving = false;
            save.disabled = false;
            return;
        }
        try {
            const changed = await api('POST', '/api/library/folders/rename', { id: folder.id, label: name.value });
            memory.cat = null;
            s.close();
            done(changed);
            toast('Folder renamed.');
        }
        catch (error) {
            toast(error.message, { tone: 'bad' });
        }
        finally {
            saving = false;
            save.disabled = false;
        }
    });
}
function binSheet(what, path, done) {
    const s = sheet('Remove', `<p class="lb-binwhat">${esc(what)} goes to the Recycle Bin on the PC. You can restore it from there.</p><div class="lb-binacts"><button type="button" class="k-btn ghost" data-close-bin>Keep it</button><button type="button" class="k-btn danger" data-bin>Move to Recycle Bin</button></div>`);
    s.el.querySelector('[data-close-bin]').addEventListener('click', s.close);
    const bin = s.el.querySelector('[data-bin]');
    bin.addEventListener('click', () => {
        if (bin.disabled)
            return;
        bin.disabled = true;
        api('POST', '/api/library/remove', { path })
            .then(() => { s.close(); memory.cat = null; toast('Moved to the Recycle Bin.'); done(); }, (err) => { bin.disabled = false; toast(err.message, { tone: 'bad' }); });
    });
}
function folderItems(f, type, own, found) {
    if (found) {
        const hits = found.hits.filter((i) => type === 'all' || i.type === type);
        return hits.length ? `<div class="k-tiles">${hits.map((i) => tile(i, { q: found.q })).join('')}</div>`
            : `<div class="lb-none"><p>Nothing here matches “${esc(found.q)}”${type === 'all' ? '' : ' of that kind'}.</p></div>`;
    }
    const items = f.items.filter((i) => type === 'all' || i.type === type);
    const empty = own
        ? `<button type="button" class="k-drop" data-add>${GLYPH.plus}<p><b>Add pictures, PDFs and links</b><br>Tap here, or drop files on this page.</p></button>`
        : '<div class="lb-none"><p>This folder is empty.</p></div>';
    return items.length ? `<div class="k-tiles"${own ? ' data-drop' : ''}>${items.map((i) => tile(i)).join('')}</div>` : empty;
}
function folderHtml(f, type, { dirOf, found, q = '', searchable = true } = {}) {
    const types = new Set(f.items.map((i) => i.type));
    const home = room?.id === f.id && !dirOf;
    const label = home ? room.title : f.label || f.title;
    const what = f.mine && !home && !['saved', 'jane'].includes(f.id) ? f.what : '';
    const own = f.mine && !dirOf;
    const back = dirOf ? [folderHref(dirOf.id), dirOf.label] : room ? room.back : [LIBRARY, 'Library'];
    const tile = `<span class="k-icon-tile lg">${GLYPH[f.id === 'jane' ? 'memory' : 'folder']}</span>`;
    const add = own ? `<button type="button" class="k-btn soft" data-add>${GLYPH.plus}Add</button>` : '';
    const manage = own && !['saved', 'jane'].includes(f.id) ? '<button type="button" class="k-btn ghost" data-manage-folder aria-label="Folder options">More</button>' : '';
    const head = `${room && home ? '' : `<a class="k-back ${room ? '' : 'page-back '}lb-back" href="${back[0]}" data-link>‹ ${esc(back[1])}</a>`}
    <header class="k-place-head">${tile}<div><h1 class="k-h1">${esc(label)}</h1></div><span class="lb-head-actions">${manage}${add}</span></header>
    ${what ? `<p class="k-muted k-place-what">${esc(what)}</p>` : ''}`;
    return `${head}
    ${f.id === 'archive' ? '<p class="lb-banner" role="note"><b>History, not instructions.</b> How the company used to work, kept for the record. Follow the current docs instead.</p>' : ''}
    ${searchable ? `<label class="k-search lb-search">${GLYPH.search}<input type="search" placeholder="${esc(home ? room.search : 'Search this folder')}" aria-label="${esc(home ? room.search : 'Search this folder')}" data-q value="${esc(q)}" autocomplete="off" enterkeyhint="search"></label>` : ''}
    ${types.size > 1 ? chipsHtml(type, types) : ''}
    <div data-items role="region" aria-live="polite" aria-label="${esc(label)}">${folderItems(f, type, own, found)}</div>`;
}
const notesHtml = (notes) => (notes.length ? noteCards(notes, 'The newest go into her prompt. Test runs are never read.')
    : '<div class="lb-none"><p>Nothing kept yet. Each night she reads the day’s talks with you and keeps a few lines.</p></div>');
const AREAS = {
    company: ['/apps/company/how', 'how', 'How it works', 'The company’s team and rules'],
    jane: ['/jane', 'jane', 'Jane', 'Talk to her'],
    kaushos: ['/', 'today', 'KaushOS', 'Home'],
    design: ['/ds/preview.html', 'apps', 'Design system', 'Every part, live'],
    motion: ['/me/motion', 'me', 'Motion lab', 'How things move'],
    'zzz-automation': ['/apps/zzz', 'zzz', 'ZZZ Station', 'Dailies and resources'],
    nikke: ['/apps/company/work/2026-10-19-stop-nikke-automation-and-suspend', 'work', 'NIKKE shelved', 'Saved work and shutdown status'],
    'pc-upkeep': ['/pc', 'pc', 'PC', 'Health, jobs and storage'],
    product: ['/apps/company/work', 'work', 'Work', 'What the team is building'],
    requests: ['/apps/company/work', 'work', 'Work', 'Every ticket'],
};
const NOTES = [[/preferences|taste/, ['/me/knows', 'me', 'What we know', 'About you']], [/zzz|onedragon/, AREAS['zzz-automation']], [/nikke|thor/, AREAS.nikke], [/outage|always-on|pc-|health|storage/, AREAS['pc-upkeep']], [/jane|voice/, AREAS.jane]];
export function goesTo(path, text = '') {
    const p = String(path || '');
    const out = [];
    const ticket = p.match(/^projects\/requests\/(\d{4}-\d{2}-\d{2}-[a-z0-9-]+)\.md$/)?.[1];
    if (ticket)
        out.push([`/apps/company/work/${ticket}`, 'work', 'This ticket', 'In Company › Work']);
    const staff = p.match(/^projects\/company\/memory\/(S\d+)(?:-history)?\.md$/)?.[1];
    if (staff)
        out.push([`/apps/company/${staff}`, 'people', 'Their chat', `${staff} in Company › Agents`]);
    const named = [...new Set([...String(text).matchAll(/projects[\\/]requests[\\/](\d{4}-\d{2}-\d{2}-[a-z0-9-]+)\.md/g)].map((m) => m[1]))];
    for (const id of named.filter((id) => id !== ticket).slice(0, 2))
        out.push([`/apps/company/work/${id}`, 'work', 'Its ticket', id.slice(11).replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase())]);
    if (/^roles\//.test(p))
        out.push(['/apps/company/people', 'people', 'Agents', 'Who works here']);
    if (/^tools\/kaushos\/design\//.test(p))
        out.push(AREAS.design);
    const area = p.match(/^projects\/([\w-]+)\//)?.[1];
    if (area && AREAS[area] && !ticket)
        out.push(AREAS[area]);
    if (/^notes\//.test(p)) {
        const hit = NOTES.find(([re]) => re.test(p.toLowerCase()));
        if (hit)
            out.push(hit[1]);
    }
    return out.filter((d, i) => out.findIndex((x) => x[0] === d[0]) === i).slice(0, 3);
}
const goesHtml = (path, text) => {
    const doors = goesTo(path, text);
    return doors.length ? `<nav class="k-doors lb-goes" aria-label="What this is about">${doors.map(([href, icon, name]) => `<a href="${href}"${href.startsWith('/ds/') ? '' : ' data-link'}><span class="k-icon-tile sm">${glyph(icon)}</span><b>${esc(name)}</b></a>`).join('')}</nav>` : '';
};
function where(cat, path) {
    const holds = (f) => f.items.some((i) => i.path === path);
    const from = cat.folders.find((f) => f.id === memory.from && holds(f));
    if (from)
        return { id: from.id, label: from.label, item: from.items.find((i) => i.path === path) };
    const f = cat.folders.find((x) => x.id !== 'jane' && holds(x)) || cat.folders.find(holds);
    if (f)
        return { id: f.id, label: f.label, item: f.items.find((i) => i.path === path) };
    const parent = path.split('/').slice(0, -1).join('/');
    const dir = cat.folders.flatMap((x) => x.items.map((i) => ({ x, i }))).find(({ i }) => i.path === parent);
    return dir ? { id: dir.x.id, label: dir.i.title, dir: dir.i } : null;
}
function readerMarkdown(text, title) {
    const template = document.createElement('template');
    template.innerHTML = md(text);
    const first = template.content.firstElementChild?.firstElementChild;
    const label = value => String(value || '').replace(/\s+/g, ' ').trim();
    if (first?.matches('h2,h3,h4') && label(first.textContent) === label(title))
        first.remove();
    return template.innerHTML;
}
function readerHtml(d, at, pinned) {
    const hist = (at?.item || d).status === 'historical';
    const searchBack = readingBack(globalThis.companyDemoLocation.search, base());
    const back = searchBack || (at?.dir ? `${base()}/${enc(at.dir.path)}` : at ? folderHref(at.id) : base());
    const what = at?.item?.what || d.what;
    const title = at?.item?.title || d.title;
    const body = d.type === 'image' ? `<button type="button" class="lb-image" data-view-img><img src="${raw(d.path)}" alt="${esc(d.title)}"></button>`
        : d.type === 'pdf' ? `<div class="lb-file">${GLYPH.pdf}<p><b>${esc(d.title)}</b><br>${d.pages ? `${d.pages} pages · ` : ''}${size(d.size)}</p><a class="k-btn primary" href="${raw(d.path)}" target="_blank" rel="noopener">Open PDF</a></div>`
            : d.type === 'link' ? `<div class="lb-file">${GLYPH.link}<p><b>${esc(d.site || 'Link')}</b><br><span class="lb-url">${esc(d.url || '')}</span></p>${d.url ? `<a class="k-btn primary" href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">Open ${GLYPH.open}</a>` : ''}</div>`
                : d.notes ? notesHtml(d.notes)
                    : d.type === 'data' ? `<pre class="lb-code"><code>${esc(d.text)}</code></pre>`
                        : `<article class="k-prose k-reader">${readerMarkdown(d.text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, ''), title)}</article>`;
    return `<a class="k-back lb-back" href="${esc(back)}" data-link>‹ ${esc(searchBack ? 'Search results' : (room?.id === at?.id && room.title) || at?.label || 'Library')}</a>
    <header class="k-reader-head"><p class="k-reader-eyebrow">${GLYPH[d.type]}${esc(TYPE[d.type])}${at ? ` · ${esc(at.label)}` : ''}</p>
      <h1 class="k-h1">${esc(title)}</h1>${what ? `<p class="k-muted">${esc(what)}</p>` : ''}
      <div class="k-reader-acts"><button type="button" class="k-btn outline" data-pin aria-pressed="${pinned}">${GLYPH.pin}<span>${pinned ? 'Pinned' : 'Pin'}</span></button>
        ${d.mine ? `<button type="button" class="k-btn outline" data-remove="${esc(d.path)}">Remove</button>` : ''}
        <span class="lb-path">Changed ${esc(day(d.updated))}</span></div>
      ${d.mine ? '' : goesHtml(d.path, d.text)}</header>
    ${hist ? '<p class="lb-banner" role="note"><b>History, not instructions.</b> How the company used to work, kept for the record. Follow the current docs instead.</p>' : ''}
    ${['doc', 'note', 'memory', 'data'].includes(d.type) ? `<nav class="k-reader-find" data-reader-find hidden aria-label="Matches in this document">
      <span class="k-reader-query" data-reader-query></span><span class="k-reader-count" data-reader-count role="status" aria-live="polite" aria-atomic="true"></span>
      <button type="button" class="k-icon-btn" data-reader-step="-1" aria-label="Previous match">${ICONS.chevronDown}</button>
      <button type="button" class="k-icon-btn" data-reader-step="1" aria-label="Next match">${ICONS.chevronDown}</button></nav>` : ''}${body}`;
}
export function mountLibrary(root, [path] = [], inRoom = null) {
    const styles = css();
    room = inRoom;
    if (room)
        memory.from = room.id;
    let gone = false;
    path = path ? decodeURIComponent(path).replace(/\/+$/, '') : '';
    const folderId = path.match(/^folder\/([\w-]+)$/)?.[1];
    const key = globalThis.companyDemoLocation.pathname;
    const scroller = root.closest('.ca-context') || root.closest('.ph-scroll') || root.closest('.desk-frame') || document.scrollingElement;
    const page = room ? 'lb' : 'section-page k-view push lb';
    const go = (href) => navigate(href);
    let side = null, navCat = null, retained = null;
    const navHome = room?.base || LIBRARY;
    const navState = { room, folderId, type: 'all', q: '', mode: memory.navModes[navHome] || (room ? 'kinds' : 'folders') };
    const frame = (body, { home = false, reading = false } = {}) => `<div class="${page} lb-layout${home ? ' lb-home' : ''}" style="max-width:var(--lb-frame-max,1360px);box-sizing:border-box"><div class="lb-nav" hidden><aside class="k-side" aria-label="Library navigation"><div class="k-side-pane"><div class="k-side-head"><div class="k-seg well" role="group" aria-label="Browse by"><button type="button" data-nav-mode="folders" aria-pressed="${navState.mode === 'folders'}">Folders</button><button type="button" data-nav-mode="kinds" aria-pressed="${navState.mode === 'kinds'}">Kinds</button></div><form class="k-side-bar" data-library-search><label class="k-search">${GLYPH.search}<input type="search" data-side-q placeholder="Search" aria-label="${room ? esc(room.search) : folderId ? 'Search this folder' : 'Search the Library'}" autocomplete="off" enterkeyhint="search"></label></form></div><div class="k-side-list" data-library-navigation></div></div></aside></div><div class="lb-main${reading ? ' lb-reading' : ''}">${body}</div></div>`;
    const syncQuery = value => root.querySelectorAll('[data-q],[data-side-q]').forEach(input => { if (input.value !== value)
        input.value = value; });
    const showFrame = (body, { home = false, reading = false } = {}) => {
        retained = retainRoom(root, `library:${navHome}`, () => {
            root.innerHTML = frame('', { home, reading });
            return { element: root.firstElementChild, main: root.querySelector('.lb-main'), side: null, destroy() { this.side?.destroy(); } };
        });
        side = retained.side;
        retained.element.classList.toggle('lb-home', home);
        retained.element.classList.remove('lb-directory');
        retained.main.classList.toggle('lb-reading', reading);
        retained.main.innerHTML = body;
        const search = root.querySelector('[data-side-q]');
        if (search) {
            search.setAttribute('aria-label', room?.search || (folderId ? 'Search this folder' : 'Search the Library'));
        }
    };
    const drawSide = (cat, update = {}) => {
        if (!cat || gone)
            return;
        navCat = cat = withPending(cat);
        Object.assign(navState, update);
        const nav = root.querySelector('.lb-nav'), list = root.querySelector('[data-library-navigation]');
        if (!nav || !list)
            return;
        nav.hidden = false;
        side ||= glassSidebar(list, { item: 'li[data-place]', itemKey: li => li.dataset.place, row: 'a.k-side-row', parts: ['.lb-g', '.k-row-main', '.k-faint'] });
        retained.side = side;
        const model = libraryNavigation(cat, navState);
        side.change(() => { stableHTML(list, `<ul class="k-list">${model.rows.map(row => `<li data-place="${esc(row.key)}" data-key="${esc(row.key)}"><a class="k-side-row compact" href="${esc(row.href)}" data-link${row.key === model.selected ? ' aria-current="page"' : ''}>${GLYPH[row.icon] || GLYPH.folder}<span class="k-row-main lb-nav-label">${esc(row.label)}</span>${row.count === undefined ? '' : `<small class="k-faint">${row.count}</small>`}</a></li>`).join('')}</ul>`); }, { glide: false });
        side.select(model.selected);
        root.querySelectorAll('[data-nav-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.navMode === navState.mode)));
        syncQuery(navState.q);
    };
    const navClick = e => { const button = e.target.closest('[data-nav-mode]'); if (!button)
        return; navState.mode = memory.navModes[navHome] = button.dataset.navMode; if (navCat)
        drawSide(navCat); };
    const navSubmit = e => { if (!e.target.matches('[data-library-search]'))
        return; e.preventDefault(); if (path && !folderId)
        go(`${room?.base || LIBRARY}?${new URLSearchParams({ q: e.target.querySelector('input').value, type: 'all' })}`); };
    root.addEventListener('click', navClick);
    root.addEventListener('submit', navSubmit);
    const removeListeners = [];
    const on = (event, handler) => { root.addEventListener(event, handler); removeListeners.push(() => root.removeEventListener(event, handler)); };
    const stopNav = () => { retained?.release(); root.removeEventListener('click', navClick); root.removeEventListener('submit', navSubmit); for (const remove of removeListeners)
        remove(); };
    const getCat = (fresh) => Promise.all([styles, memory.cat && !fresh ? Promise.resolve(memory.cat) : api('GET', '/api/library', undefined, { awaitFresh: !!fresh, timeoutMs: 5000 }).then((c) => (memory.cat = c))]).then(([, cat]) => withPending(cat));
    const whenSettled = redraw => {
        let late = null;
        const reread = () => { if (!gone) {
            memory.cat = null;
            redraw(false);
        } };
        removeListeners.push(liveRefresh(reread, path => path.split('?')[0] === '/api/library'), live.on('open', reread));
        const soon = () => { const wait = pendingLate(); if (wait.length && !late)
            late = setTimeout(() => { late = null; if (!gone) {
                redraw(false);
                soon();
            } }, Math.max(0, Math.min(...wait))); };
        removeListeners.push(onLibraryQueue(e => { if (gone)
            return; if (e.acknowledged || e.refused) {
            memory.cat = null;
            redraw(true);
        }
        else
            redraw(false); soon(); }), () => clearTimeout(late));
        soon();
    };
    const restore = () => requestAnimationFrame(() => { if (!gone)
        scroller.scrollTop = memory.scroll[key] || 0; });
    const fail = (e) => { if (!gone) {
        const target = retained?.main || root;
        target.innerHTML = `<div class="${retained ? '' : page}"><p class="k-notice bad" role="alert"><span>${esc(e.message || 'The Library couldn’t load.')}</span><a class="k-btn" href="${base()}" data-link>Back to ${esc(room?.title || 'the Library')}</a></p></div>`;
    } };
    if (!path) {
        const saved = browseContext(key, globalThis.companyDemoLocation.search);
        memory.q = saved.q;
        memory.type = CHIPS.some(([t]) => t === saved.type) ? saved.type : 'all';
        memory.scroll[key] = saved.top;
        const keepBrowse = (url = false) => saveBrowseContext(key, { q: memory.q, type: memory.type, top: scroller.scrollTop }, { url });
        showFrame(`<header class="k-largetitle"><h1>Library</h1></header>
      <label class="k-search lb-search">${GLYPH.search}<input type="search" placeholder="Search everything" aria-label="Search the Library" data-q autocomplete="off" enterkeyhint="search"></label>
      ${chipsHtml(memory.type)}<div data-content role="region" aria-live="polite" aria-label="Library">${CATALOG_OPENING}</div>`, { home: true });
        const content = root.querySelector('[data-content]');
        const q = root.querySelector('[data-q]');
        q.value = memory.q;
        let seq = 0, timer = 0, last = null;
        const moves = () => captureList(content, { selector: '[href], [data-href]', key: (n) => linkHref(n) });
        const draw = async (settle = () => { }) => {
            const n = ++seq;
            try {
                const cat = await getCat();
                if (gone || n !== seq)
                    return;
                drawSide(cat, { type: memory.type, q: memory.q });
                const needle = memory.q.trim();
                if (needle.length >= 2) {
                    const result = last?.q === needle.toLowerCase() ? last : await api('GET', `/api/library/search?q=${encodeURIComponent(needle)}`);
                    if (gone || n !== seq)
                        return;
                    last = result;
                    stableHTML(content, resultsHtml(last, memory.type));
                }
                else
                    stableHTML(content, memory.type === 'all' ? homeHtml(cat) : typeHtml(cat, memory.type));
                settle();
            }
            catch (error) {
                if (!gone && n === seq)
                    throw error;
            }
        };
        on('input', e => { if (!e.target.matches('[data-q],[data-side-q]'))
            return; ++seq; memory.q = e.target.value; syncQuery(memory.q); if (navCat)
            drawSide(navCat, { type: memory.type, q: memory.q }); keepBrowse(true); clearTimeout(timer); timer = setTimeout(() => draw().catch(fail), memory.q.trim().length >= 2 ? 160 : 0); });
        on('click', (e) => {
            const chip = e.target.closest('[data-type]');
            if (chip) {
                memory.type = chip.dataset.type;
                keepBrowse(true);
                root.querySelectorAll('[data-type]').forEach((b) => b.setAttribute('aria-pressed', String(b === chip)));
                draw(moves()).catch(fail);
            }
            if (e.target.closest('[data-new-folder]'))
                newFolderSheet(go);
            if (e.target.closest('.k-folder'))
                memory.from = null;
        });
        draw().then(restore, fail);
        getCat(true).then(() => { if (!gone && !memory.q.trim())
            draw(); }).catch(() => { });
        whenSettled(fresh => (fresh ? getCat(true) : Promise.resolve()).then(() => draw()).catch(fail));
        const hide = () => keepBrowse();
        window.addEventListener('pagehide', hide);
        return () => { keepBrowse(); window.removeEventListener('pagehide', hide); gone = true; clearTimeout(timer); memory.scroll[key] = scroller.scrollTop; stopNav(); };
    }
    const pendingFolder = folderId && memory.cat?.folders.find(f => f.id === folderId);
    const pendingTitle = pendingFolder?.label || pendingFolder?.title || (folderId ? folderId : path.split('/').at(-1)?.replace(/\.md$/, ''));
    const pendingHead = folderId ? `<a class="k-back page-back lb-back" href="${base()}" data-link>‹ Library</a><header class="k-largetitle"><h1>${esc(pendingTitle)}</h1></header>`
        : `<a class="k-back lb-back" href="${base()}" data-link>‹ Library</a><header class="k-reader-head"><p class="k-reader-eyebrow">Opening document</p><h1 class="k-h1">${esc(pendingTitle)}</h1></header>`;
    showFrame(`<div data-content>${pendingHead}<div data-library-opening></div></div>`, { reading: !folderId });
    const content = root.querySelector('[data-content]');
    setTimeout(() => { const opening = content.querySelector('[data-library-opening]'); if (content.isConnected && opening)
        opening.innerHTML = OPENING; }, 400);
    let type = 'all';
    if (folderId) {
        memory.from = folderId;
        const saved = browseContext(key, globalThis.companyDemoLocation.search);
        let f = null, q = saved.q, found = null, seq = 0, timer = 0;
        type = CHIPS.some(([t]) => t === saved.type) ? saved.type : 'all';
        memory.scroll[key] = saved.top;
        const keepBrowse = (url = false) => saveBrowseContext(key, { q, type, top: scroller.scrollTop }, { url });
        const draw = (settle = () => { }) => { stableHTML(content, folderHtml(f, type, { found, q })); drawSide(memory.cat || navCat, { type, q }); settle(); };
        const find = async () => {
            if (!f)
                return;
            const n = ++seq, needle = q.trim();
            try {
                const res = needle.length >= 2 ? await api('GET', `/api/library/search?q=${encodeURIComponent(needle)}&in=${encodeURIComponent(folderId)}`) : null;
                if (gone || n !== seq)
                    return;
                found = res;
                content.querySelector('[data-items]').innerHTML = folderItems(f, type, f.mine, found);
            }
            catch (error) {
                if (!gone && n === seq)
                    throw error;
            }
        };
        on('input', (e) => {
            if (!e.target.matches('[data-q],[data-side-q]'))
                return;
            ++seq;
            q = e.target.value;
            syncQuery(q);
            drawSide(memory.cat || navCat, { type, q });
            keepBrowse(true);
            clearTimeout(timer);
            timer = setTimeout(() => find().catch(fail), q.trim().length >= 2 ? 160 : 0);
        });
        const load = (fresh) => getCat(fresh).then((cat) => {
            f = cat.folders.find((x) => x.id === folderId);
            if (!f)
                throw new Error('There’s no folder like that in the Library.');
            if (!gone) {
                draw();
                if (q.trim().length >= 2)
                    return find();
            }
        });
        const reload = () => load(true).catch(fail);
        load(false).then(restore, fail);
        whenSettled(fresh => load(fresh).catch(fail));
        content.addEventListener('click', (e) => {
            const chip = e.target.closest('[data-type]');
            if (chip) {
                type = chip.dataset.type;
                keepBrowse(true);
                draw(captureList(content, { selector: '[href], [data-href]', key: (n) => linkHref(n) }));
            }
            if (e.target.closest('[data-add]'))
                addSheet(folderId, reload);
            if (e.target.closest('[data-manage-folder]')) {
                const options = sheet('Folder options', `<div class="k-list"><button type="button" class="k-row" data-rename>Rename folder</button><button type="button" class="k-row" data-remove-folder>Remove this folder</button></div>`);
                options.el.querySelector('[data-rename]').addEventListener('click', () => { options.close(); renameFolderSheet(f, changed => { if (gone)
                    return; const top = scroller.scrollTop; f = { ...f, label: changed.label }; const stored = navCat?.folders.find(x => x.id === f.id); if (stored)
                    stored.label = changed.label; draw(); scroller.scrollTop = top; keepBrowse(); }); });
                options.el.querySelector('[data-remove-folder]').addEventListener('click', () => { options.close(); binSheet(`“${f.label}” and everything in it`, `library/${f.id}`, () => go(LIBRARY)); });
            }
            if (e.target.closest('[data-rename]'))
                renameFolderSheet(f, changed => {
                    if (gone)
                        return;
                    const top = scroller.scrollTop;
                    f = { ...f, label: changed.label };
                    draw();
                    scroller.scrollTop = top;
                    keepBrowse();
                });
            const rm = e.target.closest('[data-remove]');
            if (rm)
                binSheet(`“${f.label}” and everything in it`, rm.dataset.remove, () => go(LIBRARY));
        });
        const over = (e) => { if (f?.mine && e.dataTransfer?.types?.includes('Files')) {
            e.preventDefault();
            content.classList.add('k-dropping');
        } };
        const leave = (e) => { if (!content.contains(e.relatedTarget))
            content.classList.remove('k-dropping'); };
        const drop = (e) => { if (!f?.mine)
            return; e.preventDefault(); content.classList.remove('k-dropping'); if (e.dataTransfer.files.length)
            upload(folderId, e.dataTransfer.files, reload); };
        content.addEventListener('dragover', over);
        content.addEventListener('dragleave', leave);
        content.addEventListener('drop', drop);
        const hide = () => keepBrowse();
        window.addEventListener('pagehide', hide);
        return () => { keepBrowse(); window.removeEventListener('pagehide', hide); gone = true; clearTimeout(timer); memory.scroll[key] = scroller.scrollTop; stopNav(); };
    }
    let stopReading = null;
    Promise.all([getCat(), api('GET', `/api/library/file?p=${encodeURIComponent(path)}`)
            .catch((e) => (/\.md$/.test(path) ? api('GET', `/api/system/file?p=${encodeURIComponent(path)}`).then((d) => ({ ...d, path, type: 'doc', title: path.split('/').pop().replace(/\.md$/, ''), updated: d.modified || new Date().toISOString(), what: 'Outside the shelves.' })) : Promise.reject(e)))])
        .then(([cat, d]) => {
        if (gone)
            return;
        const at = where(cat, path);
        drawSide(cat, { folderId: at?.id || room?.id || null, q: new URLSearchParams(globalThis.companyDemoLocation.search).get('q') || '' });
        if (d.folder) {
            root.querySelector('.lb-layout').classList.add('lb-directory');
            let shown = 'all';
            const draw = () => { content.innerHTML = folderHtml({ ...d, title: at?.item?.title || d.title, what: at?.item?.what || d.what }, shown, { dirOf: at && { id: at.id, label: at.label }, searchable: false }); };
            draw();
            content.addEventListener('click', (e) => { const chip = e.target.closest('[data-type]'); if (chip) {
                shown = chip.dataset.type;
                draw();
            } });
            restore();
            return;
        }
        let pinned = cat.pins.some((i) => i.path === path);
        removeListeners.push(onLibraryQueue(e => {
            const r = e.acknowledged || e.refused;
            if (!r || gone)
                return;
            memory.cat = null;
            if (e.refused && r.effect?.kind === 'pin' && r.effect.path === path) {
                pinned = !r.effect.on;
                const b = content.querySelector('[data-pin]');
                if (b) {
                    b.setAttribute('aria-pressed', String(pinned));
                    b.querySelector('span').textContent = pinned ? 'Pinned' : 'Pin';
                }
            }
        }));
        content.innerHTML = readerHtml(d, at, pinned);
        const body = content.querySelector('.k-reader, .lb-code, .k-notes, .lb-image, .lb-file');
        if (body)
            stopReading = trackLibraryReading(body, scroller, { path, query: new URLSearchParams(globalThis.companyDemoLocation.search).get('q') || '', controls: content.querySelector('[data-reader-find]') });
        content.addEventListener('click', (e) => {
            if (e.target.closest('[data-view-img]'))
                openViewer([{ src: raw(d.path), alt: d.title }]);
            const pin = e.target.closest('[data-pin]');
            if (pin) {
                const show = on => { pinned = on; pin.setAttribute('aria-pressed', String(on)); pin.querySelector('span').textContent = on ? 'Pinned' : 'Pin'; };
                const on = !pinned, item = { path: d.path, title: d.title, type: d.type, updated: d.updated, preview: d.preview, status: d.status, folder: at ? { id: at.id, label: at.label } : d.folder };
                if (keepChange('/api/library/pin', { path, on }, { kind: 'pin', path, on, item }))
                    show(on);
                else
                    api('POST', '/api/library/pin', { path, on }).then(() => { memory.cat = null; show(on); }, (err) => toast(err.message, { tone: 'bad' }));
            }
            const rm = e.target.closest('[data-remove]');
            if (rm)
                binSheet(`“${d.title}”`, d.path, () => go(at ? folderHref(at.id) : base()));
        });
    })
        .catch(fail);
    return () => { stopReading?.(); gone = true; stopNav(); };
}
export const mountLibraryFolder = (root, id) => mountLibrary(root, [`folder/${id}`]);
export const mountLibraryRoom = (root, room, path = '') => mountLibrary(root, [path || `folder/${room.id}`], room);
export const mountLibraryApp = (root, params) => mountLibrary(root, params);
