export function pcIntent(text) {
    const q = String(text || '').trim().replace(/^please\s+/i, '').replace(/[.!]$/, '').trim();
    let m;
    const plan = (control, target, extra = {}) => ({ name: 'pc_control', control, target, ...extra });
    if (/^(?:empty|clear)\s+(?:(?:the|my|windows)\s+)?recycle\s+bin$/i.test(q))
        return plan('recycle-bin', 'empty');
    if (/^(?:(?:switch to|use|turn on|enable)\s+)?tv mode$/i.test(q))
        return plan('preset', 'tv');
    if (/^(?:back to (?:the )?desk|(?:(?:switch to|use|turn on|enable)\s+)?desk mode)$/i.test(q))
        return plan('preset', 'desk');
    if ((m = /^(?:set|change)\s+(?:(?:my|the|pc)\s+)?volume\s+to\s+(-?\d+)(?:\s*%)?$/i.exec(q)))
        return plan('volume', m[1]);
    if (/^(?:mute|unmute)(?:\s+(?:the |my )?(?:pc|sound|audio|speakers))?$/i.test(q))
        return plan('mute', /^mute/i.test(q) ? 'on' : 'off');
    if ((m = /^(?:set|switch|change)\s+(?:(?:my|the)\s+)?(?:(?:audio|sound)\s+)?output\s+to\s+(.+)$/i.exec(q)))
        return plan('output', m[1]);
    if ((m = /^(?:set|switch|change)\s+(?:(?:my|the)\s+)?(?:microphone|(?:audio\s+)?input)\s+to\s+(.+)$/i.exec(q)))
        return plan('input', m[1]);
    if ((m = /^(?:set|switch|change)\s+(?:the\s+)?main\s+(?:display|screen|monitor)\s+to\s+(.+)$/i.exec(q)))
        return plan('primary', m[1]);
    if ((m = /^make\s+(.+?)\s+(?:the\s+)?main\s+(?:display|screen|monitor)$/i.exec(q)))
        return plan('primary', m[1]);
    if ((m = /^(?:set|change)\s+(?:the\s+)?(?:(.+?)\s+)?brightness\s+to\s+(-?\d+)(?:\s*%)?$/i.exec(q)))
        return plan('brightness', m[1] || 'main display', { percent: Number(m[2]) });
    if ((m = /^(?:set|change)\s+brightness\s+(?:on|of|for)\s+(.+?)\s+to\s+(-?\d+)(?:\s*%)?$/i.exec(q)))
        return plan('brightness', m[1], { percent: Number(m[2]) });
    if ((m = /^move\s+(?:the\s+)?(.+?)\s+to\s+\(?(-?\d+)\s*,\s*(-?\d+)\)?$/i.exec(q)))
        return plan('layout', m[1], { x: Number(m[2]), y: Number(m[3]) });
    if (/^(?:open|go to)\s+(?:pc controls|audio controls|display controls|lighting controls|power controls|running apps)$/i.test(q))
        return { name: 'open', target: 'PC' };
    if (/^(?:sleep|wake)(?:\s+(?:up\s+)?(?:the |my |this )?(?:pc|computer))?$/i.test(q) || /^(?:put|send)\s+(?:the |my |this )?(?:pc|computer)\s+to sleep$/i.test(q))
        return plan('power', /^wake/i.test(q) ? 'wake' : 'sleep');
    if (/^(?:set|change|adjust)\s+(?:(?:the|my|display|screen|monitor)\s+)?brightness\b/i.test(q))
        return plan('brightness-guidance', q);
    if ((m = /^(?:set|change|switch|apply)\s+(?:(?:the|my)\s+)?(?:signalrgb|lighting|lights|rgb)(?:\s+(?:scene|effect))?\s+(?:to\s+)?(.+)$/i.exec(q)))
        return plan('lighting', m[1]);
    if (/^(?:set|change|switch|apply)\s+(?:(?:the|my)\s+)?(?:signalrgb|lighting|lights|rgb)\b/i.test(q))
        return plan('lighting', '');
    if (/^(?:set|change)\s+(?:the\s+)?display layout\b|^(?:extend|duplicate)\s+(?:the\s+)?(?:displays|screens|monitors)$/i.test(q))
        return plan('layout-guidance', q);
    if ((m = /^close\s+(.+)$/i.exec(q)))
        return plan('close', m[1]);
    if (/^(?:turn|raise|lower)\s+(?:the\s+)?volume\b/i.test(q))
        return plan('relative-volume', q);
    return null;
}
