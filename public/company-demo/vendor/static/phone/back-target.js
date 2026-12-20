import { companyParent } from '../company-navigation.js';
import { settingsParent } from '../settings-schema.js';
export function backTarget(path) {
    const settings = settingsParent(path);
    if (settings !== null)
        return settings;
    const company = companyParent(path);
    if (company !== null)
        return company;
    if (/^\/apps\/mail\/read\//.test(path))
        return '/apps/mail/';
    if (/^\/jane\/settings\/./.test(path))
        return '/jane/settings';
    if (/^\/jane\/library\/./.test(path))
        return '/jane/library';
    if (/^\/jane\//.test(path))
        return '/jane';
    if (/^\/inbox\/./.test(path))
        return '/inbox';
    if (/^\/company\/(requests|agents|projects)\/./.test(path))
        return path.split('/').slice(0, 3).join('/');
    if (/^\/company\//.test(path))
        return '/apps/company/people';
    if (/^\/apps\/zzz\/resources\/./.test(path))
        return '/apps/zzz/stock';
    if (/^\/apps\/zzz\/(?:stock|pulls)\/?$/.test(path))
        return '/apps/zzz/account';
    if (/^\/apps\/nikke\/history\/./.test(path))
        return '/apps/nikke/history';
    if (/^\/apps\/nikke\/./.test(path))
        return '/apps/nikke/';
    if (/^\/apps\/(storage|zzz)\/./.test(path))
        return path.split('/').slice(0, 3).join('/');
    if (/^\/apps\//.test(path))
        return '/apps';
    if (/^\/games\//.test(path))
        return '/games';
    if (/^\/(pc|me)\//.test(path))
        return '/' + path.split('/')[1];
    if (/^\/(pc|me|apps|usage)$/.test(path))
        return '/';
    return '/';
}
