import { pcWaitHtml } from './company-queue-parts.js';
const MARK_MS = 400;
export function pcMark(node) {
    if (!node)
        return () => { };
    let mark = null;
    const timer = setTimeout(() => {
        if (!node.isConnected)
            return;
        node.setAttribute('aria-busy', 'true');
        node.insertAdjacentHTML('beforeend', `<span class="k-act-mark">${pcWaitHtml()}</span>`);
        mark = node.lastElementChild;
    }, MARK_MS);
    return () => { clearTimeout(timer); mark?.remove(); node.removeAttribute('aria-busy'); };
}
export async function clientAct({ apply = () => () => { }, save, node = () => null, failed = () => { } }) {
    const back = apply(), off = pcMark(node());
    try {
        return await save();
    }
    catch (error) {
        back?.();
        failed(error);
        return null;
    }
    finally {
        off();
    }
}
