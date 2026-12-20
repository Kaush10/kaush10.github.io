import { mountPageStrip } from './page-strip.js';
import { navigate, onRoute } from './router.js';
import { cornerHtml, wireCorner } from './system-corner.js';
import { openAskJane } from './ask-jane.js';
import { CORP, COMPANY } from './company-navigation.js';
import { companyListControls } from './company-list-controls.js';
import { openPop, menuItem } from './mail-pop.js';
import { tokens } from './motion.js';
const SV = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const GEAR = SV('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>');
const DRAWER = SV('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 9.5h7M8.5 14.5h4"/>');
const COMPOSE = SV('<path d="M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6"/><path d="M17.5 3.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z"/>');
const PLAY = SV('<path d="M8 5.5v13l10.5-6.5z"/>');
const LIST = { people: `${COMPANY}/people`, runs: `${COMPANY}/history` };
export const CORP_PLACES = [
    { id: 'list', label: 'Agents', href: LIST.people },
    { id: 'work', label: 'Work', href: `${COMPANY}/work` },
    { id: 'now', label: 'Now', href: `${COMPANY}/now` },
    { id: 'releases', label: 'Releases', href: `${COMPANY}/releases` },
];
export function corpPlaceOf(path = '') {
    const p = path.replace(/\/+$/, '');
    if (p === COMPANY || p === LIST.people || p === LIST.runs)
        return 'list';
    return CORP_PLACES.find((x) => x.id !== 'list' && x.href === p)?.id || null;
}
const listKind = (path) => /\/history$/.test(path.replace(/\/+$/, '')) ? 'runs' : 'people';
const hrefOf = (id, path = globalThis.companyDemoLocation.pathname) => id === 'list' ? (corpPlaceOf(path) === 'list' ? path : LIST[lastList]) : CORP_PLACES.find((x) => x.id === id).href;
let lastList = 'people';
const SETTINGS = { list: '/settings/company/speed', runs: '/settings/company/models', work: '/settings/company/speed', now: '/settings/company/speed', releases: '/settings/company/speed' };
const keysFor = (id, kind) => `<a class="corp-key" href="${id === 'list' && kind === 'runs' ? SETTINGS.runs : SETTINGS[id]}" data-link aria-label="${CORP} settings">${GEAR}</a>`
    + `<button class="corp-key" type="button" data-corp-drawer aria-label="${CORP} tools" aria-haspopup="dialog">${DRAWER}</button>`
    + (id === 'work' ? `<button class="corp-key" type="button" data-corp-new aria-label="New ticket or bug report">${COMPOSE}</button>` : '')
    + (id === 'releases' ? `<button class="corp-key" type="button" data-corp-tests aria-label="Run tests now">${PLAY}</button>` : '');
