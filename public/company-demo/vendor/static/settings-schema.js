const loadingRows = {
    'jane:device': ['Notifications', 'Name', 'Face ID', 'Signed-in devices'],
    'jane:voice': ['Her voice', 'Quality', 'Speed'],
    'jane:brain': ['Who answers', 'How hard she thinks', 'Her model'],
    'jane:kaushos': ['Company', 'Version', 'Server up for', 'Last update'],
    'company:speed': ['At once', 'Ease work during games', 'Game mode', 'Priorities'],
    'company:models': ['Models', 'Provider limits'],
    'company:connections': ['Connected tools', 'Connection state'],
};
const page = (group, key, title, purpose, owner, room = key, icon = 'settings') => ({ group, key, title, purpose, owner, room, icon, loadingRows: loadingRows[owner + ':' + room] || [title, 'Your saved choices'], path: `/settings/${group}/${key}` });
export const SETTINGS_GROUPS = ['You', 'Jane', 'Look and feel', 'Company', 'Apps', 'System'];
export const SETTINGS_PAGES = [
    page('you', 'device', 'This device', 'Notifications, sign-in and the devices you use.', 'jane', 'device', 'pc'),
    page('you', 'notices', 'Inbox and notices', 'What reaches you on this device.', 'push', 'notices', 'bell'),
    page('you', 'taste', 'Your taste', 'The things you love and dislike in how KaushOS feels.', 'taste', 'taste', 'spark'),
    page('you', 'learned', "What we’ve learned", 'What you taught us, observations and research controls.', 'learned', 'learned', 'memory'),
    page('jane', 'style', 'Her', 'Who she is: her manner and her dials, with a sample to hear.', 'jane', 'personality', 'spark'),
    page('jane', 'thinking', 'Thinking', 'Her authored thoughts and local research depth.', 'thinking', 'thinking', 'brain'),
    page('jane', 'mind', 'Memory', 'What she remembers and brings to your conversations.', 'jane', 'mind', 'memory'),
    page('jane', 'voice', 'Voice', 'How Jane sounds, and when she speaks.', 'jane', 'voice', 'voice'),
    page('jane', 'pictures', 'Pictures', 'Her look and the pictures she makes.', 'pictures', 'pictures', 'palette'),
    page('jane', 'brain', 'Brains and machine', 'Who answers, her model and how hard she thinks.', 'jane', 'brain', 'models'),
    page('jane', 'permissions', 'What she may do', 'What she does without asking, and on the PC.', 'note', 'permissions', 'os'),
    page('jane', 'speech', 'Presence', 'Where she speaks and the sounds around her.', 'jane', 'notifications', 'bell'),
    page('jane', 'unleashed', 'Unleashed', 'The private room: its lock and what it keeps.', 'note', 'unleashed', 'style'),
    page('jane', 'resources', 'Diagnostics', 'What her private brain is using now.', 'jane', 'resources', 'pc'),
    page('jane', 'cost', 'Cost and credits', 'Your voice allowance, keys and usage.', 'jane', 'keys', 'bolt'),
    page('look', 'motion', 'How things move', 'Compare each motion and choose your favourite.', 'motion', 'motion', 'speed'),
    page('look', 'shape', 'Glass and shape', 'The shared parts and materials that make KaushOS.', 'design', 'shape', 'cube'),
    page('company', 'speed', 'Speed', 'How the company works while you use your PC.', 'company', 'speed', 'speed'),
    page('company', 'models', 'Models', 'The brains and limits your agents use.', 'company', 'models', 'models'),
    page('company', 'compaction', 'Memory', 'When agents condense their working context.', 'company', 'compaction', 'memory'),
    page('company', 'storage', 'Storage', 'Company storage, history and cleanup.', 'company', 'storage', 'cube'),
    page('company', 'connections', 'Connections', 'Your company tools and their connection state.', 'company', 'connections', 'link'),
    page('company', 'github', 'GitHub', 'Repositories and the current connection.', 'company', 'github', 'git'),
    page('apps', 'mail', 'Mail', 'Accounts, reading, writing and notices.', 'app', 'mail', 'mail'),
    page('apps', 'money', 'Money', 'Accounts, categories, rules and your private ledger.', 'app', 'money', 'cube'),
    page('apps', 'zzz', 'ZZZ Station', 'The saved daily lineup and game settings.', 'pc', 'games', 'game'),
    page('system', 'usage', 'Usage', 'Your plans, limits and recorded use.', 'usage', 'usage', 'bolt'),
    page('system', 'about', 'KaushOS', 'This installation and its current state.', 'jane', 'kaushos', 'apps'),
    page('system', 'design', 'Design system', 'Every shared part and its live example.', 'design', 'design', 'cube'),
    ...[['cleanup', 'Cleanup', 'The existing agent-bin cleanup controls.', 'broom'], ['internet', 'Internet', 'Your connection and its saved controls.', 'wifi'], ['power', 'Power price', 'The electricity price used for new cost readings.', 'bolt'], ['games', 'Games', 'Your saved game lineup and schedule.', 'game']]
        .map(([key, title, purpose, icon]) => page('system', key, title, purpose, 'pc', key, icon)),
];
export const SETTINGS_NOTES = {
    permissions: [{ label: 'What she did for you', sub: 'Each action, with undo', href: '/jane/activity' }, { kind: 'info', label: 'What she may do without asking', value: 'With her new tools' }],
    unleashed: [{ label: 'Room lock', sub: 'Hold the door, then use your existing app passcode or registered Face ID/passkey. Locks when covered or after 15 minutes idle.', href: '/jane?room=unleashed' }, { label: 'Her modes and dials', href: '/settings/jane/style' }, { kind: 'info', label: 'What this locks', sub: 'This web room. Native PC access and accepted work are separate.' }],
};
export const appSettingsHref = page => page?.owner === 'app' ? (page.room === 'mail' ? '/apps/mail/?settings=1' : '/money?settings=1') : null;
export const settingsPage = pathname => {
    const parts = pathname.replace(/\/$/, '').split('/').slice(2);
    const found = SETTINGS_PAGES.find(p => p.group === parts[0] && p.key === parts[1]);
    return found ? { ...found, record: parts[2] || null } : null;
};
export function settingsParent(pathname) {
    if (pathname === '/settings')
        return '/';
    if (!pathname.startsWith('/settings/'))
        return null;
    const page = settingsPage(pathname);
    return page?.record ? page.path : '/settings';
}
export function legacySettingsPath(pathname, search = '') {
    if (pathname === '/me')
        return '/settings';
    if (pathname === '/me/knows')
        return '/settings/you/learned';
    if (pathname === '/me/motion')
        return '/settings/look/motion';
    if (/^\/apps\/company\/settings(?:\/|$)/.test(pathname))
        return `/settings/company/${pathname.split('/')[4] || 'speed'}`;
    if (/^\/pc\/settings(?:\/|$)/.test(pathname))
        return `/settings/system/${pathname.split('/')[3] || 'cleanup'}`;
    if (!/^\/jane\/settings(?:\/|$)/.test(pathname))
        return null;
    const [, , , room, record] = pathname.split('/');
    if (room === 'history')
        return '/jane';
    if (room === 'devices')
        return `/settings/you/device/${record || ''}`;
    if (room === 'voices')
        return `/settings/jane/voice/${record || ''}`;
    const special = { device: 'you/device', design: 'system/design', kaushos: 'system/about', personality: 'jane/style', notifications: 'jane/speech', sounds: 'jane/speech', keys: 'jane/cost' };
    const key = new URLSearchParams(search).get('room') === 'resources' ? 'resources' : room || 'brain';
    return `/settings/${special[key] || `jane/${key}`}`;
}
