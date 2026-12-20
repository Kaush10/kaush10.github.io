import { esc } from './ui.js';
import { chatDraft } from './chat-memory.js';
import { hasChatDraft } from './chat-draft-sync.js';
export function draftRowHtml(key) {
    const draft = chatDraft(key);
    if (!hasChatDraft(draft))
        return '';
    const text = draft.text.trim().replace(/\s+/g, ' ');
    const files = draft.staged.filter(file => file.path && !file.busy).length;
    const preview = text || `${files} ${files === 1 ? 'attachment' : 'attachments'}`;
    return `<span class="k-draft"><span class="k-draft-label">Draft</span><span class="k-draft-preview">${esc(preview.slice(0, 180).replace(/[\uD800-\uDBFF]$/, ''))}</span></span>`;
}
