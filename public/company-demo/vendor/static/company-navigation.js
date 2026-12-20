import { glyph } from './app-icons.js';
import { SCREEN_ROUTES } from './screen-registry.js';
const GEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
const PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
export const COMPANY = '/apps/company';
export const CORP = 'Corp';
export const companyBase = (path = '') => /^\/apps\/company(?:\/(?:people|history))?\/?$/.test(path);
export function companyParent(path = '') {
    path = path.replace(/\/+$/, '');
    if (/^\/company\/agents\//.test(path))
        return `${COMPANY}/${/^\/company\/agents\/[0-9a-f-]{36}$/.test(path) ? 'history' : 'people'}`;
    if (!/^\/apps\/company(?:\/|$)/.test(path))
        return null;
    if (companyBase(path))
        return '/';
    if (/^\/apps\/company\/S\d+\/mail$/i.test(path))
        return path.slice(0, -5);
    if (/^\/apps\/company\/(?:S\d+|JANE)$/i.test(path))
        return `${COMPANY}/people`;
    if (/^\/apps\/company\/long-runs$/.test(path))
        return `${COMPANY}/history`;
    if (/^\/apps\/company\/health\/check\//.test(path))
        return `${COMPANY}/health`;
    if (/^\/apps\/company\/health\/motion\//.test(path)) {
        let view;
        try {
            view = decodeURIComponent(path.slice(path.lastIndexOf('/') + 1)).split('|').at(-1);
        }
        catch { }
        return `${COMPANY}/health/smoothness${['phone', 'ipad', 'desktop'].includes(view) ? '/' + view : ''}`;
    }
    if (/^\/apps\/company\/(?:work|history|settings|how|review|health|long-runs)\//.test(path))
        return path.slice(0, path.lastIndexOf('/'));
    return `${COMPANY}/${listView() === 'runs' ? 'history' : 'people'}`;
}
export function companyBarTitle(path = '') {
    if (!/^\/apps\/company(?:\/|$)/.test(path))
        return null;
    const route = SCREEN_ROUTES.find(r => r.app === 'company' && r.pattern.test(path));
    if (route?.id === 'company:chat')
        return null;
    return ({ 'company:settings': 'Settings', 'company:people': 'Agents', 'company:search': 'Search', 'company:mail': 'Mail' })[route?.id]
        || route?.places[0]?.name || 'Work';
}
export function companySection(path = '') {
    if (/^\/apps\/company\/search(?:\/|$)/.test(path))
        return 'work';
    if (/^\/apps\/company\/library(?:\/|$)/.test(path))
        return 'library';
    if (/^\/apps\/company\/how(?:\/|$)/.test(path))
        return 'how';
    if (/^\/apps\/company\/review(?:\/|$)/.test(path))
        return 'review';
    if (/^\/apps\/company\/models(?:\/|$)/.test(path))
        return 'models';
    if (/^\/apps\/company\/health(?:\/|$)/.test(path))
        return 'health';
    if (/^\/apps\/company\/(?:history|long-runs)(?:\/|$)/.test(path))
        return 'runs';
    if (/^\/apps\/company\/settings/.test(path))
        return 'settings';
    if (/^\/apps\/company\/(?:people|S\d+|JANE)(?:\/|$)/i.test(path) || /^\/company\/agents\//.test(path))
        return 'people';
    return 'work';
}
export function companyTitle() {
    return `<header class="k-largetitle ca-title"><h1>${CORP}</h1></header>`;
}
export function companyDoors(selected = 'work') {
    const door = (key, href, icon, label) => `<a href="${href}" data-link${selected === key ? ' aria-current="page"' : ''}><span class="k-icon-tile sm">${icon}</span><b>${label}</b></a>`;
    return `<nav class="k-doors ca-doors" aria-label="About the company">${door('search', `${COMPANY}/search`, glyph('library'), 'Search')}${door('library', '/library', glyph('library'), 'Library', 'Every document')}${door('how', `${COMPANY}/how`, glyph('how'), 'How it works', 'Team, rules, flow')}${door('review', `${COMPANY}/review`, glyph('review'), 'Weekly review', 'The week and its cost')}${door('models', `${COMPANY}/models`, glyph('models'), 'Models', 'What we run')}${door('health', `${COMPANY}/health`, glyph('health'), 'Health', 'Speed and size')}</nav>`;
}
const LIST_VIEW = 'ca-list';
let listFallback = 'chats';
export function listView(path = '') {
    const section = companySection(path);
    if (section === 'runs' || section === 'people') {
        const view = section === 'runs' ? 'runs' : 'chats';
        try {
            localStorage.setItem(LIST_VIEW, view);
        }
        catch {
            listFallback = view;
        }
        return view;
    }
    try {
        return localStorage.getItem(LIST_VIEW) === 'runs' ? 'runs' : 'chats';
    }
    catch {
        return listFallback;
    }
}
export function setListView(view) {
    view = view === 'runs' ? 'runs' : 'chats';
    try {
        localStorage.setItem(LIST_VIEW, view);
    }
    catch {
        listFallback = view;
    }
}
export const showsSwitch = (path = '') => ['people', 'runs'].includes(companySection(path));
export function companyNav(selected = 'people', { doors = false, work = false } = {}) {
    const tab = (key, href, label) => `<a href="${href}" data-link${selected === key ? ' aria-current="page"' : ''}>${label}</a>`;
    return `<div class="ca-navrow"><nav class="k-seg well ca-seg" aria-label="Show in the list">${tab('people', `${COMPANY}/people`, 'Agents')}${tab('runs', `${COMPANY}/history`, 'Runs')}</nav>${work ? workDoor('') : ''}</div>${doors && selected === 'work' ? companyDoors(selected) : ''}`;
}
const WORK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M8.5 5V3.5M15.5 5V3.5M7.5 10.5h9M7.5 14.5h6"/></svg>';
const FOOT = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const FOOT_GEAR = FOOT(`<g transform="translate(1.68 1.68) scale(0.86)" stroke-width="1.86">${GEAR.replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>`);
const FOOT_WORK = FOOT('<rect x="3.6" y="5.2" width="16.8" height="15" rx="2.6"/><path d="M8.4 3.4v3.4M15.6 3.4v3.4M7.6 11h8.8M7.6 15h5.6"/>');
const FOOT_RELEASES = FOOT('<circle cx="6" cy="6" r="2.6"/><path d="M6 8.6v12"/><circle cx="18" cy="18" r="2.6"/><path d="m14.6 9-3-3 3-3"/><path d="M11.6 6h4.4a2 2 0 0 1 2 2v7.4"/>');
const workDoor = (path, foot = false) => `<a class="k-icon-btn ${foot ? 'ca-foot-glyph' : 'filled ca-work'}" href="${COMPANY}/work" data-link aria-label="Work"${companySection(path) === 'work' ? ' aria-current="page"' : ''}>${foot ? FOOT_WORK : WORK_ICON}</a>`;
const FOOT_NOW = FOOT('<path d="M3 12h4l2.5-6 5 12 2.5-6h4"/>');
const nowDoor = (path) => `<a class="k-icon-btn ca-foot-glyph ca-now" href="${COMPANY}/now" data-link aria-label="Now"${/^\/apps\/company\/now(?:\/|$)/.test(path) ? ' aria-current="page"' : ''}>${FOOT_NOW}</a>`;
const releasesDoor = (path) => `<a class="k-icon-btn ca-foot-glyph ca-releases" href="${COMPANY}/releases" data-link aria-label="Releases"${companySection(path) === 'releases' ? ' aria-current="page"' : ''}>${FOOT_RELEASES}</a>`;
const gear = (path, foot = false) => `<a class="k-icon-btn ca-gear" href="${COMPANY}/settings" data-link aria-label="${CORP} settings"${companySection(path) === 'settings' ? ' aria-current="page"' : ''}>${foot ? FOOT_GEAR : GEAR}</a>`;
export const companyActions = (_path = '') => '';
export const companyFoot = (path = '') => `<footer class="ca-sidefoot" aria-label="${CORP} tools">${gear(path, true)}${releasesDoor(path)}${nowDoor(path)}${workDoor(path, true)}</footer>`;
export function workLight(people = []) {
    const here = people.filter((p) => p.status !== 'retired');
    const asks = here.filter((p) => !p.working && ((p.waiting && p.wait?.ask) || p.wait?.wake === 'kaush')).length;
    const looks = here.reduce((n, p) => n + (p.proposals?.length || 0), 0);
    const words = [asks ? `${asks} waiting on your answer` : '', looks ? `${looks} ${looks === 1 ? 'proposal' : 'proposals'} to see` : ''].filter(Boolean).join(' · ');
    return !asks && !looks ? null : { lit: asks && looks ? 'live' : '', tone: asks && looks ? 'both' : asks ? 'warn' : 'proposal', words };
}
export const NEW_TICKET = `<button class="k-icon-btn" type="button" data-new-ticket aria-label="New ticket or bug report">${PLUS}</button>`;
const GLYPH = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const AGENTS_GLYPH = GLYPH('<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="16.8" cy="9.5" r="2.5"/><path d="M15.6 14.2c2.6-.4 4.4 1.3 4.9 4.3"/>');
const RUNS_GLYPH = GLYPH('<path d="M3 17.5c2.2 0 2.8-5 5-5s2.6 3 4.6 3 2.4-7 4.8-7c1.6 0 2.4 3.2 3.6 3.2"/><path d="M3 20.5h18"/>');
export function corpSwitch(selected = 'people') {
    const tab = (key, href, label, glyphHtml) => `<a href="${href}" data-link data-haptic-action="page-tab" aria-label="${label}" data-tip="${label}"${selected === key ? ' aria-current="page"' : ''}>${glyphHtml}</a>`;
    return `<nav class="k-seg well ca-seg ca-glyphseg" aria-label="Show in the list">${tab('people', `${COMPANY}/people`, 'Agents', AGENTS_GLYPH)}${tab('runs', `${COMPANY}/history`, 'Runs', RUNS_GLYPH)}</nav>`;
}
