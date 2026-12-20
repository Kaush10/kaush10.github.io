const KINDS = [
    ['Running a command', (n) => `ran ${n === 1 ? 'a command' : `${n} commands`}`],
    ['Editing files', (n) => `made ${n === 1 ? 'an edit' : `${n} edits`}`],
    ['Running checks', (n) => `ran ${n === 1 ? 'a check' : `${n} checks`}`],
    ['Checking the interface', (n) => `looked at the screen${n === 1 ? '' : ` ${n} times`}`],
    ['Using a tool', (n) => `used ${n === 1 ? 'a tool' : `${n} tools`}`],
];
export function workSentence(steps = []) {
    const parts = KINDS.map(([label, say]) => [steps.filter((s) => !s.error && (s.group || s.label) === label).length, say]).filter(([n]) => n).map(([n, say]) => say(n));
    const other = steps.filter((s) => !s.error && !KINDS.some(([label]) => label === (s.group || s.label))).length;
    if (other)
        parts.push(`took ${other === 1 ? 'one more step' : `${other} more steps`}`);
    if (steps.some((s) => s.error))
        parts.push('hit an error');
    if (!parts.length)
        return '';
    const text = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
    return text[0].toUpperCase() + text.slice(1);
}
export function workedClock(iso, now = globalThis.companyDemoLocation.now) {
    const s = Math.floor(Math.max(0, now - Date.parse(iso)) / 1000);
    if (!Number.isFinite(s))
        return '';
    const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60;
    return h ? `${h}h ${m}m` : m ? `${m}m ${r}s` : `${r}s`;
}
export function spanOf(ms) {
    if (ms == null || !Number.isFinite(ms))
        return '';
    const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h ? `${h}h ${m}m` : m ? `${m}m${r ? ` ${r}s` : ''}` : `${r}s`;
}
export function workHead(it) {
    const took = spanOf(it.duration);
    if (it.active)
        return took ? `Working · ${took}` : 'Working';
    if (it.state === 'error')
        return took ? `Stopped after ${took}` : 'Stopped';
    if (it.state === 'done')
        return took ? `Worked ${took}` : 'Worked';
    return 'Work';
}
