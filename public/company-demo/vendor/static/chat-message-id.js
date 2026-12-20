export function chatMessageId(random = globalThis.crypto) {
    if (typeof random.randomUUID === 'function')
        return random.randomUUID();
    return [...random.getRandomValues(new Uint32Array(4))].map((n) => n.toString(16).padStart(8, '0')).join('');
}
export function nativeChatMessageId(eventId) {
    if (!String(eventId || '').startsWith('queue:'))
        return null;
    const hex = eventId.slice(6).replaceAll('-', '').toLowerCase();
    if (!/^[0-9a-f]{32}$/.test(hex))
        return null;
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
