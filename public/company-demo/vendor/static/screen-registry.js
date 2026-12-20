import { SETTINGS_PAGES } from './settings-schema.js';
export const JANE_SETTINGS_ROOMS = [['brain', 'Brain'], ['voice', 'Voice'], ['personality', 'Style'], ['notifications', 'Speech and sounds'], ['mind', 'Her mind'], ['resources', 'Running on this PC'], ['keys', 'Cost and credits'], ['device', 'This device'], ['kaushos', 'KaushOS'], ['design', 'Design system']];
export const COMPANY_SETTINGS_ROOMS = [['speed', 'Speed'], ['models', 'Models'], ['compaction', 'Memory'], ['storage', 'Storage'], ['connections', 'Connections'], ['github', 'GitHub']];
export const PC_ROOMS = [['', 'Health'], ['games', 'Games running'], ['controls', 'PC & TV'], ['private-route', 'Private route'], ['automations', 'Automations'], ['jobs', 'Scheduled jobs'], ['flagged', 'Flagged'], ['timeline', 'Timeline'], ['power', 'Power'], ['settings', 'Settings']];
export const STORAGE_ROOMS = [['games', 'Games'], ['folders', 'Folders'], ['managed', 'Apps and saved data'], ['space', 'Free up space'], ['agents', 'The agents’ home'], ['growth', 'Over time'], ['cleanup', 'Unused screenshots']];
const DESCRIPTIONS = { "work": "What the agents are building", "people": "Chat with any agent", "runs": "Every session, as it ran", "how": "How the company runs", "review": "The company’s week", "releases": "What goes live, and how it went", "long-runs": "The longest sessions", "models": "Which brain does what", "health": "How fast the company runs", "company-settings": "Speed, models, memory, connections", "activity": "What happened lately, everywhere", "zzz:plan": "Battery and daily tasks for the next run", "pc:timeline": "What happened on your PC", "pc:flagged": "Signs of trouble on the PC", "pc:power": "What the PC draws and costs", "pc:jobs": "Every job and its next run" };
const p = (id, name, path, words = '') => ({ id, name: ({ 'pc:flagged': 'Flagged', 'pc:power': 'Power and cost', 'pc:jobs': 'Scheduled jobs' })[id] || name, path, words, description: DESCRIPTIONS[id] || '' });
const GAME_NAMES = { zzz: 'ZZZ', genshin: 'Genshin', 'brown-dust-2': 'Brown Dust 2', nikke: 'NIKKE' };
const game = (app, page, label, words) => p(app + (page ? ':' + page.replaceAll('/', ':') : ''), GAME_NAMES[app] + ' ' + label, '/apps/' + app + (page ? '/' + page : ''), words + ' ' + app + ' ' + label);
const storagePlaces = (base, prefix, label) => STORAGE_ROOMS.map(([id, name]) => p(prefix + id, label + name, base + '/' + id, 'storage disk folders space ' + id));
const route = (id, app, pattern, places) => ({ id, app, pattern, places });
export const SCREEN_ROUTES = [
    route('mail', 'mail', /^\/apps\/mail(?:\/read\/([a-z][a-z0-9_-]{0,63})\/([a-zA-Z0-9_-]{1,200}))?\/?$/, [p('mail', 'Mail', '/apps/mail', 'email connected accounts inbox archive pins reminders search')]),
    route("home", "today", /^\/$/, [p('today', 'Home', '/', 'today day start')]),
    route("inbox", "inbox", /^\/inbox(?:\/([^/]+))?$/, [p('inbox', 'Inbox', '/inbox', 'mail messages asks notifications shipped deliveries surveys')]),
    route("inbox:shipment", "inbox", /^\/inbox\/shipped\/(\d{4}-\d{2}-\d{2}-[a-z0-9-]+)$/, [p('inbox', 'Inbox', '/inbox', 'shipped deliveries')]),
    route("inbox:survey", "inbox", /^\/survey\/(\d{4}-\d{2}-\d{2}-[\w-]+)$/, [p('inbox', 'Inbox', '/inbox', 'survey check-in design feedback')]),
    route("company:work", "company", /^\/apps\/company\/work(?:\/(\d{4}-\d{2}-\d{2}-[a-z0-9-]+))?$/, [p('work', 'Work', '/apps/company/work', 'tickets requests building shipped progress')]),
    route("library", "library", /^\/library(?:\/([\w./ %-]+))?$/, [p('library', 'Library', '/library', 'docs documents notes references files pictures pdfs links folders taste handbook memories')]),
    route("company:how", "company", /^\/apps\/company\/how(?:\/(rules|flow|upgrades))?$/, [p('how', 'How it works', '/apps/company/how', 'process operating model map'), p('company:rules', 'Company rules', '/apps/company/how/rules', 'policy handbook'), p('company:flow', 'Company flow', '/apps/company/how/flow', 'process diagram'), p('company:upgrades', 'Company upgrades', '/apps/company/how/upgrades', 'change improvement outcomes ledger')]),
    route("company:review", "company", /^\/apps\/company\/review(?:\/(\d{4}-\d{2}-\d{2}))?$/, [p('review', 'Weekly review', '/apps/company/review', 'week report')]),
    route("company:long-runs", "company", /^\/apps\/company\/long-runs(?:\/(lr-[\w-]+))?$/, [p('long-runs', 'Long runs', '/apps/company/long-runs', 'longest sessions leaderboard')]),
    route("company:picture", "company", /^\/apps\/company\/picture$/, [p('picture', 'Full picture', '/apps/company/picture', 'everything running waiting blocked processes threads slots holds')]),
    route("company:now", "company", /^\/apps\/company\/now$/, [p('now', 'Now', '/apps/company/now', 'scheduler board seats next waiting who is working')]),
    route("company:releases", "company", /^\/apps\/company\/releases$/, [p('releases', 'Releases', '/apps/company/releases', 'ships deploys ci merge live versions')]),
    route("company:models", "company", /^\/apps\/company\/models$/, [p('models', 'Models', '/apps/company/models', 'brains ai claude chatgpt')]),
    route("company:search", "company", /^\/apps\/company\/search$/, [p('company:search', 'Company search', '/apps/company/search', 'agents people work records')]),
    route("company:health", "company", /^\/apps\/company\/health(?:\/([^/]+))?(?:\/([^/]+))?$/, [p('health', 'Health', '/apps/company/health', 'engineering speed size slow measurements')]),
    route("company:people", "company", /^\/apps\/company\/people$/, [p('people', 'Agents', '/apps/company/people', 'agents chats staff employees team')]),
    route("company:settings", "company", /^\/apps\/company\/settings(?:\/(speed|connections|models|compaction|storage|github))?$/, [p('company-settings', 'Corp settings', '/apps/company/settings', 'speed models memory storage connections github backup'), ...COMPANY_SETTINGS_ROOMS.map(([id, label]) => p('company-settings:' + id, 'Company ' + label, '/apps/company/settings/' + id, id + ' settings'))]),
    route("company:runs", "company", /^\/apps\/company\/history(?:\/(run-[\w-]+|week))?$/, [p('runs', 'Runs', '/apps/company/history', 'history sessions')]),
    route("company:mail", "company", /^\/apps\/company\/(S\d+|s\d+)\/mail$/, [p('people', 'Agents', '/apps/company/people', 'agents mail staff team')]),
    route("company:chat", "company", /^\/apps\/company\/(S\d+|s\d+|JANE|jane)$/, [p('people', 'Agents', '/apps/company/people', 'agents chats staff employees team')]),
    route("company:thread", "company", /^\/company\/agents\/([0-9a-f-]{36})$/, [p('runs', 'Runs', '/apps/company/history', 'threads sessions')]),
    route("company:employee", "company", /^\/company\/agents\/([a-z][a-z0-9-]*)$/, [p('people', 'Agents', '/apps/company/people', 'agents employee profiles staff')]),
    route("usage", "usage", /^\/usage$/, [p('usage', 'Usage', '/usage', 'limits plans claude chatgpt budget spend credits')]),
    route("apps", "apps", /^\/apps$/, [p('apps', 'All apps', '/apps', 'installed widgets everything')]),
    route("games", "games", /^\/games(?:\/([\w-]+))?$/, [p('games', 'Games', '/games', 'play steam epic launchers')]),
    route("pc", "pc", /^\/pc(?:\/.*)?$/, [...PC_ROOMS.map(([id, label]) => p(id ? 'pc:' + id : 'pc', id ? 'PC ' + label : 'PC', '/pc' + (id ? '/' + id : ''), 'computer cpu gpu health ' + id + (id === 'jobs' ? ' scheduled tasks automation' : '')))]),
    route("activity", "today", /^\/activity$/, [p('activity', 'Activity', '/activity', 'recent updates history feed')]),
    route("me:motion", "me", /^\/me\/motion$/, [p('me:motion', 'How things move', '/me/motion', 'motion lab animations rise focus springy preferences')]),
    route("me:knows", "me", /^\/me\/knows$/, [p('me:knows', 'What the company knows about you', '/me/knows', 'preferences decisions saved knowledge memory')]),
    route("me", "me", /^\/me(?:\/.*)?$/, [p('me', 'Account', '/me', 'profile me overview settings')]),
    route("settings", "me", /^\/settings(?:\/(you|jane|look|company|apps|system)(?:\/([a-z-]+))?(?:\/([a-z0-9_-]+))?)?\/?$/, [p('settings', 'Settings', '/settings', 'preferences device jane company apps system'), ...SETTINGS_PAGES.map(s => p('settings:' + s.group + ':' + s.key, s.title, s.path, s.purpose))]),
    route("jane:design", "jane", /^\/jane\/settings\/design$/, [p('jane:design', 'Design system', '/jane/settings/design', 'design components parts styles tokens materials typography')]),
    route("jane:settings", "jane", /^\/jane\/settings(?:\/devices\/([a-f0-9]{20})|\/voices\/([a-z][a-z0-9_]*)|\/(brain|voice|personality|notifications|sounds|mind|keys|device|kaushos))?$/, [p('jane:settings', 'Jane settings', '/jane/settings', 'assistant preferences'), ...JANE_SETTINGS_ROOMS.filter(([id]) => id !== 'design').map(([id, label]) => p('jane:' + id, label, id === 'resources' ? '/jane/settings?room=resources' : '/jane/settings/' + id, 'jane settings ' + id)), ...['butler', 'butler_flirty'].map(id => p('jane:voice:' + id, id === 'butler' ? 'Standard voice' : 'Personal voice', '/jane/settings/voices/' + id, 'jane voice candidates preview'))]),
    route("jane:activity", "jane", /^\/jane\/activity$/, [p('jane:activity', 'Jane activity', '/jane/activity', 'assistant actions results undo background work')]),
    route("jane:library", "jane", /^\/jane\/library(?:\/([\w./ %-]+))?$/, [p('jane:library', 'Jane library', '/jane/library', 'assistant saved knowledge memories documents')]),
    route("jane:next", "jane", /^\/jane\/next(?:\/(new|weather|studio|\d{8}-\d{6}-[a-f0-9]{4}))?$/, [p('jane:next', 'Jane, new app', '/jane/next', 'assistant new shell preview')]),
    route("jane:classic", "jane", /^\/jane\/classic(?:\/(new|\d{8}-\d{6}-[a-f0-9]{4}))?$/, [p('jane:classic', 'Jane, old app', '/jane/classic', 'unleashed pictures old chat classic')]),
    route("jane", "jane", /^\/(?:chat|jane)(?:\/(new|weather|studio|companion|\d{8}-\d{6}-[a-f0-9]{4}))?$/, [p('jane', 'Jane', '/jane', 'assistant voice talk ask chat new conversation'), p('jane:weather', 'Weather', '/jane/weather', 'weather forecast rain temperature sky'), p('jane:studio', 'Studio', '/jane/studio', 'pictures make draw image generation studio')]),
    route("zzz:events", "zzz", /^\/apps\/zzz\/events(?:\/([\w-]+))?\/?$/, [game('zzz', 'events', 'Events', 'events calendar')]),
    route("zzz:pulls", "zzz", /^\/apps\/zzz\/pulls\/?$/, [game('zzz', 'pulls', 'Pulls', 'wishes history banners')]),
    route("zzz:day", "zzz", /^\/apps\/zzz\/day(?:\/(\d{4}-\d\d-\d\d))?\/?$/, [game('zzz', 'day', 'Day', 'daily history runs')]),
    route("zzz:station", "zzz", /^\/apps\/zzz(?:\/(plan|stock|resources)(?:\/([\w-]+))?)?\/?$/, [game('zzz', '', 'Today', 'home daily'), game('zzz', 'plan', 'Plan', 'battery dailies farming tasks onedragon settings goals material goals upgrade materials'), game('zzz', 'stock', 'Stock', 'inventory resources balances')]),
    route("zzz:account", "zzz", /^\/apps\/zzz\/account(?:\/agents\/(\d+))?\/?$/, [game('zzz', 'account', 'Account', 'agents collection roster characters')]),
    route("genshin:today", "genshin", /^\/apps\/genshin\/?$/, [game('genshin', '', 'Today', 'home daily')]),
    route("genshin:plan", "genshin", /^\/apps\/genshin\/plan\/?$/, [game('genshin', 'plan', 'Plan', 'resin farming dailies tasks')]),
    route("genshin:stock", "genshin", /^\/apps\/genshin\/stock\/?$/, [game('genshin', 'stock', 'Stock', 'inventory resources balances')]),
    route("genshin:events", "genshin", /^\/apps\/genshin\/events\/?$/, [game('genshin', 'events', 'Events', 'calendar banners')]),
    route("genshin:account", "genshin", /^\/apps\/genshin\/account\/?$/, [game('genshin', 'account', 'Account', 'traveler characters roster collection')]),
    route("genshin:character", "genshin", /^\/apps\/genshin\/account\/characters\/(\d+)\/?$/, [game('genshin', 'account', 'Account', 'characters roster details')]),
    route("genshin:connections", "genshin", /^\/apps\/genshin\/account\/connections\/?$/, [game('genshin', 'account/connections', 'Connections', 'account connection servers')]),
    route("genshin:legacy", "genshin", /^\/apps\/genshin(?:\/(plan|stock|schedule|weekly|events|pulls|runs|setup|capabilities)(?:\/([\w-]+))?)?\/?$/, ['runs', 'setup', 'capabilities'].map(id => game('genshin', id, id[0].toUpperCase() + id.slice(1), 'automation settings history'))),
    route("bd2:plan", "brown-dust-2", /^\/apps\/brown-dust-2\/plan\/?$/, [game('brown-dust-2', 'plan', 'Plan', 'tasks farming daily goals')]),
    route("bd2:bag", "brown-dust-2", /^\/apps\/brown-dust-2\/bag\/?$/, [game('brown-dust-2', 'bag', 'Stock', 'bag inventory items resources gear')]),
    route("bd2:events", "brown-dust-2", /^\/apps\/brown-dust-2\/events\/?$/, [game('brown-dust-2', 'events', 'Events', 'calendar banners')]),
    route("bd2:collection", "brown-dust-2", /^\/apps\/brown-dust-2\/collection\/?$/, [game('brown-dust-2', 'collection', 'Account', 'collection roster characters costumes')]),
    route("bd2:character", "brown-dust-2", /^\/apps\/brown-dust-2\/account\/characters\/(\d{4,6})\/?$/, [game('brown-dust-2', 'collection', 'Collection', 'characters details roster costumes')]),
    route("bd2:viewer", "brown-dust-2", /^\/apps\/brown-dust-2\/account\/viewer\/?$/, [game('brown-dust-2', 'account/viewer', 'Viewer', 'character appearance animation costumes')]),
    route("bd2:account", "brown-dust-2", /^\/apps\/brown-dust-2\/account(?:\/(roster|costumes|gear|items|resources|progress|catalog|finds))?\/?$/, ['progress', 'catalog', 'finds'].map(id => game('brown-dust-2', 'account/' + id, ({ progress: 'Progress', catalog: 'Catalog', finds: 'Recent finds' })[id], 'collection account'))),
    route("bd2:daily", "brown-dust-2", /^\/apps\/brown-dust-2\/automation\/schedule\/?$/, [game('brown-dust-2', 'automation/schedule', 'Schedule', 'daily automation timing run preparation tv launch')]),
    route("bd2:automation", "brown-dust-2", /^\/apps\/brown-dust-2\/automation(?:\/(tasks|farming|events|setup))?\/?$/, ['farming', 'setup'].map(id => game('brown-dust-2', 'automation/' + id, id === 'farming' ? 'Farming' : 'Automation setup', 'tasks settings automation'))),
    route("bd2:legacy", "brown-dust-2", /^\/apps\/brown-dust-2\/(tasks|events|runs|setup)\/?$/, [game('brown-dust-2', 'runs', 'Runs', 'history daily results'), game('brown-dust-2', 'setup', 'Setup', 'connection capability checks')]),
    route("bd2:today", "brown-dust-2", /^\/apps\/brown-dust-2\/?$/, [game('brown-dust-2', '', 'Today', 'home daily')]),
    route("nikke:lobby", "nikke", /^\/apps\/nikke\/?$/, [game('nikke', '', 'Lobby', 'home today account')]),
    route("nikke:roster", "nikke", /^\/apps\/nikke\/nikkes\/?$/, [game('nikke', 'nikkes', 'Nikkes', 'characters roster collection')]),
    route("nikke:character", "nikke", /^\/apps\/nikke\/nikkes\/(\d+)\/?$/, [game('nikke', 'nikkes', 'Nikkes', 'character details costumes')]),
    route("nikke:viewer", "nikke", /^\/apps\/nikke\/nikkes\/(\d+)\/viewer\/?$/, [game('nikke', 'nikkes', 'Nikkes', 'appearance viewer models animation')]),
    route("nikke:events", "nikke", /^\/apps\/nikke\/events\/?$/, [game('nikke', 'events', 'Events', 'calendar banners')]),
    route("music", "music", /^\/apps\/music(?:\/(keep|history|library)(?:\/(playlist|album|artist|songs)(?:\/([A-Za-z0-9]{1,64}))?)?)?\/?$/, [p('music', 'Music', '/apps/music', 'spotify songs now playing record listen'), p('music:library', 'Music Library', '/apps/music/library', 'library playlists liked songs albums artists search'), p('music:keep', 'Music Keep', '/apps/music/keep', 'podium on repeat shelves favourites keep'), p('music:history', 'Music History', '/apps/music/history', 'listening history plays story')]),
    route("storage", "storage", /^\/apps\/storage(?:\/(f|agents|filesystem|growth|cleanup|games|folders|managed|space)(?:\/([^/]+))?)?\/?$/, [p('storage', 'Storage', '/apps/storage', 'drives disk folders space files'), ...storagePlaces('/apps/storage', 'storage:', '')]),
];
const byId = new Map(SCREEN_ROUTES.map(r => [r.id, r]));
export function routePattern(id) { const route = byId.get(id); if (!route)
    throw new Error('Unknown screen route: ' + id); return route.pattern; }
