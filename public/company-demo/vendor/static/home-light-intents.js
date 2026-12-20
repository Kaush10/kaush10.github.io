export function homeLightIntent(text) {
    const q = String(text || '').trim().replace(/^please\s+/i, '').replace(/[.!?]+$/, '');
    const plan = (operation, target, percent) => ({ name: 'home_lights_control', operation, target: target.replace(/^(?:the|my)\s+/i, '').trim(), ...(percent !== undefined ? { percent: Number(percent) } : {}) });
    let m;
    if ((m = /^(?:turn|switch)\s+(on|off)\s+(.+?(?:lights?|lamps?|bulbs?))$/i.exec(q)))
        return plan(m[1].toLowerCase(), m[2]);
    if ((m = /^(?:turn|switch)\s+(.+?(?:lights?|lamps?|bulbs?))\s+(on|off)$/i.exec(q)))
        return plan(m[2].toLowerCase(), m[1]);
    if ((m = /^(?:set|dim|brighten)\s+(.+?(?:lights?|lamps?|bulbs?))(?:\s+brightness)?\s+to\s+(-?\d+)\s*(?:%|percent)$/i.exec(q)))
        return plan('brightness', m[1], m[2]);
    if ((m = /^(?:turn|switch)\s+(on|off)\s+(lights?|lamps?|bulbs?)$/i.exec(q)))
        return plan(m[1].toLowerCase(), m[2]);
    if ((m = /^set\s+(lights?|lamps?|bulbs?)(?:\s+brightness)?\s+to\s+(-?\d+)\s*(?:%|percent)$/i.exec(q)))
        return plan('brightness', m[1], m[2]);
    return null;
}
