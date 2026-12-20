import { ICONS } from './ui.js';
import { accountButton, wireAccount } from './account-panel.js';
import { mountAppDrawer } from './app-drawer.js';
import { NEW_TICKET } from './company-navigation.js';
import { wireSpots } from './flag-this.js';
import { askJaneButton, wireAskJane, openAskJane } from './ask-jane.js';
import { wireHeaderOverflow } from './header-overflow.js';
export const cornerHtml = () => `<span class="k-cluster os-cluster">${NEW_TICKET}${askJaneButton()}<button class="k-icon-btn" type="button" data-drawer aria-label="Open app drawer" aria-haspopup="dialog" aria-expanded="false">${ICONS.apps}</button>
    ${accountButton()}</span>`;
const ASKED = { new: '[data-new-ticket]', apps: '[data-drawer]', account: '[data-account]' };
function openAsked(corner) {
    const url = new URL(globalThis.companyDemoLocation.href), want = url.searchParams.get('corner');
    if (want === null)
        return;
    url.searchParams.delete('corner');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    if (Object.hasOwn(ASKED, want))
        requestAnimationFrame(() => corner.querySelector(ASKED[want])?.click());
}
const panel = () => import('./work-new.js');
export function wireCorner(el, { extraActions = [] } = {}) {
    const corner = el.querySelector('.os-cluster');
    const stopAsk = wireAskJane(corner);
    const song = el.querySelector('[data-live-song]');
    const size = el.classList.contains('app-header') && typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
        const songWidth = song?.offsetWidth || 0;
        el.parentElement?.style.setProperty('--app-corner-width', `${Math.ceil(corner.offsetWidth + (songWidth && songWidth + 4))}px`);
    }) : null;
    size?.observe(corner);
    if (song)
        size?.observe(song);
    const add = corner.querySelector('[data-new-ticket]');
    const stopSpots = wireSpots((spot) => panel().then((m) => m.openNewTicket({ spot })).catch(() => { }));
    const stopAccount = wireAccount(el);
    const trigger = corner.querySelector('[data-drawer]');
    const drawer = mountAppDrawer(trigger);
    const newTicket = () => panel().then((m) => (m.newTicketOpen() ? m.closeNewTicket() : m.openNewTicket({ trigger: corner.hasAttribute('data-compact') ? corner.querySelector('[data-header-more]') : add }))).catch(() => { });
    add.addEventListener('click', newTicket);
    const stopOverflow = wireHeaderOverflow(el, { extraActions, activate: (button, from) => button.hasAttribute('data-ask-jane') ? openAskJane(from) : button.click() });
    openAsked(corner);
    return { trigger, drawer, stop() { stopOverflow(); size?.disconnect(); stopAsk(); stopSpots(); drawer.destroy(); add.removeEventListener('click', newTicket); stopAccount(); } };
}
