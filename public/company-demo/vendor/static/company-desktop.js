import { $ } from './ui.js';
import { enterPane } from './motion.js';
import { keyboardFit } from './phone/chatfit.js';
import { navigate, lazyRoute } from './router.js';
import { BASE, cache, loadPeople } from './session-activity.js';
import { mountList, listState, css, lastChat, keepChat, wireLive, isPhone, mountWorkingJane } from './company-list.js';
import { withinPhoneCompany } from './company-frame.js';
export { prepareCompanyStyles } from './company-frame.js';
const lazyChat = lazyRoute(() => import('./company-app.js').then(m => m.mountDesktopChat));
const loadChat = (root, id) => lazyChat(root, [id]);
export const keepLogEnd = (root) => {
    let lift = 0;
    return () => {
        const now = parseFloat(document.body.style.getPropertyValue('--kbh')) || 0, grew = now - lift;
        lift = now;
        const log = root.querySelector('.ca-chat .ca-log');
        if (!grew || !log)
            return;
        if (log.scrollHeight - log.scrollTop - log.clientHeight <= Math.abs(grew) + 80)
            requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
    };
};
let desk = null;
export function mountDesktop(root, [id] = [], context = null, mountChat = loadChat) {
    css();
    id = id ? id.toUpperCase() : listState.person;
    if (desk && desk.root === root && desk.teardown) {
        clearTimeout(desk.teardown);
        desk.teardown = null;
    }
    else {
        root.innerHTML = '<div class="ca-app k-view"><aside class="ca-side k-side"><div data-listpane></div></aside><main class="ca-pane" data-pane></main></div>';
        desk = { root, list: mountList($('[data-listpane]', root)), pane: $('[data-pane]', root), offChat: null, offLive: wireLive(), id: undefined, teardown: null,
            offKeyboard: keyboardFit(keepLogEnd(root), { view: false }) };
    }
    if (document.body.dataset.app !== 'company')
        document.body.dataset.app = 'company';
    if (desk.id !== id) {
        desk.offChat?.();
        desk.offChat = null;
        desk.id = id;
        desk.pane.classList.toggle('ca-pane-chat', !!id && !context);
        desk.list.setCurrent(context ? globalThis.companyDemoLocation.pathname.match(/^\/apps\/company\/(S\d+)(?:\/|$)/i)?.[1].toUpperCase() || null : id);
        enterPane(desk.pane);
        if (context) {
            desk.pane.innerHTML = '<div class="ca-context" data-company-context></div>';
            desk.offChat = context(desk.pane.firstElementChild);
        }
        else if (id === 'JANE') {
            listState.person = 'JANE';
            keepChat('JANE');
            desk.offChat = mountWorkingJane(desk.pane, { phone: false });
        }
        else if (id)
            desk.offChat = mountChat(desk.pane, id);
        else
            desk.pane.innerHTML = '<section class="ca-entry"><header><h2>Agents</h2><p class="k-muted">Choose someone to open their chat, what they own, what they shipped and what they cost.</p></header></section>';
    }
    else if (context) {
        desk.offChat?.();
        desk.offChat = context(desk.pane.firstElementChild);
    }
    if (!context && /^\/apps\/company\/people\/?$/.test(globalThis.companyDemoLocation.pathname)) {
        const open = (to) => to && /^\/apps\/company\/people\/?$/.test(globalThis.companyDemoLocation.pathname) && navigate(`/apps/company/${to}`, { replace: true });
        const known = (to) => to && (to === 'JANE' || cache.people?.some((p) => p.id === to && p.status !== 'retired'));
        loadPeople().then(() => {
            const kept = [listState.person, lastChat()].find(known);
            open(kept || root.querySelector('.ca-row[data-id]')?.dataset.id);
        }).catch(() => { });
    }
    const mine = desk;
    return () => {
        mine.teardown = setTimeout(() => {
            mine.offChat?.();
            mine.list.unmount();
            mine.offLive();
            mine.offKeyboard();
            if (desk === mine)
                desk = null;
            if (document.body.dataset.app === 'company')
                delete document.body.dataset.app;
        }, 0);
    };
}
document.addEventListener('error', (e) => { if (e.target?.matches?.('.cw-ship-tile img'))
    e.target.closest('.cw-ship-tile')?.remove(); }, true);
export function withinCompany(mount) {
    return (root, params) => {
        css();
        if (!isPhone())
            return mountDesktop(root, [`context:${globalThis.companyDemoLocation.pathname.replace(/^(\/apps\/company\/settings)\/.*$/, '$1')}`], el => mount(el, params));
        return withinPhoneCompany(mount)(root, params);
    };
}
