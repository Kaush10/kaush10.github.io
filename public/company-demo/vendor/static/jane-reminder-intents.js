const amounts = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, fifteen: 15, thirty: 30 };
const span = '(\\d+|an?|one|two|three|four|five|ten|fifteen|thirty)\\s+(minutes?|mins?|hours?|hrs?|days?)';
const before = new RegExp(`^(?:in|after)\\s+${span}\\s+(?:to|about)\\s+(.+)$`, 'i');
const after = new RegExp(`^(?:to|about)\\s+(.+?)\\s+(?:in|after)\\s+${span}\\s*[.!]?$`, 'i');
const help = 'Try “remind me in 30 minutes to check the build”. Choose minutes, hours or days, up to two weeks.';
export function reminderIntent(text) {
    const start = /^(?:please\s+)?(?:remind me|set(?: me)? (?:a )?reminder)(?:\s+|$)(.*)$/i.exec(String(text || '').trim());
    if (!start)
        return null;
    const first = before.exec(start[1]), last = first ? null : after.exec(start[1]);
    if (!first && !last)
        return { name: 'set_reminder', target: '', reason: help };
    const [amount, unit, message] = first ? first.slice(1) : [last[2], last[3], last[1]];
    const count = amounts[amount.toLowerCase()] ?? Number(amount);
    const delayMs = count * (/^d/i.test(unit) ? 86400000 : /^h/i.test(unit) ? 3600000 : 60000);
    const target = message.trim().replace(/\s+/g, ' ');
    if (!Number.isSafeInteger(delayMs) || delayMs < 60000 || delayMs > 14 * 86400000 || !target || target.length > 500)
        return { name: 'set_reminder', target: '', reason: help };
    return { name: 'set_reminder', target, delayMs };
}
