import { APPS, appFor } from './app-catalog.js';
import { APPLICATIONS } from './app-contract.js';
import { SCREEN_PLACES } from './screen-registry.js';
import { GLYPHS } from './app-icons.js';
export const SPACES = [
    { id: 'you', name: 'You', places: ['today', 'jane', 'inbox', 'mail', 'vault', 'music', 'money', 'activity', 'usage', 'me', 'jane:design'] },
    { id: 'company', name: 'Corp', places: ['company', 'work', 'people', 'runs', 'now', 'picture', 'releases', 'long-runs', 'models', 'health', 'how', 'review', 'library', 'company-settings'] },
    { id: 'play', name: 'Play', places: ['games', 'zzz', 'zzz:plan', 'genshin', 'brown-dust-2', 'nikke'] },
    { id: 'pc', name: 'This PC', places: ['pc', 'tv', 'pc:timeline', 'pc:flagged', 'pc:power', 'pc:jobs', 'storage', 'apps'] },
];
const WORDS = {
    mail: 'email connected accounts mailbox originals attachments reminders',
    today: 'home today day start', jane: 'assistant voice talk ask', inbox: 'mail messages asks notifications needs me',
    usage: 'limits plans claude chatgpt budget spend credits', me: 'account settings profile motion preferences',
    company: 'agents team staff chat employees', work: 'tickets requests building shipped progress', people: 'agents people person chats staff employees team',
    runs: 'history sessions', releases: 'ships deploys ci merge live versions', "long-runs": 'longest sessions leaderboard', models: 'brains ai claude chatgpt', health: 'speed size slow', "company-settings": 'speed models memory connections', activity: 'recent updates history feed', "pc:flagged": 'trouble warnings errors failed', "pc:power": 'electricity watts cost', "pc:jobs": 'scheduled tasks automation', library: 'docs documents notes references files pictures pdfs links folders', how: 'process operating model map', review: 'week report weekly',
    games: 'play steam epic launchers', zzz: 'zenless zone zero dailies battery polychromes', nikke: 'goddess of victory outpost', genshin: 'genshin impact bettergi onedragon dailies',
    music: 'spotify songs listening now playing record podium history',
    money: 'finances banking transactions spending budgets categories recurrings bills subscriptions accounts investments copilot',
    pc: 'computer health cpu gpu tasks glassbox', tv: 'television samsung cleanframe home remote appearance preview', storage: 'drives disk folders space files', apps: 'installed widgets everything',
    'zzz:plan': 'zenless zone zero battery dailies tasks onedragon settings goals farming',
    'pc:timeline': 'computer history events crashes updates',
};
const parentFor = id => SCREEN_PLACES.find(p => p.id === id)?.parent || id;
export const spaceFor = (id, parent = parentFor(id)) => SPACES.find(s => s.places.includes(id) || s.places.includes(parent)) || { id: 'apps', name: 'Apps' };
const pathKey = path => path.endsWith('/') ? path.slice(0, -1) || '/' : path;
export function buildPlaces({ apps = APPS, screens = SCREEN_PLACES, applications = APPLICATIONS } = {}) {
    const byPath = new Map(apps.map(app => [pathKey(app.path), { ...app, words: WORDS[app.id] || '' }]));
    for (const screen of screens) {
        const key = pathKey(screen.path), app = apps.find(a => a.id === screen.parent);
        const prior = byPath.get(key);
        if (prior) {
            prior.words += ' ' + screen.name + ' ' + screen.words;
            continue;
        }
        const glyph = GLYPHS[screen.id] ? screen.id : screen.id.replaceAll(':', '-');
        byPath.set(key, { ...screen, sub: screen.id === 'zzz:plan' || !SPACES.some(s => s.places.includes(screen.id)), glyph: GLYPHS[glyph] ? glyph : screen.parent, icon: app?.icon || screen.parent, description: screen.description || app?.name || '', words: (WORDS[screen.id] || '') + ' ' + screen.words });
    }
    return [...byPath.values()].map(place => {
        const app = applications.find(a => a.id === (place.parent || place.id));
        return { ...place, space: spaceFor(place.id, place.parent || place.id).id, private: !!(app?.private || app?.locked || app?.enabled === false || place.private || place.locked) };
    });
}
export const PLACES = buildPlaces();
const words = s => String(s || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z0-9]+/g) || [];
export const placeNameMatches = (query, place) => { const q = words(query), name = words(place.name); return !!q.length && q.every(w => name.some(n => n.startsWith(w))); };
export function findPlaces(query, places = PLACES) {
    const q = words(query), phrase = q.join(' ');
    if (!q.length)
        return [];
    const score = place => {
        const name = words(place.name).join(' ');
        if (name === phrase)
            return 0;
        if (name.startsWith(phrase))
            return 1;
        if (placeNameMatches(query, place))
            return 2;
        if (name.includes(phrase))
            return 3;
        const haystack = words(place.name + ' ' + (place.description || '') + ' ' + place.words);
        return phrase.length >= 3 && q.every(w => haystack.some(n => n.startsWith(w))) ? 4 : 9;
    };
    return places.filter(p => !p.private && !p.locked).map(p => [p, score(p)]).filter(([, n]) => n < 9).sort((a, b) => a[1] - b[1]).map(([p]) => p);
}
export const DEFAULT_PINS = ['today', 'jane', 'company', 'library', 'games', 'zzz', 'pc', 'storage', 'usage'];
export const PIN_LIMIT = 9;
export const FULL_MESSAGE = 'Up to 9. Unpin one first.';
export const placeFor = path => PLACES.filter(p => SPACES.some(s => s.places.includes(p.id))).sort((a, b) => b.path.length - a.path.length).find(p => { const base = pathKey(p.path); return path === base || path.startsWith(base + '/'); }) || appFor(path);
export function savedPins(pins) {
    if (!Array.isArray(pins))
        return [...DEFAULT_PINS];
    const recover = id => PLACES.some(p => p.id === id) ? id
        : typeof id === 'string' && /^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$/.test(id) && APPS.some(p => p.id === id.split(':')[0]) ? id.split(':')[0] : null;
    return [...new Set(pins.map(recover).filter(Boolean))].slice(0, PIN_LIMIT);
}
export const SECTION_IDS = SPACES.map(s => s.id);
export function savedLayout(value = {}) {
    const sections = Array.isArray(value.sections) ? [...new Set(value.sections.filter(id => SECTION_IDS.includes(id)))] : [];
    const hidden = Array.isArray(value.hidden) ? [...new Set(value.hidden.filter(id => PLACES.some(p => p.id === id)))] : [];
    return { pins: savedPins(value.pins), sections: [...sections, ...SECTION_IDS.filter(id => !sections.includes(id))], hidden };
}
