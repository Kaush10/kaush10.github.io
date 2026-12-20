export const ATTACH_MAX = 20;
export const ATTACH_BYTES = 10 * 1024 * 1024;
export const ATTACH_IMAGE_TOTAL = 80 * 1024 * 1024;
import { APPLE_PHOTO_ACCEPT } from './photo-types.js';
export const ATTACH_EXT = /\.(jpe?g|png|gif|webp|heic|heif|pdf|txt|md|csv|log|json)$/i;
export const ATTACH_ACCEPT = `image/jpeg,image/png,image/gif,image/webp,${APPLE_PHOTO_ACCEPT},.pdf,.txt,.md,.csv,.log,.json`;
export const IMAGE_FILE = /\.(jpe?g|png|gif|webp)$/i;
const imageLike = file => file.image === true || file.type?.startsWith('image/') || /\.(jpe?g|png|gif|webp|avif|heic|heif)$/i.test(file.name || file.label || '');
export function imageBudgetIssue(files, file) {
    if (!imageLike(file))
        return '';
    if (file.size > ATTACH_BYTES)
        return `${file.name || file.label || 'Image'} is over 10 MB. Choose a smaller image.`;
    if (files.filter(imageLike).reduce((n, f) => n + (f.size || 0), 0) + (file.size || 0) > ATTACH_IMAGE_TOTAL)
        return 'Images in one message can be up to 80 MB. Remove an image or choose smaller ones.';
    return '';
}
const ATTACHED_LINE = /^\[Attached "([^"]*)": [^\]\n]*?(\d{8}-\d{6}-[a-f0-9]{8}\.[a-z]+)\]$/gim;
export function splitAttached(text) {
    const all = String(text || '');
    const files = [...all.matchAll(ATTACHED_LINE)].map((m) => ({ name: m[1], id: m[2] }));
    return { files, text: files.length ? all.replace(ATTACHED_LINE, '').trim() : all };
}
export const sizeOf = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
