const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICONS = {
    chevron: svg('<path d="m9 5 7 7-7 7"/>'),
    folder: svg('<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>'),
    doc: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
};
const counts = (a, d) => `<span class="ca-files-n"><b class="add">+${a}</b><b class="del">−${d}</b></span>`;
export function fileTree(list = []) {
    const root = { dirs: new Map(), files: [] };
    for (const f of list) {
        const parts = String(f.path).replace(/\\/g, '/').split('/').filter(Boolean);
        let node = root;
        for (const p of parts.slice(0, -1)) {
            if (!node.dirs.has(p))
                node.dirs.set(p, { dirs: new Map(), files: [] });
            node = node.dirs.get(p);
        }
        node.files.push({ ...f, name: parts.at(-1) || f.path });
    }
    const shape = (name, n) => {
        while (n.dirs.size === 1 && !n.files.length) {
            const [k, child] = [...n.dirs][0];
            name = `${name}/${k}`;
            n = child;
        }
        const dirs = [...n.dirs].map(([k, c]) => shape(k, c)).sort((a, b) => a.name.localeCompare(b.name));
        const files = [...n.files].sort((a, b) => a.name.localeCompare(b.name));
        const sum = (k) => dirs.reduce((s, d) => s + d[k], 0) + files.reduce((s, f) => s + f[k], 0);
        return { name, dirs, files, additions: sum('additions'), deletions: sum('deletions') };
    };
    const top = [...root.dirs].map(([k, c]) => shape(k, c)).sort((a, b) => a.name.localeCompare(b.name));
    return { dirs: top, files: [...root.files].sort((a, b) => a.name.localeCompare(b.name)) };
}
function branch({ dirs, files }, prefix = '') {
    return `<ul class="ca-files-tree">${dirs.map((d) => `<li><details data-file-folder="${esc(prefix + d.name)}"><summary>${ICONS.chevron}${ICONS.folder}<span class="ca-files-path">${esc(d.name)}</span>${counts(d.additions, d.deletions)}</summary>${branch(d, prefix + d.name + '/')}</details></li>`).join('')}${files.map((f) => `<li class="ca-files-file${f.kind === 'deleted' ? ' gone' : ''}">${ICONS.doc}<span class="ca-files-path">${esc(f.name)}</span>${counts(f.additions, f.deletions)}</li>`).join('')}</ul>`;
}
export function changedFilesHtml(files, key, { deferred = false } = {}) {
    if (!files?.count)
        return '';
    return `<details class="ca-files" data-id="${esc(key)}"><summary><span class="ca-files-title">${files.count} workspace file${files.count === 1 ? '' : 's'}</span>${counts(files.additions, files.deletions)}${ICONS.chevron}</summary><p class="ca-files-scope">Shared workspace changes recorded with this turn. These files may include other agents’ work.</p>${deferred ? '<div data-files-body data-k-own></div>' : branch(fileTree(files.list))}</details>`;
}
export function fillChangedFiles(details, files) {
    const body = details.querySelector('[data-files-body]');
    if (!details.open || !body || !files)
        return;
    const source = JSON.stringify(files.list || []);
    if (body._filesSource === source)
        return;
    const open = new Set([...body.querySelectorAll('details[open]')].map(n => n.dataset.fileFolder));
    const focus = body.contains(body.ownerDocument.activeElement) ? body.ownerDocument.activeElement.closest('details')?.dataset.fileFolder : null;
    body.innerHTML = branch(fileTree(files.list));
    body._filesSource = source;
    for (const folder of body.querySelectorAll('details')) {
        if (open.has(folder.dataset.fileFolder))
            folder.open = true;
        if (focus != null && focus === folder.dataset.fileFolder)
            folder.querySelector('summary')?.focus({ preventScroll: true });
    }
}
export function filesAfter(items) {
    const out = new Map();
    items.forEach((w, wi) => {
        if (w.kind !== 'work' || !w.files?.count)
            return;
        const from = Date.parse(w.at), to = w.end ? Date.parse(w.end) + 30e3 : Infinity;
        let at = wi;
        items.forEach((x, i) => { const t = Date.parse(x.at); if (x.kind === 'them' && t >= from && t <= to && i > at)
            at = i; });
        out.set(at, { files: w.files, key: `files:${w.id}` });
    });
    return out;
}
