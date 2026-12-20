const MARKS = [
    ['.desk-frame', 'k-has-dock', '.ca-dock'],
    ['.desk-frame', 'k-has-mail-dock', '.cm-mail > .ca-dock'],
    ['.desk-frame', 'k-has-mail-room', '.ca-mail-room'],
    ['.ca-pane', 'k-has-dock', '.ca-dock'],
    ['.ca-pane', 'k-has-mail-room', '.ca-mail-room'],
    ['body', 'k-has-mail-app', '.mail-room'],
    ['.desk-frame', 'k-has-mail-app', '.mail-room'],
    ['.desk-frame', 'k-mail-side-hidden', '.mail-room[data-side="hidden"]'],
    ['.section-page', 'k-has-mail-room', '.ca-mail-room'],
];
export function syncFrameMarks(root = globalThis.document) {
    if (!root?.querySelectorAll)
        return;
    for (const [host, mark, inner] of MARKS)
        for (const el of root.querySelectorAll(host)) {
            const on = !!el.querySelector(inner);
            if (el.classList.contains(mark) !== on)
                el.classList.toggle(mark, on);
        }
}
export function markPaneFrame(on, doc = globalThis.document) {
    for (const el of [doc?.documentElement, doc?.body])
        if (el?.classList && el.classList.contains('k-pane-frame') !== on)
            el.classList.toggle('k-pane-frame', on);
}
export function syncScrimMark(body) {
    const on = !!body.querySelector(':scope > :is(.k-scrim, .ph-scrim)');
    if (body.classList.contains('k-has-scrim') !== on)
        body.classList.toggle('k-has-scrim', on);
}
let watched = null;
export function watchScrims(body = globalThis.document?.body, Observer = globalThis.MutationObserver) {
    if (!body || !Observer || watched === body)
        return;
    watched = body;
    syncScrimMark(body);
    new Observer(() => syncScrimMark(body)).observe(body, { childList: true });
}
