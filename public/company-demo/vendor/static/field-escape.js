const NOT_TYPING = new Set(['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'file', 'color', 'image', 'hidden']);
export const typingBox = (el) => !!el && el.nodeType === 1 && (el.isContentEditable || el.localName === 'textarea' ||
    (el.localName === 'input' && !NOT_TYPING.has(String(el.type).toLowerCase())));
export function leaveOnEscape(e, doc = document) {
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || e.keyCode === 229)
        return false;
    const box = doc.activeElement;
    if (!typingBox(box) || !box.isConnected || !(e.target === box || box.contains(e.target)))
        return false;
    if (box.localName === 'input' && String(box.type).toLowerCase() === 'search')
        e.preventDefault();
    box.blur();
    return true;
}
if (typeof window !== 'undefined' && typeof document !== 'undefined' && !window.__kaushosFieldEscape) {
    window.__kaushosFieldEscape = true;
    window.addEventListener('keydown', (e) => leaveOnEscape(e));
}
