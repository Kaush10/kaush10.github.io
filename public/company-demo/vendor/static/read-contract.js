export const READ_CHECK_MS = 3 * 60000;
const readings = [
    /^\/api\/(?:apps|launcher|status|limits|power|requests|activity|motion)$/,
    /^\/api\/inbox(?:\/[\w%:.-]+)?$/,
    /^\/api\/library$/,
    /^\/api\/company(?:\/(?!(?:files|search|github|google)(?:\/|$))[\w%:./-]+)?$/,
    /^\/api\/games(?:\/[\w-]+)?$/,
    /^\/api\/zzz(?:\/(?:plan|account|events|settings|inventory|resources|runs)(?:\/[\w-]+)?)?$/,
    /^\/api\/genshin(?:\/(?:station|account|events(?:\/context)?|runs))?$/,
    /^\/api\/brown-dust-2(?:\/(?:account(?:\/refresh)?|events|plan|daily))?$/,
    /^\/api\/brown-dust-2\/catalog(?:\/events|\/entries\/[\w%:.-]+)?$/,
    /^\/api\/nikke\/(?:account|events|calendar|catalog)(?:\/[\w-]+)?$/,
    /^\/api\/music(?:\/(?:history|observations|playlists|top|queue|devices))?$/,
    /^\/api\/usage\/(?:app|limits)$/,
    /^\/api\/pc\/(?:room|day|network|power|jobs(?:\/[\w%-]+)?|agent-bin|clockwork(?:\/[\w-]+)?|auto(?:\/[\w-]+)?)$/,
    /^\/api\/storage(?:\/(?:cleanup|folder))?$/,
    /^\/api\/system\/threads\/[\w-]+$/,
    /^\/api\/jane\/(?:mind|background|resources|conversations(?:\/[\w-]+)?)$/,
];
export const screenRead = path => {
    const pathname = path.split('?')[0];
    return pathname !== '/api/company/events/action' && readings.some(pattern => pattern.test(pathname));
};
