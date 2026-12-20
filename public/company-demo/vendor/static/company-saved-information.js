const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const drafts = new Map();
const preview = text => String(text).replace(/\s+/g, ' ').slice(0, 180);
export function savedInformationHtml(data, { editing = null, status = '', busy = false, kept = [] } = {}) {
    const entries = [...(data.entries || [])].sort((a, b) => Number(b.matched) - Number(a.matched));
    const disabled = busy ? ' disabled' : '';
    const entry = entries.find(e => e.id === editing?.id);
    return `<div class="k-saved-info">
    ${data.savedText ? `<details class="k-saved-record"${data.savedText.length > 1500 ? '' : ' open'}><summary>Saved in this turn${data.excerpt ? ' · excerpt' : ''}</summary><div class="k-saved-lines">${esc(data.savedText)}</div></details>` : ''}
    <div class="k-saved-heading"><h3>Current saved information</h3>${data.label ? `<p class="k-muted">${esc(data.label)} · Agents read this note from their next task.</p>` : ''}</div>
    ${data.notice ? `<p class="k-muted">${esc(data.notice)}</p>` : ''}
    ${editing ? `<form data-saved-editor class="k-saved-editor"><label class="k-field"><span>${entry ? 'Edit this entry' : 'Your unsaved draft'}</span><textarea class="k-input" aria-label="Saved information" rows="6" maxlength="${data.maxLength || 20000}">${esc(editing.text)}</textarea></label>
      ${!entry ? '<p class="k-muted">The current entry changed. Your draft is kept below; open the current entry to edit it.</p>' : ''}
      <div class="k-saved-controls"><button type="button" class="k-btn ghost tap" data-saved-cancel${disabled}>Cancel edit</button><button type="submit" class="k-btn primary tap"${disabled || !entry ? ' disabled' : ''}>${busy ? 'Saving…' : 'Save changes'}</button></div></form>` : ''}
    <p data-saved-status role="status" aria-live="polite" class="k-saved-lines">${esc(status)}</p>
    <div class="k-saved-controls"><button class="k-btn ghost tap" type="button" data-saved-reload${disabled}>Reload note</button></div>
    ${entries.length ? `<div class="k-saved-entries">${entries.map(e => `<details class="k-saved-record" data-entry="${esc(e.id)}"${e.matched ? ' open' : ''}><summary><small>${esc(e.section)}</small><span>${esc(preview(e.text))}</span></summary>
      <div class="k-saved-lines">${esc(e.text)}</div><div class="k-saved-controls"><button class="k-btn soft" type="button" data-saved-edit="${esc(e.id)}"${disabled}>Edit entry</button><button class="k-btn ghost tap" type="button" data-saved-recycle="${esc(e.id)}"${disabled}>Move to Recycle Bin</button></div></details>`).join('')}</div>` : data.available ? '<p class="k-muted">This note has no entries.</p>' : ''}
    ${kept.length ? `<details class="k-saved-record"><summary>Unsaved drafts</summary>${kept.map(d => `<p class="k-saved-lines">${esc(d.text)}</p>`).join('')}</details>` : ''}
  </div>`;
}
export function mountSavedInformation(root, { key, read, change, close }) {
    let data = null, editing = null, status = 'Reading saved information…', busy = false, gone = false;
    const local = drafts.get(key) || new Map();
    drafts.set(key, local);
    const keep = () => { if (editing) {
        editing.text = root.querySelector('textarea')?.value ?? editing.text;
        local.set(editing.id, { ...editing });
    } };
    function render() {
        if (gone)
            return;
        const kept = [...local.values()].filter(d => d.id !== editing?.id);
        root.innerHTML = (data ? savedInformationHtml(data, { editing, status, busy, kept }) : `<p role="status" class="k-saved-lines">${esc(status)}</p><button class="k-btn ghost tap" type="button" data-saved-reload>Retry</button>`)
            + (close ? '<div class="k-saved-controls"><button class="k-btn ghost tap" type="button" data-saved-close>Close</button></div>' : '');
    }
    async function load() {
        keep();
        busy = true;
        render();
        try {
            const next = await read();
            if (gone)
                return;
            data = next;
            status = '';
        }
        catch (e) {
            if (!gone)
                status = e.message || 'Saved information couldn’t load. Try again.';
        }
        finally {
            busy = false;
            render();
        }
    }
    async function save(entryId, text, remove = false) {
        if (busy || !data)
            return;
        keep();
        busy = true;
        status = remove ? 'Moving the entry to the Recycle Bin…' : 'Saving…';
        render();
        let accepted = false;
        try {
            await change(entryId, { text, revision: data.revision, remove });
            accepted = true;
            local.delete(entryId);
            if (editing?.id === entryId)
                editing = null;
            const next = await read();
            if (gone)
                return;
            data = next;
            status = remove ? 'Moved to the Recycle Bin. Agents stop following it from their next task.' : 'Saved. Agents read the new wording from their next task.';
        }
        catch (e) {
            if (!gone)
                status = accepted ? `${remove ? 'Moved to the Recycle Bin' : 'Saved'}, but the note couldn’t reload. Reload note to see its current wording.` : e.status === 409 ? 'The note changed. Your draft is kept. Reload the note to see its current wording.' : e.message || 'The change couldn’t be saved. Your draft is kept; try again.';
        }
        finally {
            busy = false;
            render();
        }
    }
    const click = e => {
        const button = e.target.closest('button');
        if (!button)
            return;
        if (button.hasAttribute('data-saved-close'))
            return close?.();
        if (busy)
            return;
        if (button.hasAttribute('data-saved-reload'))
            return void load();
        if (button.hasAttribute('data-saved-cancel')) {
            local.delete(editing?.id);
            editing = null;
            status = '';
            return render();
        }
        const edit = button.dataset.savedEdit, remove = button.dataset.savedRecycle;
        if (edit) {
            keep();
            const entry = data.entries.find(x => x.id === edit);
            editing = { id: edit, text: local.get(edit)?.text ?? entry.text };
            status = '';
            render();
            root.querySelector('textarea')?.focus({ preventScroll: true });
        }
        if (remove)
            save(remove, null, true);
    };
    const submit = e => { if (!e.target.matches('[data-saved-editor]'))
        return; e.preventDefault(); keep(); if (editing)
        save(editing.id, editing.text); };
    const input = () => keep();
    root.addEventListener('click', click);
    root.addEventListener('submit', submit);
    root.addEventListener('input', input);
    load();
    return { dispose() { keep(); gone = true; root.removeEventListener('click', click); root.removeEventListener('submit', submit); root.removeEventListener('input', input); } };
}
