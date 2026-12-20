export const APPLICATIONS = [
    { id: 'mail', name: 'Mail', description: 'Read connected mail and keep local reminders', icon: 'mail', mode: 'document', entry: '/apps/mail/', script: '/company-demo/vendor/static/mail-app.js', style: '/company-demo/vendor/static/mail-reader.css', widgets: [], apis: ['/api/mail/status', '/api/mail/mailbox', '/api/mail/actions', '/api/mail/sync', '/api/mail/undo'] },
    { id: 'brown-dust-2', name: 'Brown Dust 2', description: 'Choose tasks, review your plan and follow each test', icon: '/apps/brown-dust-2/icon-192.png', mode: 'document', entry: '/apps/brown-dust-2/', script: '/company-demo/vendor/static/brown-dust-2-app.js', style: '/company-demo/vendor/static/bd2-app.css',
        widgets: [], apis: ['/api/brown-dust-2', '/api/brown-dust-2/check', '/api/brown-dust-2/plan', '/api/brown-dust-2/run', '/api/brown-dust-2/finish', '/api/brown-dust-2/stop', '/api/brown-dust-2/history', '/api/brown-dust-2/resources', '/api/brown-dust-2/finds', '/api/brown-dust-2/daily', '/api/brown-dust-2/events', '/api/brown-dust-2/account'],
        automation: { adapter: 'brown-dust-2', runner: 'game-automation', schedule: '/api/brown-dust-2/daily', history: '/api/brown-dust-2/history', admission: '/api/brown-dust-2/check' } },
    { id: 'nikke', name: 'NIKKE', description: 'Your account, Nikkes and appearances', icon: '/company-demo/vendor/static/nikke-mark.svg', mode: 'document', entry: '/apps/nikke/', script: '/company-demo/vendor/static/nikke-app.js', style: '/company-demo/vendor/static/nikke-app.css',
        accountOnly: true, widgets: [], apis: ['/api/nikke', '/api/nikke/account', '/api/nikke/catalog', '/api/nikke/characters', '/api/nikke/assets', '/api/nikke/calendar', '/api/nikke/problem'] },
    { id: 'zzz', name: 'ZZZ Station', description: 'Zenless dailies, battery and resources', icon: '/apps/zzz/items/polychromes.png', mode: 'document', entry: '/apps/zzz/', script: '/company-demo/vendor/static/zzz-app.js', style: '/company-demo/vendor/static/zzz-app.css',
        widgets: [{ id: 'resources', source: '/api/status', field: 'zzz' }],
        apis: ['/api/games/zzz', '/api/zzz/plan', '/api/zzz/settings', '/api/zzz/inventory', '/api/zzz/run-now', '/api/zzz/finish', '/api/zzz/account'],
        automation: { adapter: 'zzz', runner: 'game-automation', schedule: '/api/zzz/settings', history: '/api/games/zzz', admission: '/api/zzz/run-now' } },
    { id: 'genshin', name: 'Genshin Impact', description: 'Dailies, resin, resources and your Genshin account', icon: '/apps/genshin/icon-192.png', mode: 'document', entry: '/apps/genshin/', script: '/company-demo/vendor/static/genshin-app.js', style: '/company-demo/vendor/static/genshin-app.css',
        widgets: [{ id: 'daily-round', source: '/api/genshin' }],
        apis: ['/api/genshin', '/api/genshin/settings', '/api/genshin/runs', '/api/genshin/run-now', '/api/genshin/station', '/api/genshin/plan', '/api/genshin/stock', '/api/genshin/account', '/api/genshin/catalog', '/api/genshin/events'],
        automation: { adapter: 'genshin', runner: 'game-automation', schedule: '/api/genshin/plan', history: '/api/genshin/runs', admission: '/api/genshin/run-now' } },
    { id: 'storage', name: 'Storage', description: 'Your drives and the agents’ folders', icon: '/company-demo/vendor/static/storage-mark.svg', mode: 'document', entry: '/apps/storage/', script: '/company-demo/vendor/static/storage-app.js', style: '/company-demo/vendor/static/storage-app.css', widgets: [], apis: ['/api/storage'] },
    { id: 'music', name: 'Music', description: 'Your Spotify, kept your way', icon: 'music', mode: 'document', entry: '/apps/music/', script: '/company-demo/vendor/static/music-app.js', style: '/company-demo/vendor/static/music-app.css',
        widgets: [{ id: 'now', source: '/api/music' }], apis: ['/api/music', '/api/music/control', '/api/music/playlists', '/api/music/library', '/api/music/top', '/api/music/queue', '/api/music/devices', '/api/music/history', '/api/music/spotify/connect'] },
    { id: 'company', name: 'Corp', description: 'Chat with the agents and see what ships', icon: 'company', mode: 'integrated', entry: '/apps/company', widgets: [{ id: 'work', source: '/api/company/shipments' }], apis: ['/api/company', '/api/requests'] },
    { id: 'tv', name: 'KaushOS TV', description: 'CleanFrame home and appearance builder', icon: 'tv', mode: 'standalone', entry: '/tv/', widgets: [], apis: [] },
    { id: 'money', name: 'Money', description: 'Invented data, no real accounts yet', icon: 'money', mode: 'standalone', entry: '/money/', widgets: [], apis: [] },
    { id: 'vault', name: 'Archive', description: 'Private', icon: 'archive', mode: 'hosted', entry: '/apps/archive/', script: '/company-demo/vendor/static/archive-host.js', style: '/company-demo/vendor/static/archive-host.css', config: 'archive', private: true,
        widgets: [{ id: 'status', source: '/api/apps', fields: ['name', 'up'] }], apis: [] },
];
export const application = (id) => APPLICATIONS.find((a) => a.id === id);
export const fullApps = () => APPLICATIONS.filter((a) => a.mode === 'document' && a.enabled !== false);
export function documentApp(pathname) {
    return APPLICATIONS.find((a) => a.mode === 'document' && (pathname === a.entry.slice(0, -1) || pathname.startsWith(a.entry))) || null;
}
export const hostedApps = () => APPLICATIONS.filter((a) => a.mode === 'hosted' && a.enabled !== false);
export const hostedApp = (pathname) => hostedApps().find((a) => pathname === a.entry.slice(0, -1) || pathname.startsWith(a.entry)) || null;
export const standaloneApps = () => APPLICATIONS.filter((a) => a.mode === 'standalone' && a.enabled !== false);
const standaloneApp = (pathname) => standaloneApps().find((a) => pathname === a.entry.slice(0, -1) || pathname.startsWith(a.entry)) || null;
export const documentOwner = (pathname) => (documentApp(pathname) || hostedApp(pathname) || standaloneApp(pathname))?.id || 'kaushos';
export const crossesDocument = (pathname, current = 'kaushos') => documentOwner(pathname) !== current;
export const appPath = (pathname) => {
    const app = documentApp(pathname) || hostedApp(pathname) || standaloneApp(pathname);
    return app && pathname === app.entry.slice(0, -1) ? app.entry : pathname;
};