export const APP_NAVIGATION = {
    "zzz": [
        { href: '/apps/zzz', label: 'Today', icon: 'today', match: /^\/apps\/zzz\/?(?:(?:day(?:\/[\d-]+)?|events(?:\/[\w-]+)?)\/?)?$/ },
        { href: '/apps/zzz/plan', label: 'Plan', icon: 'plan', match: /^\/apps\/zzz\/plan(?:\/|$)/ },
        { href: '/apps/zzz/account', label: 'Account', icon: 'me', match: /^\/apps\/zzz\/(?:account(?:\/|$)|(?:stock|pulls|resources\/[\w-]+)\/?$)/ },
    ],
    "music": [
        { href: '/apps/music', label: 'Now', icon: 'record', match: /^\/apps\/music\/?$/ },
        { href: '/apps/music/library', label: 'Library', icon: 'crate', match: /^\/apps\/music\/library(?:\/|$)/ },
        { href: '/apps/music/keep', label: 'Keep', icon: 'keep', match: /^\/apps\/music\/keep(?:\/|$)/ },
        { href: '/apps/music/history', label: 'History', icon: 'history', match: /^\/apps\/music\/history(?:\/|$)/ },
    ],
    "genshin": [
        { href: '/apps/genshin/', label: 'Today', icon: 'today', match: /^\/apps\/genshin\/?$/ },
        { href: '/apps/genshin/plan', label: 'Plan', icon: 'plan', match: /^\/apps\/genshin\/(plan|setup|capabilities)(?:\/|$)/ },
        { href: '/apps/genshin/stock', label: 'Stock', icon: 'archive', match: /^\/apps\/genshin\/(stock|pulls)(?:\/|$)/ },
        { href: '/apps/genshin/events', label: 'Events', icon: 'clock', match: /^\/apps\/genshin\/events(?:\/|$)/ },
        { href: '/apps/genshin/account', label: 'Account', icon: 'me', match: /^\/apps\/genshin\/account(?:\/|$)/ },
    ],
    "brown-dust-2": [
        { href: '/apps/brown-dust-2/', label: 'Today', icon: 'today', match: /^\/apps\/brown-dust-2\/?$|^\/apps\/brown-dust-2\/runs(?:\/|$)/ },
        { href: '/apps/brown-dust-2/plan', label: 'Plan', icon: 'plan', match: /^\/apps\/brown-dust-2\/(?:plan|automation|tasks|daily|setup)(?:\/|$)/ },
        { href: '/apps/brown-dust-2/bag', label: 'Stock', icon: 'archive', match: /^\/apps\/brown-dust-2\/bag(?:\/|$)/ },
        { href: '/apps/brown-dust-2/events', label: 'Events', icon: 'clock', match: /^\/apps\/brown-dust-2\/events(?:\/|$)/ },
        { href: '/apps/brown-dust-2/collection', label: 'Account', icon: 'me', match: /^\/apps\/brown-dust-2\/(?:collection|account)(?:\/|$)/ },
    ],
    "nikke": [
        { href: '/apps/nikke', label: 'Today', icon: 'today', match: /^\/apps\/nikke\/?$/ },
        { href: '/apps/nikke/events', label: 'Events', icon: 'clock', match: /^\/apps\/nikke\/events/ },
        { href: '/apps/nikke/nikkes', label: 'Account', icon: 'me', match: /^\/apps\/nikke\/nikkes/ },
    ],
};
export const appPlaces = id => APP_NAVIGATION[id] || [];
export const SCREEN_PLACES = [
    ...SCREEN_ROUTES.flatMap(route => route.places.map(place => ({ ...place, parent: route.app, route: route.id, sub: true }))),
    ...Object.entries(APP_NAVIGATION).flatMap(([app, places]) => places.filter(place => place.href).map(place => {
        const page = place.href.replace(new RegExp('^/apps/' + app), '').replace(/^\/+|\/+$/g, '');
        return { ...game(app, page, place.label, place.label), parent: app, sub: true };
    })),
];
