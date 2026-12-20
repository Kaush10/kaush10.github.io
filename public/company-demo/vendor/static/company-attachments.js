import { linkHref } from './internal-links.js';
import { videoFrames } from './company-video.js';
import { ATTACH_MAX, imageBudgetIssue } from './chat-attached.js';
import { isPhotoFile, isApplePhoto } from './photo-types.js';
export const COMPANY_ATTACH_BYTES = 50 * 1024 * 1024;
export const imageFiles = (files) => [...files].filter(isPhotoFile);
export async function stageCompanyFiles({ id, state, files, upload, read, preview, changed, notify, uploadRaw, frames = videoFrames }) {
    if (state.saving) {
        notify('Wait for your message to finish saving, then add the images.');
        return;
    }
    if (state.queueEdit) {
        notify('Save or cancel the queued edit before adding attachments.');
        return;
    }
    const added = [];
    for (const file of files) {
        if (state.staged.length >= ATTACH_MAX) {
            notify(`Up to ${ATTACH_MAX} files per message.`);
            break;
        }
        const label = file.name || 'pasted-image.png';
        if (file.size > COMPANY_ATTACH_BYTES) {
            notify(`${label} is over 50 MB. Choose a smaller file.`);
            continue;
        }
        const image = file.type?.startsWith('image/') || imageFiles([file]).length > 0;
        const issue = imageBudgetIssue(state.staged, file);
        if (issue) {
            notify(issue);
            continue;
        }
        const staged = { label, size: file.size, image, video: /\.(mov|mp4|m4v|webm)$/i.test(label), preview: image && !isApplePhoto(file) ? preview(file) : '', busy: true, progress: 'Preparing…' };
        state.staged.push(staged);
        added.push({ file, staged });
    }
    changed();
    for (const { file, staged } of added) {
        try {
            const progress = text => { staged.progress = text; changed(); };
            const evidence = staged.video ? await frames(file, { progress }) : null;
            const out = uploadRaw ? await uploadRaw(id, file, { progress }) : await upload(id, { name: staged.label, type: file.type, data: await read(file) });
            if (evidence)
                await upload(id, { ...evidence, previewFor: out.name });
            const size = out.size ?? staged.size;
            const issue = imageBudgetIssue(state.staged.filter(f => f !== staged), { ...staged, size });
            if (issue)
                throw Error(issue);
            if (staged.preview?.startsWith('blob:'))
                globalThis.URL?.revokeObjectURL?.(staged.preview);
            Object.assign(staged, { path: out.path, url: out.url, label: out.label || staged.label, size, preview: staged.image ? out.url : '', busy: false, progress: '' });
        }
        catch (err) {
            Object.assign(staged, { busy: false, error: err.status === 403 ? 'Only Kaush can attach' : err.message || 'Upload failed' });
        }
        changed();
    }
}
export function wireEmployeeDrops(root, { person, attach, navigate, notify }) {
    let active = null;
    const clear = () => { active?.classList.remove('dropping'); active = null; };
    const rowOf = event => event.target.closest?.('.ca-row[data-id]');
    const hasFiles = event => [...(event.dataTransfer?.types || [])].includes('Files');
    const available = p => p && p.id !== 'JANE' && p.status !== 'retired' && p.threadId;
    const over = event => {
        if (!hasFiles(event))
            return;
        const row = rowOf(event);
        if (!row || !root.contains(row))
            return;
        event.preventDefault();
        event.dataTransfer.dropEffect = available(person(row.dataset.id)) ? 'copy' : 'none';
        if (active !== row)
            clear();
        if (available(person(row.dataset.id))) {
            active = row;
            row.classList.add('dropping');
        }
    };
    const leave = event => {
        if (active && !active.contains(event.relatedTarget))
            clear();
    };
    const drop = event => {
        if (!hasFiles(event))
            return;
        const row = rowOf(event);
        clear();
        if (!row || !root.contains(row))
            return;
        event.preventDefault();
        event.stopPropagation();
        const p = person(row.dataset.id);
        if (!available(p))
            return notify(p?.id === 'JANE' ? 'Working Jane does not take attachments here.' : 'This chat is read-only.');
        const files = [...event.dataTransfer.files];
        if (!files.length)
            return;
        attach(p.id, files);
        navigate(linkHref(row));
    };
    root.addEventListener('dragenter', over);
    root.addEventListener('dragover', over);
    root.addEventListener('dragleave', leave);
    root.addEventListener('drop', drop);
    const win = root.ownerDocument.defaultView;
    win.addEventListener('dragend', clear);
    win.addEventListener('drop', clear);
    return () => {
        clear();
        root.removeEventListener('dragenter', over);
        root.removeEventListener('dragover', over);
        root.removeEventListener('dragleave', leave);
        root.removeEventListener('drop', drop);
        win.removeEventListener('dragend', clear);
        win.removeEventListener('drop', clear);
    };
}
