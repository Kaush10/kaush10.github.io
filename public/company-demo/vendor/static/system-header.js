import { APPS, appFor } from './app-catalog.js';
import { ICONS, esc } from './ui.js';
import { goRoomBack, onRoute } from './router.js';
import { roomActions } from './room-actions.js';
import { cornerHtml, wireCorner } from './system-corner.js';
import { fillRowStatus, mountRowStatus } from './row-status.js';
import { liveSongSlotHtml, mountLiveSong } from './music-chip.js';
import { companyBarTitle } from './company-navigation.js';
import { settingsDraft } from './settings-draft.js';
import { roomHeader, onRoomHeader } from './room-header.js';
let drawerTrigger = null, drawerController = null;
export const openAppDrawer = (from = null) => {
    drawerController?.open(from || drawerTrigger);
};
export const hasAppDrawer = () => !!drawerTrigger?.isConnected;
const ROOTS = /^\/(?:apps\/company(?:\/(?:people|history))?)?$/;
export const deeper = (path = '/') => {
    const p = path.replace(/\/+$/, '') || '/';
    if (/^\/apps\/company(?:\/|$)/.test(p) && typeof document !== 'undefined' && !document.body.classList.contains('ph'))
        return false;
    return !(ROOTS.test(p) || APPS.some((a) => a.path.replace(/\/+$/, '') === p));
};
export function mountSystemHeader(header) {
    header.classList.add('os-header');
    header.setAttribute('aria-label', 'KaushOS');
    header.innerHTML = `<button class="k-icon-btn" type="button" data-os-back aria-label="Back">${ICONS.back}<span class="os-back-label" data-os-back-label></span></button>
    <span class="os-title" aria-hidden="true"><span data-os-title-text></span><span class="k-bartitle-sub wrap" data-os-title-sub hidden></span></span><span class="os-acts" data-os-acts></span>
    ${liveSongSlotHtml()}${cornerHtml()}`;
    const corner = wireCorner(header);
    const stopStatus = mountRowStatus(header);
    const stopSong = mountLiveSong(header);
    const trigger = corner.trigger, back = header.querySelector('[data-os-back]');
    drawerTrigger = trigger;
    const controller = corner.drawer;
    drawerController = controller;
    const scroller = header.closest('.ph-scroll, .desk-frame') || header.parentElement?.querySelector(':scope > .ph-scroll');
    const title = header.querySelector('.os-title');
    const titleText = title.querySelector('[data-os-title-text]'), subtitle = title.querySelector('[data-os-title-sub]');
    const ROW_TITLE = '.section-page > .k-largetitle:first-child, .section-page > :is(.page-crumbs, .page-back):first-child + .k-largetitle, .ca-app .ca-side .ca-title';
    const companyColumn = () => scroller?.querySelector('[data-company-context] .ca-board')
        || scroller?.querySelector('[data-company-context] > :first-child, .ca-context > :first-child, .section-page');
    const fit = () => {
        if (!scroller?.isConnected)
            return;
        let start = 0, lead = 0;
        const row = !back.hidden && scroller.querySelector(ROW_TITLE);
        const company = companyBarTitle(globalThis.companyDemoLocation.pathname);
        const actsWidth = header.querySelector('.os-acts').offsetWidth, clusterWidth = header.querySelector('.os-cluster').offsetWidth;
        const songWidth = header.querySelector('[data-live-song]')?.offsetWidth || 0, song = songWidth && songWidth + 4;
        if (scroller.classList?.contains('desk-side')) { }
        else if (company !== null) {
            const column = companyColumn();
            if (column && !document.body.classList.contains('ph')) {
                const gutter = parseFloat(getComputedStyle(header).paddingLeft);
                const inset = parseFloat(getComputedStyle(column).paddingLeft) || 0;
                const gap = column.getBoundingClientRect().left + inset - header.getBoundingClientRect().left - header.clientLeft - gutter;
                title.style.marginLeft = `${Math.max(gutter, Math.round(gap))}px`;
            }
            else
                title.style.removeProperty('margin-left');
            if (!back.hidden)
                start = back.offsetWidth + 8;
        }
        else if (row) {
            const gap = row.getBoundingClientRect().left - (header.getBoundingClientRect().left + back.offsetLeft - (parseFloat(back.style.marginLeft) || 0) + back.offsetWidth + 8);
            if (gap >= 0)
                lead = gap;
            else
                start = -gap;
        }
        else if (!back.hidden)
            start = back.offsetWidth + 8;
        const margin = lead ? `${Math.round(lead)}px` : '';
        if (back.style.marginLeft !== margin)
            back.style.marginLeft = margin;
        const put = (prop, value) => { if (scroller.style.getPropertyValue(prop) !== value)
            scroller.style.setProperty(prop, value); };
        put('--os-row-start', `${Math.round(start)}px`);
        if (scroller.hasAttribute('data-os-has-back') !== !back.hidden)
            scroller.toggleAttribute('data-os-has-back', !back.hidden);
        put('--os-row-end', `${actsWidth + song + clusterWidth + 16}px`);
    };
    const stuck = () => {
        const company = document.body.dataset.app === 'company' && !document.body.classList.contains('ph');
        const scene = scroller?.querySelector('.home-dashboard .home-scene'), top = scroller?.scrollTop || 0;
        const card = scene && scroller.querySelector('.home-dashboard :is(.home-figs, .home-jane-card)');
        const row = header.getBoundingClientRect().bottom, under = (el, edge) => el.getBoundingClientRect()[edge] - row + top;
        const at = scene ? Math.min(under(scene, 'bottom'), card ? under(card, 'top') : Infinity) : 28;
        const on = !company && top > Math.max(28, at);
        if (on === header.hasAttribute('data-stuck'))
            return;
        header.toggleAttribute('data-stuck', on);
        if (on && !header.hasAttribute('data-title-fixed'))
            titleText.textContent = scroller.querySelector('.k-largetitle h1, h1')?.textContent.trim() || appFor(globalThis.companyDemoLocation.pathname).name;
    };
    scroller?.addEventListener('scroll', stuck, { passive: true });
    let queued = 0;
    const refit = () => { if (!queued)
        queued = requestAnimationFrame(() => { queued = 0; fit(); }); };
    let fittedTitle = null, fittedColumn = null;
    const size = typeof ResizeObserver === 'function' ? new ResizeObserver(refit) : null;
    for (const node of [header, scroller, back, header.querySelector('.os-acts'), header.querySelector('[data-live-song]'), header.querySelector('.os-cluster')])
        if (node)
            size?.observe(node);
    const syncTitle = () => {
        const h1 = fittedTitle?.querySelector('h1');
        const company = companyBarTitle(globalThis.companyDemoLocation.pathname);
        const room = roomHeader(globalThis.companyDemoLocation.pathname);
        const fixed = room?.title != null || company !== null || !back.hidden && !!h1;
        header.toggleAttribute('data-company-title', company !== null);
        title.classList.toggle('k-bartitle', company !== null);
        if (company === null)
            title.style.removeProperty('margin-left');
        if (header.hasAttribute('data-title-fixed') !== fixed)
            header.toggleAttribute('data-title-fixed', fixed);
        const text = room?.title ?? company ?? (fixed ? h1.textContent.trim() : '');
        const brand = room?.titleIconHtml ? `<span class="k-settings-brand">${room.titleIconHtml}<span>${esc(text)}</span></span>` : null;
        if (brand) {
            if (titleText._brand !== brand)
                titleText.innerHTML = brand;
        }
        else if (titleText._brand || titleText.textContent !== text)
            titleText.textContent = text;
        titleText._brand = brand;
        const dirty = /^\/apps\/company\/settings(?:\/|$)/.test(globalThis.companyDemoLocation.pathname) && settingsDraft.size > 0;
        const html = room?.subtitleHtml;
        if (html != null) {
            if (subtitle._roomHtml !== html) {
                subtitle.innerHTML = html;
                subtitle._roomHtml = html;
            }
            subtitle.hidden = !html;
        }
        else {
            subtitle._roomHtml = null;
            subtitle.hidden = !dirty;
            const text = dirty ? 'Unsaved changes' : '';
            if (subtitle.textContent !== text)
                subtitle.textContent = text;
        }
    };
    const syncActions = () => {
        const actions = header.querySelector('[data-os-acts]'), html = roomHeader(globalThis.companyDemoLocation.pathname)?.actionsHtml ?? roomActions(globalThis.companyDemoLocation.pathname);
        if (actions._roomHtml !== html) {
            actions.innerHTML = html;
            actions._roomHtml = html;
            refit();
        }
    };
    const trackTitle = () => {
        const next = scroller?.querySelector(ROW_TITLE) || null;
        const column = companyBarTitle(globalThis.companyDemoLocation.pathname) !== null ? companyColumn() : null;
        if (column !== fittedColumn) {
            if (fittedColumn)
                size?.unobserve(fittedColumn);
            fittedColumn = column;
            if (column)
                size?.observe(column);
            refit();
        }
        if (next !== fittedTitle) {
            if (fittedTitle)
                size?.unobserve(fittedTitle);
            fittedTitle = next;
            if (next)
                size?.observe(next);
            refit();
        }
        syncTitle();
    };
    const watch = scroller ? new MutationObserver(trackTitle) : null;
    const docked = scroller ? new MutationObserver(refit) : null;
    docked?.observe(scroller, { attributes: true, attributeFilter: ['class'] });
    watch?.observe(scroller, { childList: true, subtree: true });
    const offDraft = settingsDraft.on(syncTitle);
    const offRoom = onRoomHeader(() => { syncTitle(); syncActions(); });
    const roomAction = event => roomHeader(globalThis.companyDemoLocation.pathname)?.onAction?.(event);
    const roomInput = event => roomHeader(globalThis.companyDemoLocation.pathname)?.onInput?.(event);
    header.querySelector('[data-os-acts]').addEventListener('click', roomAction);
    header.querySelector('[data-os-acts]').addEventListener('input', roomInput);
    addEventListener('resize', refit);
    const highlight = (path = globalThis.companyDemoLocation.pathname) => {
        const app = appFor(path);
        header.dataset.currentApp = app.id;
        back.hidden = (path.replace(/\/+$/, '') || '/') === '/' || (/^\/apps\/company(?:\/|$)/.test(path) && !document.body.classList.contains('ph'));
        syncActions();
        fillRowStatus(header);
        header.removeAttribute('data-stuck');
        trackTitle();
        refit();
        stuck();
    };
    back.addEventListener('click', () => { if (roomHeader(globalThis.companyDemoLocation.pathname)?.onBack?.() !== true)
        goRoomBack(); });
    const offRoute = onRoute(highlight);
    highlight();
    return () => { stopSong(); corner.stop(); if (drawerController === controller)
        drawerController = null; offRoute(); offDraft(); offRoom(); header.querySelector('[data-os-acts]').removeEventListener('click', roomAction); header.querySelector('[data-os-acts]').removeEventListener('input', roomInput); stopStatus(); scroller?.removeEventListener('scroll', stuck); watch?.disconnect(); docked?.disconnect(); size?.disconnect(); removeEventListener('resize', refit); cancelAnimationFrame(queued); };
}
