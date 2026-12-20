const WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, ninety: 90 };
const help = 'Say when: “soon”, “at 8”, “at 9:30 pm”, “in 20 minutes” or “tonight”.';
export function eventWhen(phrase, now = Date.now()) {
    const p = String(phrase || '').trim().toLowerCase().replace(/[.!?]+$/, '').replace(/^(?:and\s+|then\s+)/, '').trim();
    if (!p || /^(?:soon|now|right now|asap|in a bit|in a minute|shortly|when (?:it'?s|it is|the company is|things are|everyone'?s|everyone is) (?:quiet|done|free)|when quiet|when it quiets down)$/.test(p))
        return { startAt: null };
    let m;
    if ((m = /^in\s+(\d+|[a-z-]+)\s+(minutes?|mins?|hours?|hrs?)$/.exec(p))) {
        const n = WORDS[m[1]] ?? Number(m[1]);
        const ms = n * (/^h/.test(m[2]) ? 3600000 : 60000);
        return Number.isFinite(ms) && ms > 0 && ms <= 24 * 3600000 ? { startAt: new Date(now + ms).toISOString() } : { bad: true };
    }
    const tonight = /\btonight\b/.test(p);
    if ((m = /^(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?(?:\s+tonight)?$/.exec(p)) && (/^at\s/.test(p) || m[3] || tonight)) {
        const h = Number(m[1]), min = Number(m[2] || 0);
        if (h > 23 || min > 59 || (m[3] && (h < 1 || h > 12)))
            return { bad: true };
        const pm = m[3] ? m[3].startsWith('p') : null;
        const day = new Date(now), at = (hour) => { const d = new Date(day); d.setHours(hour, min, 0, 0); return d.getTime(); };
        let candidates;
        if (h > 12 || h === 0)
            candidates = [at(h)];
        else if (pm === true)
            candidates = [at(h % 12 + 12)];
        else if (pm === false)
            candidates = [at(h % 12)];
        else
            candidates = tonight ? [at(h % 12 + 12)] : [at(h % 12), at(h % 12 + 12)];
        const next = candidates.map((t) => (t > now - 60000 ? t : t + 86400000)).sort((a, b) => a - b)[0];
        return { startAt: new Date(next).toISOString() };
    }
    if (tonight && /^tonight$/.test(p)) {
        const d = new Date(now);
        d.setHours(21, 0, 0, 0);
        return { startAt: d.getTime() > now ? d.toISOString() : null };
    }
    return { bad: true };
}
const TIME = '(soon|now|right now|asap|in a bit|tonight|at\\s+\\d{1,2}(?::\\d{2})?\\s*(?:am|pm|a\\.m\\.|p\\.m\\.)?(?:\\s+tonight)?|\\d{1,2}(?::\\d{2})?\\s*(?:am|pm|a\\.m\\.|p\\.m\\.)(?:\\s+tonight)?|in\\s+\\S+\\s+(?:minutes?|mins?|hours?|hrs?)|when\\s.+)';
export function eventIntent(text, now = Date.now()) {
    const q = String(text || '').trim().replace(/^(?:please|hey jane,?|jane,?)\s+/i, '').replace(/[.!]+$/, '').trim();
    if (/^(?:never\s*mind|nevermind|cancel (?:the |that |my )?(?:event|play(?:ing)?(?: time)?|update|quiet(?: time)?)|call (?:it|that) off|i (?:don'?t|do not) want to play(?: anymore)?)$/i.test(q))
        return { name: 'cancel_event' };
    const build = (kind, title, phrase) => {
        const when = eventWhen(phrase, now);
        return when.bad ? { name: 'schedule_event', kind, title, reason: help } : { name: 'schedule_event', kind, title, startAt: when.startAt };
    };
    let m;
    if ((m = /^(?:i(?:\s+(?:want|wanna|would like|am going|am gonna|plan|will)|'d like|’d like|'m going|’m going|'m gonna|’m gonna|'ll|’ll)\s+(?:to\s+)?play|let me play|time to play|play)(?:\s+(.*))?$/i.exec(q))) {
        const rest = (m[1] || '').trim();
        if (/^play$/i.test(q.split(/\s+/)[0]) && !rest)
            return null;
        const t = new RegExp(`^(?:(.+?)\\s+)?${TIME}$`, 'i').exec(rest);
        if (t && /^at$/i.test(t[1] || '')) {
            t[2] = `at ${t[2]}`;
            t[1] = '';
        }
        const game = (t ? t[1] : rest) || '';
        if (/^play\b/i.test(q) && !t)
            return null;
        if (game && !/^[\w' :-]{1,30}$/.test(game))
            return null;
        return build('play', game ? `Kaush plays ${game.replace(/^(?:some|a bit of|a little)\s+/i, '')}` : 'Kaush plays', t ? t[2] : '');
    }
    if ((m = new RegExp(`^(?:i want to\\s+|let'?s\\s+)?update\\s+(t3|the pc|windows|drivers|nvidia drivers|the gpu drivers)(?:\\s+${TIME})?$`, 'i').exec(q)))
        return build('update', `Update ${/^t3$/i.test(m[1]) ? 'T3' : m[1].replace(/^the\s+/i, 'the ')}`, m[2] || '');
    if ((m = new RegExp(`^(?:quiet (?:the company|things) down|quiet the company|wind (?:the company )?down|make (?:it|the company) quiet|i need (?:it|the company) quiet|quiet time)(?:\\s+${TIME})?$`, 'i').exec(q)))
        return build('quiet', 'Quiet time', m[1] || '');
    return null;
}
