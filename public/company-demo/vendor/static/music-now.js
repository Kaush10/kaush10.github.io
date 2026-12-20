export const PAUSE_KEEP_MS = 10 * 60000;
export const readingStale = (view, now = Date.now()) => !view || view.stale === true || !view.at ||
    now >= (view.validUntil ?? view.at + (view.playing ? 15000 : 90000));
export const playbackBlocked = (view, now = Date.now()) => view?.error?.code === 'rate_limited' && view.error.retryAt > now;
export function spotifyLink(uri = '') {
    const match = /^spotify:(track|playlist|album):([A-Za-z0-9]{1,100})$/.exec(uri);
    return match ? `https://open.spotify.com/${match[1]}/${match[2]}` : 'https://open.spotify.com/';
}
export function playbackWhere(view, playing, now = Date.now()) {
    if (view?.error || readingStale(view, now))
        return view?.device?.name ? `Last heard on ${view.device.name}` : 'Playback unavailable';
    return view?.device?.name ? (playing ? `Playing on ${view.device.name}` : `Paused · ${view.device.name}`) : '';
}
export function musicReturnTime(retryAt, now = Date.now()) {
    const when = new Date(Math.ceil(retryAt / 60000) * 60000), today = when.toDateString() === new Date(now).toDateString();
    return when.toLocaleString(undefined, { ...(today ? {} : { month: 'short', day: 'numeric' }), hour: 'numeric', minute: '2-digit' });
}
export function musicErrorNotice(error, now = Date.now()) {
    if (error?.code === 'rate_limited' && error.retryAt > now) {
        return `Spotify has paused live tracking and playback controls until ${musicReturnTime(error.retryAt, now)}. Music may still be playing in Spotify.`;
    }
    return error?.message || '';
}
export function playerNotice(view, now = Date.now()) {
    if (view?.error?.message)
        return musicErrorNotice(view.error, now);
    if (!view?.song || !readingStale(view, now))
        return '';
    const minutes = Math.max(0, Math.floor((now - (view.at || now)) / 60000));
    return `Last checked ${minutes ? `${minutes} min ago` : 'just now'}. Waiting for Spotify.`;
}
export function playbackPosition(view, now = Date.now()) {
    if (!view?.song)
        return 0;
    const elapsed = view.playing && !view.error && !view.stale && view.at
        ? Math.max(0, Math.min(now, view.validUntil ?? view.at + 15000) - view.at) : 0;
    return Math.max(0, Math.min(view.song.durationMs || 0, (view.progressMs || 0) + elapsed));
}
export function liveSong(view, now = Date.now()) {
    if (!view?.connected || !view.song)
        return null;
    const playing = view.playing === true && !view.error && !readingStale(view, now);
    if (!playing) {
        const since = view.pausedAt || view.at || 0;
        if (!since || now - since > PAUSE_KEEP_MS)
            return null;
    }
    const s = view.song;
    return { song: { id: s.id, uri: s.uri, title: s.title, artist: s.artist, album: s.album, art: s.art, tint: s.tint }, playing,
        device: view.device?.name || '', progressMs: view.progressMs || 0, durationMs: s.durationMs || 0, at: view.at };
}
