import { fullApps, hostedApps, standaloneApps } from './app-contract.js';
import { GLYPHS } from './app-icons.js';
export const APPS = [
    { id: 'today', name: 'Home', path: '/', icon: 'today', description: 'Jane and your day', match: /^\/$/ },
    { id: 'jane', name: 'Jane', path: '/jane', icon: 'chat', description: 'Your assistant', match: /^\/(?:jane|chat)(?:\/|$)/ },
    { id: 'company', name: 'Corp', path: '/apps/company', icon: 'company', description: 'Talk to the agents. See what ships.', match: /^\/(?:company(?:\/|$)|apps\/company(?:\/|$))/ },
    { id: 'library', name: 'Library', path: '/library', icon: 'library', description: 'Every document, picture and link', match: /^\/library(?:\/|$)/ },
    { id: 'games', name: 'Games', path: '/games', icon: 'games', description: 'Your games and ZZZ Station', match: /^\/games(?:\/|$)/ },
    ...[...fullApps(), ...hostedApps(), ...standaloneApps()].map((a) => ({ id: a.id, name: a.name, path: a.entry, icon: GLYPHS[a.id] ? a.id : a.icon, description: a.description, match: new RegExp(`^${a.entry.slice(0, -1)}(?:/|$)`) })),
    { id: 'inbox', name: 'Inbox', path: '/inbox', icon: 'inbox', description: 'Messages and things that need you', match: /^\/(?:inbox|survey)(?:\/|$)/ },
    { id: 'usage', name: 'Usage', path: '/usage', icon: 'brain', description: 'Plans, limits and activity', match: /^\/usage(?:\/|$)/ },
    { id: 'pc', name: 'PC', path: '/pc', icon: 'pc', description: 'Health, tasks and storage', match: /^\/pc(?:\/|$)/ },
    { id: 'me', name: 'Account', path: '/me', icon: 'me', description: 'Your overview and settings', match: /^\/me(?:\/|$)/ },
    { id: 'apps', name: 'All apps', path: '/apps', icon: 'apps', description: 'Installed apps and widgets', match: /^\/(?:apps|more)(?:\/|$)/ },
];
export const appFor = (path) => APPS.find(app => app.match.test(path)) || APPS[0];
