import { api } from './api.js';
import { bind } from './shortcuts.js';
import { esc, fmtDay, fmtTime } from './ui.js';
import { md } from './md.js';
const LABEL = { memory: 'Memory', briefing: 'Role briefing', startup: 'Startup' };
const ABOUT = {
    memory: 'Their own notes, read at the start of every task. They keep it short; older detail moves to their history.',
    briefing: 'What their role tells them to do. Generated from the role, so it changes with the role, not here.',
    startup: 'Who they are when a new thread starts: name, area and how they work. Generated from the agent list.',
};
const bytes = (s) => new TextEncoder().encode(s).length;
const kb = (n) => `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
const when = (iso) => (iso ? `${fmtDay(iso)} ${fmtTime(iso)}` : '');
const drafts = new Map();
function budgetHtml(used, budget) {
    const pct = Math.min(100, (used / budget) * 100), state = used > budget ? 'bad' : '';
    return `<div class="cf-budget${state ? ` ${state}` : ''}" data-cf-budget><span class="cf-budget-bar"><i style="width:${pct.toFixed(1)}%"></i></span><span class="cf-budget-n"><b>${kb(used)}</b> of ${kb(budget)}</span></div>`;
}
export function filesHtml(files, { key = 'memory', editing = null, status = '', busy = false } = {}) {
    const f = files.find((x) => x.key === key) || files[0];
    const seg = `<div class="k-seg cf-seg" role="group" aria-label="Their files">${files.map((x) => `<button type="button" data-cf-file="${esc(x.key)}" aria-pressed="${x.key === f.key}">${esc(LABEL[x.key] || x.label)}</button>`).join('')}</div>`;
    const meta = `<p class="cf-meta"><span>${esc(ABOUT[f.key] || '')}</span>${f.updated ? `<span class="k-faint">${f.key === 'memory' ? 'Updated' : 'Source changed'} ${esc(when(f.updated))}</span>` : ''}</p>`;
    const path = `<p class="cf-path"><code>${esc(f.path)}</code></p>`;
    let body;
    if (f.key === 'memory' && editing != null) {
        body = `<form class="cf-editor" data-cf-editor><textarea class="k-input cf-text" aria-label="${esc(LABEL.memory)}" spellcheck="true"${busy ? ' disabled' : ''}>${esc(editing)}</textarea>
      ${budgetHtml(bytes(editing), f.budget)}
      <div class="cf-actions"><button type="button" class="k-btn ghost" data-cf-cancel${busy ? ' disabled' : ''}>Cancel</button><button type="submit" class="k-btn primary"${busy || bytes(editing) > f.budget || !editing.trim() ? ' disabled' : ''}>${busy ? 'Saving…' : 'Save'}</button></div></form>`;
    }
    else {
        const text = f.text?.trim() ? md(f.text) : `<p class="k-muted">${f.missing ? 'They haven’t written a memory page yet.' : 'This file is empty.'}</p>`;
        const edit = f.editable ? `<div class="cf-actions">${budgetHtml(f.bytes ?? bytes(f.text || ''), f.budget)}<button type="button" class="k-btn soft" data-cf-edit>Edit</button></div>` : '';
        body = `${edit}<div class="cf-read">${text}</div>`;
    }
    return `<div class="cf" data-cf="${esc(f.key)}">${seg}${meta}${path}<p class="cf-status" role="status" aria-live="polite">${esc(status)}</p>${body}</div>`;
}
const SKEL = `<div class="cf" data-loading aria-hidden="true"><span class="k-skel-card" style="--h:38px;--w:18em"></span><i class="k-skel-t" style="--w:20em"></i>${[16, 22, 19, 12, 21].map((w) => `<i class="k-skel-t" style="--w:${w}em"></i>`).join('')}</div>`;
export function mountFiles(root, { id, key = 'memory', onSaved } = {}) {
    let files = null, editing = drafts.get(id) ?? null, status = '', busy = false, gone = false;
    const draw = () => {
        if (gone)
            return;
        const ta = root.querySelector('.cf-text'), at = ta ? [ta.selectionStart, ta.selectionEnd, ta.scrollTop] : null;
        root.innerHTML = files ? filesHtml(files, { key, editing, status, busy }) : status ? `<p class="k-muted">${esc(status)}</p>` : SKEL;
        const next = root.querySelector('.cf-text');
        if (next && at) {
            next.setSelectionRange(at[0], at[1]);
            next.scrollTop = at[2];
            next.focus({ preventScroll: true });
        }
    };
    const load = async () => {
        try {
            files = await api('GET', `/api/company/people/${encodeURIComponent(id)}/files`);
            status = '';
        }
        catch (e) {
            status = e.message || 'Their files couldn’t load.';
        }
        draw();
    };
    const memory = () => files?.find((x) => x.key === 'memory');
    const save = async () => {
        const m = memory();
        if (!m || busy || editing == null)
            return;
        busy = true;
        status = '';
        draw();
        try {
            const next = await api('PUT', `/api/company/people/${encodeURIComponent(id)}/files/memory`, { text: editing, revision: m.revision });
            files = files.map((x) => (x.key === 'memory' ? next : x));
            editing = null;
            drafts.delete(id);
            status = 'Saved. They read it from their next task; the old page is in their history.';
            onSaved?.();
        }
        catch (e) {
            status = e.status === 409 ? 'They changed their memory meanwhile. Your draft is kept: copy what you need, then Cancel to read their new page.'
                : e.status === 403 ? 'Only Kaush can edit an agent’s memory.' : e.message || 'It couldn’t be saved. Your draft is kept; try again.';
        }
        busy = false;
        draw();
    };
    const click = (e) => {
        const b = e.target.closest('button');
        if (!b || busy)
            return;
        if (b.dataset.cfFile) {
            key = b.dataset.cfFile;
            status = '';
            draw();
            return;
        }
        if (b.hasAttribute('data-cf-edit')) {
            editing = drafts.get(id) ?? memory()?.text ?? '';
            status = '';
            draw();
            root.querySelector('.cf-text')?.focus();
            return;
        }
        if (b.hasAttribute('data-cf-cancel')) {
            editing = null;
            drafts.delete(id);
            status = '';
            load();
        }
    };
    const input = (e) => {
        if (!e.target.matches('.cf-text'))
            return;
        editing = e.target.value;
        drafts.set(id, editing);
        const m = memory(), n = bytes(editing), meter = root.querySelector('[data-cf-budget]');
        if (meter)
            meter.outerHTML = budgetHtml(n, m.budget);
        const ok = root.querySelector('[data-cf-editor] [type=submit]');
        if (ok)
            ok.disabled = n > m.budget || !editing.trim();
    };
    const submit = (e) => { if (e.target.matches('[data-cf-editor]')) {
        e.preventDefault();
        save();
    } };
    const unkey = bind('file.save', () => save(), { when: () => editing != null && root.isConnected });
    root.addEventListener('click', click);
    root.addEventListener('input', input);
    root.addEventListener('submit', submit);
    draw();
    load();
    return () => { gone = true; root.removeEventListener('click', click); root.removeEventListener('input', input); root.removeEventListener('submit', submit); unkey(); };
}
export function mountRename(root, { id, name, roleSummary, onDone, close }) {
    root.innerHTML = `<form class="cf-rename" data-cf-rename>
    <label class="k-field"><span>Name</span><input class="k-input" name="name" value="${esc(name)}" maxlength="40" autocomplete="off" required></label>
    <label class="k-field"><span>Role line</span><input class="k-input" name="roleSummary" value="${esc(roleSummary || '')}" maxlength="160" autocomplete="off" placeholder="What they do, in a few words"></label>
    <p class="k-faint">Their id, chats, mail and the work routed to them stay the same; the old name still reaches them.</p>
    <p class="cf-status" role="status" aria-live="polite"></p>
    <div class="cf-actions"><button type="button" class="k-btn ghost" data-close>Cancel</button><button type="submit" class="k-btn primary">Save</button></div></form>`;
    const form = root.querySelector('form'), field = (n) => form.querySelector(`[name=${n}]`), note = form.querySelector('.cf-status'), ok = form.querySelector('[type=submit]');
    form.querySelector('[data-close]').addEventListener('click', () => close?.());
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const change = {}, n = field('name').value.trim(), r = field('roleSummary').value.trim();
        if (n !== name)
            change.name = n;
        if (r !== (roleSummary || ''))
            change.roleSummary = r;
        if (!Object.keys(change).length)
            return close?.();
        ok.disabled = true;
        ok.textContent = 'Saving…';
        note.textContent = '';
        try {
            onDone?.(await api('PATCH', `/api/company/people/${encodeURIComponent(id)}/identity`, change));
            close?.();
        }
        catch (err) {
            note.textContent = err.status === 403 ? 'Only Kaush can rename an agent.' : err.message;
            ok.disabled = false;
            ok.textContent = 'Save';
        }
    });
    requestAnimationFrame(() => field('name').focus());
}
