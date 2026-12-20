import { wireHaptics } from '../haptic.js';
import { onRoute } from '../router.js';
import { appFor } from '../app-catalog.js';
import { createStack } from './nav.js';
import { startViewportProbe } from './viewport-probe.js';
import { mountSystemHeader } from '../system-header.js';
import { isCorpPlace, mountCorpHeader } from '../corp-pager.js';
export const PHONE_QUERY = '(max-width: 759px), (max-height: 500px) and (max-width: 940px)';
export const isPhone = () => matchMedia(PHONE_QUERY).matches;
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let stack = null;
export function mountPhone(root) {
    document.body.classList.add('ph');
    document.documentElement.classList.add('ph');
    document.body.classList.toggle('ph-standalone', isStandalone());
    wireHaptics();
    startViewportProbe(isStandalone);
    root.innerHTML = '<div class="ph-app"><div class="ph-stack"></div></div>';
    const host = root.querySelector('.ph-stack');
    stack = createStack(host, { mountHeader: (bar) => bar.parentElement?.classList.contains('ph-root') && isCorpPlace(globalThis.companyDemoLocation.pathname) ? mountCorpHeader(bar) : mountSystemHeader(bar) });
    const highlight = (path = globalThis.companyDemoLocation.pathname) => {
        document.body.dataset.tab = appFor(path).id;
    };
    const off = onRoute(highlight);
    highlight();
    return {
        stack,
        unmount() {
            stack?.destroy();
            off();
            document.body.classList.remove('ph', 'ph-standalone');
            document.documentElement.classList.remove('ph');
            delete document.body.dataset.tab;
            stack = null;
            root.innerHTML = '';
        },
    };
}
export const phoneRoute = (mount) => (_root, params) => stack.show(mount, params);