export function mountCorpHeader(bar) {
    bar.className = 'app-header k-pagetop corp-top';
    bar.setAttribute('aria-label', CORP);
    bar.dataset.currentApp = 'company';
    bar.innerHTML = `<div class="k-pagetop-row"><span class="k-pagetop-keys"></span><h1 class="k-pagetop-title">${CORP}</h1><span class="k-pagetop-keys end">${cornerHtml()}</span></div>`
        + `<nav class="k-pagestrip" aria-label="${CORP}"><div class="k-pagestrip-tabs" role="tablist"><i class="k-pagestrip-glass" aria-hidden="true"><i class="k-lens-grain"></i></i>`
        + CORP_PLACES.map((p) => `<a role="tab" href="${p.href}" data-pagetab="${p.id}">${p.id === 'list' && listKind(globalThis.companyDemoLocation.pathname) === 'runs' ? 'Runs' : p.label}</a>`).join('') + '</div></nav>';
    const lead = bar.querySelector('.k-pagetop-keys:not(.end)'), cluster = bar.querySelector('.os-cluster');
    const corner = wireCorner(bar);
    for (const sel of ['[data-new-ticket]', '[data-drawer]']) {
        const k = cluster.querySelector(sel);
        if (k)
            lead.prepend(k);
    }
    return () => corner.stop();
}
const DOORS = [['health', 'Health'], ['models', 'Models'], ['how', 'How it works'], ['review', 'Weekly review'], ['long-runs', 'Long runs'], ['picture', 'Full picture'], ['search', 'Search'], ['library', 'Library']];
async function openTools(trigger) {
    const { glyph } = await import('./app-icons.js');
    const icon = { health: 'health', models: 'models', how: 'how', review: 'review', 'long-runs': 'review', picture: 'library', search: 'library', library: 'library' };
    const html = `<div class="corp-tools-grid">${menuItem({ id: 'new', label: 'New ticket', icon: COMPOSE })}${DOORS.map(([k, n]) => menuItem({ id: k, label: n, icon: glyph(icon[k]) })).join('')}${menuItem({ id: 'settings', label: 'Settings', icon: GEAR })}</div>`;
    openPop(trigger, { html, label: `${CORP} tools`, width: 340, side: 'above', align: 'end', dock: false, onPick(id) {
            if (id === 'new')
                return void document.querySelector('.corp-top [data-new-ticket]')?.click();
            navigate(id === 'settings' ? '/settings/company/speed' : id === 'library' ? '/library' : `${COMPANY}/${id}`);
        } });
}
export function corpPager(mounts) {
    let st = null, gen = 0;
    const build = (view) => {
        const screen = view.closest('.ph-screen'), top = screen?.querySelector('.corp-top');
        screen?.classList.add('ph-corp');
        const listView = companyListControls().replace('data-list-controls', 'data-corp-listbar')
            + '<div class="corp-lists"><div class="corp-list" data-list-kind="people" hidden></div><div class="corp-list" data-list-kind="runs" hidden></div></div>';
        view.innerHTML = `<div class="k-pages">${CORP_PLACES.map((p) => `<section class="k-page" data-page="${p.id}" aria-label="${p.label}"><div class="k-page-view">${p.id === 'list' ? listView : ''}</div></section>`).join('')}</div>`
            + `<button class="corp-float corp-jane" type="button" data-ask-company aria-label="Ask Jane" aria-haspopup="dialog" aria-expanded="false"><span class="k-orb" data-orb="breathing" style="--size:20px"><i></i></span></button>`
            + `<div class="corp-float corp-keys" role="group" aria-label="${CORP} keys"></div>`;
        const scroller = view.querySelector('.k-pages'), sections = [...scroller.children], stops = new Map(), kinds = new Map();
        const keys = view.querySelector('.corp-keys'), jane = view.querySelector('.corp-jane');
        const bar = sections[0].querySelector('[data-corp-listbar]'), barQ = bar.querySelector('[data-q]'), barFilter = bar.querySelector('[data-filter]');
        const lists = sections[0].querySelector('.corp-lists'), listStops = new Map();
        const hostOf = (kind) => lists.querySelector(`[data-list-kind="${kind}"]`);
        const shown = () => hostOf(kinds.get(0) || lastList);
        const syncBar = (kind) => {
            const runs = kind === 'runs', h = hostOf(kind);
            barQ.placeholder = runs ? 'Search runs' : 'Search agents';
            barQ.setAttribute('aria-label', runs ? 'Search runs by day or date' : 'Search agents and messages');
            barFilter.setAttribute('aria-label', runs ? 'Show runs' : 'Sort and show');
            barQ.value = h.querySelector('[data-q]')?.value || '';
            barFilter.classList.toggle('narrowed', !!h.querySelector('[data-filter].narrowed'));
            for (const a of bar.querySelectorAll('.ca-glyphseg a')) {
                if ((a.dataset.href || a.getAttribute('href') || '').endsWith('/history') === runs)
                    a.setAttribute('aria-current', 'page');
                else
                    a.removeAttribute('aria-current');
            }
            const tab = top.querySelector('[data-pagetab="list"]');
            if (tab) {
                tab.textContent = runs ? 'Runs' : 'Agents';
                tab.setAttribute('href', LIST[kind]);
            }
        };
        const showList = (kind) => {
            const was = kinds.get(0), h = hostOf(kind);
            if (!listStops.has(kind))
                listStops.set(kind, mounts[kind]?.(h, []) || null);
            kinds.set(0, kind);
            stops.set(0, true);
            lastList = kind;
            syncBar(kind);
            if (was === kind)
                return;
            const old = was && hostOf(was);
            h.hidden = false;
            h.inert = false;
            if (!old)
                return;
            for (const a of [...old.getAnimations(), ...h.getAnimations()])
                a.cancel();
            if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
                old.hidden = true;
                return;
            }
            const t = tokens(h, 'room');
            old.inert = true;
            old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'ease-in', fill: 'forwards' }).finished.then((a) => { old.inert = false; if (kinds.get(0) !== was)
                old.hidden = true; a?.cancel?.(); }, () => { });
            h.animate([{ opacity: 0, transform: `translateY(${t.rise || 8}px)` }, { opacity: 1, transform: 'none' }], { duration: t.dur, easing: t.ease, delay: 60, fill: 'backwards' });
        };
        barQ.addEventListener('input', () => { const q = shown().querySelector('[data-q]'); if (q) {
            q.value = barQ.value;
            q.dispatchEvent(new Event('input', { bubbles: true }));
        } });
        barQ.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape')
            shown().querySelector('[data-q]')?.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, bubbles: true })); });
        barFilter.addEventListener('click', () => shown().querySelector('[data-filter]')?.click());
        lists.addEventListener('input', (e) => { if (e.target !== barQ && e.target.matches?.('[data-q]') && e.target.closest('.corp-list') === shown() && barQ.value !== e.target.value)
            barQ.value = e.target.value; });
        const narrowWatch = new MutationObserver(() => barFilter.classList.toggle('narrowed', !!shown().querySelector('[data-filter].narrowed')));
        narrowWatch.observe(lists, { subtree: true, attributes: true, attributeFilter: ['class'] });
        bar.addEventListener('click', (e) => {
            const a = e.target.closest('.ca-glyphseg a');
            if (!a)
                return;
            e.preventDefault();
            e.stopPropagation();
            const kind = (a.dataset.href || a.getAttribute('href') || '').endsWith('/history') ? 'runs' : 'people';
            if (kind === kinds.get(0))
                return;
            navigate(LIST[kind], { inPlace: true });
            showList(kind);
            drawKeys(0);
            strip.go('list', true);
        });
        const mountPage = (i, force = false) => {
            if (i < 0 || i >= CORP_PLACES.length)
                return;
            const id = CORP_PLACES[i].id, kind = id === 'list' ? (corpPlaceOf(globalThis.companyDemoLocation.pathname) === 'list' ? listKind(globalThis.companyDemoLocation.pathname) : lastList) : id;
            if (id === 'list')
                return showList(kind);
            if (stops.has(i) && !force)
                return;
            stops.get(i)?.();
            const host = sections[i].firstElementChild;
            host.replaceChildren();
            kinds.set(i, kind);
            stops.set(i, mounts[kind]?.(host, []) || null);
        };
        let later = 0, here = 0;
        const neighbours = (i) => { clearTimeout(later); later = setTimeout(() => { mountPage(i - 1); mountPage(i + 1); }, 600); };
        const drawKeys = (i) => { here = i; const id = CORP_PLACES[i].id; keys.innerHTML = keysFor(id, kinds.get(i) || lastList); };
        const strip = mountPageStrip({ scroller, wrap: top.querySelector('.k-pagestrip'), strip: top.querySelector('.k-pagestrip-tabs'), thumb: top.querySelector('.k-pagestrip-glass'),
            tabs: CORP_PLACES.map((p, i) => ({ id: p.id, el: top.querySelector(`[data-pagetab="${p.id}"]`), screen: sections[i] })),
            onCommit: (id, i) => { mountPage(i); neighbours(i); drawKeys(i); const href = hrefOf(id); if (globalThis.companyDemoLocation.pathname.replace(/\/$/, '') !== href.replace(/\/$/, ''))
                navigate(href, { inPlace: true }); },
            onFade: (v) => top.style.setProperty('--tf', v) });
        jane.addEventListener('click', () => openAskJane(jane));
        keys.addEventListener('click', (e) => {
            if (e.target.closest('[data-corp-drawer]'))
                return void openTools(e.target.closest('button'));
            if (e.target.closest('[data-corp-new]'))
                return void top.querySelector('[data-new-ticket]')?.click();
            if (e.target.closest('[data-corp-tests]')) {
                const run = sections[here].querySelector('[data-release-run]');
                if (run)
                    run.click();
                else
                    navigate(`${COMPANY}/releases`, { inPlace: true });
            }
        });
        return { view, top, strip, mountPage, neighbours, drawKeys, destroy() { clearTimeout(later); narrowWatch.disconnect(); strip.destroy(); for (const stop of [...stops.values(), ...listStops.values()])
                if (typeof stop === 'function')
                    stop(); stops.clear(); listStops.clear(); screen?.classList.remove('ph-corp'); } };
    };
    return {
        mount(view) {
            gen++;
            if (st && st.view !== view) {
                st.destroy();
                st = null;
            }
            const fresh = !st;
            if (fresh)
                st = build(view);
            const place = corpPlaceOf(globalThis.companyDemoLocation.pathname) || 'list', i = CORP_PLACES.findIndex((p) => p.id === place);
            if (place === 'list')
                lastList = listKind(globalThis.companyDemoLocation.pathname);
            st.mountPage(i);
            st.neighbours(i);
            st.drawKeys(i);
            st.strip.go(place, !fresh);
            const g = gen;
            return () => queueMicrotask(() => { if (g === gen && st) {
                st.destroy();
                st = null;
            } });
        },
    };
}
export const isCorpPlace = (path) => corpPlaceOf(path) !== null;
export { onRoute };
