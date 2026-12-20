import { bind } from './shortcuts.js';
import { onRoute } from './router.js';
import { toast } from './ui.js';
import { openAskDialog } from './ask-jane-dialog.js';
import './tooltip.js';
export const showsAskJane = (path = globalThis.companyDemoLocation.pathname, phone = !!globalThis.document?.body?.classList?.contains('ph')) => phone && /^\/apps\/company\/work\/[^/]+\/?$/.test(path) || !/^\/(?:apps\/company|company|jane|chat)(?:\/|$)/.test(path);
export const askJaneButton = () => `<button class="k-icon-btn k-ask-jane" type="button" data-ask-jane data-keys="ask" aria-label="Ask Jane" aria-haspopup="dialog" aria-expanded="false"${showsAskJane() ? '' : ' hidden'}><span class="k-orb" data-orb="breathing" style="--size:22px" aria-hidden="true"><i></i></span></button>`;
let style = null;
function glassStyle() {
    if (style)
        return style;
    style = new Promise((resolve, reject) => {
        const link = document.createElement('link'), url = new URL('./company-ask.css', import.meta.url);
        link.rel = 'stylesheet';
        link.href = url.href;
        link.dataset.askJaneStyle = '';
        link.onload = resolve;
        link.onerror = () => { link.remove(); style = null; reject(Error('Ask Jane style unavailable')); };
        document.head.append(link);
    });
    return style;
}
export async function openAskJane(trigger = document.activeElement) {
    const dialog = openAskDialog(trigger);
    if (!dialog)
        return;
    const route = globalThis.companyDemoLocation.href;
    trigger?.setAttribute('aria-busy', 'true');
    try {
        const [, panel] = await Promise.all([glassStyle(), import('./company-ask.js')]);
        if (dialog.open && globalThis.companyDemoLocation.href === route)
            panel.openCompanyAsk(trigger, dialog);
    }
    catch {
        if (dialog.open) {
            dialog.close();
            toast('Ask Jane couldn’t open. Try again.');
        }
    }
    finally {
        if (dialog.open)
            trigger?.removeAttribute('aria-busy');
    }
}
const corners = new Set();
let unbind = null;
const visible = node => node?.isConnected && !node.closest('[hidden],[inert]') && node.getClientRects().length > 0;
function currentTrigger() {
    return [...document.querySelectorAll('[data-ask-company], [data-ask-jane]')].find(visible) || document.activeElement;
}
export function wireAskJane(corner) {
    const button = corner.querySelector('[data-ask-jane]');
    const open = () => openAskJane(button);
    const mark = () => { button.hidden = !showsAskJane(); };
    button.addEventListener('click', open);
    const offRoute = onRoute(mark);
    mark();
    corners.add(corner);
    unbind ??= bind('ask', () => openAskJane(currentTrigger()), { when: () => [...corners].some(node => node.isConnected) });
    return () => {
        offRoute();
        button.removeEventListener('click', open);
        corners.delete(corner);
        if (!corners.size) {
            unbind?.();
            unbind = null;
        }
    };
}
