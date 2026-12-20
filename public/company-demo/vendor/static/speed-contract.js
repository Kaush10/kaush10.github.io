import { SCREEN_ROUTES } from './screen-registry.js';
export const SPEED_SCREENS = new Set([...SCREEN_ROUTES.map(row => row.id), 'money']);
export const OPEN_SLOW_MS = 350;
export const SPEED_METRICS = new Set(['copy_ms', 'fresh_ms', 'reconnect', 'reload', 'input_ms', 'stall_ms', 'turn_ms', 'open_mount_ms', 'open_code_ms', 'open_read_ms', 'open_hidden_ms', 'open_task_ms', 'open_frame_ms']);
export const SPEED_CAUSES = new Set(['none', 'network', 'resume', 'release', 'manual', 'browser', 'unknown']);
const OPEN_KINDS = new Set(['load', 'first', 'warm']), READ_FAMILY = /^[a-z0-9-]{1,24}(?:\/[a-z-]{1,24})?$/;
export const readFamily = path => {
    const [first, second] = path.split('?')[0].replace(/^\/api\//, '').split('/');
    const family = first !== 'inbox' && /^[a-z-]{1,24}$/.test(second || '') ? `${first}/${second}` : first;
    return READ_FAMILY.test(family) ? family : 'other';
};
const validCause = ({ metric, cause, value }) => metric === 'open_read_ms' ? READ_FAMILY.test(cause) : metric.startsWith('open_') ? OPEN_KINDS.has(cause)
    : SPEED_CAUSES.has(cause) && (['reconnect', 'reload'].includes(metric) ? value === 1 && cause !== 'none' : cause === 'none');
export const SPEED_KINDS = new Set(['iPhone', 'iPad', 'Android', 'Windows', 'Mac', 'other']);
export const screenId = path => /^\/money\/?$/.test(path) ? 'money' : SCREEN_ROUTES.find(row => row.pattern.test(path))?.id || null;
export const percentile = (values, fraction) => {
    if (!values.length)
        return null;
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)];
};
export function speedBatch(body) {
    if (!body || Object.keys(body).some(key => !['device', 'kind', 'events'].includes(key)) ||
        typeof body.device !== 'string' || !/^[a-f0-9]{32}$/.test(body.device) || !SPEED_KINDS.has(body.kind) ||
        !Array.isArray(body.events) || !body.events.length || body.events.length > 32)
        throw new Error('Invalid speed batch.');
    const events = body.events.map(row => {
        if (!row || Object.keys(row).some(key => !['screen', 'metric', 'value', 'cause', 'age'].includes(key)) ||
            !SPEED_SCREENS.has(row.screen) || !SPEED_METRICS.has(row.metric) || typeof row.cause !== 'string' ||
            !Number.isFinite(row.value) || row.value < 0 || row.value > 120000 ||
            !Number.isFinite(row.age) || row.age < 0 || row.age > 86400000 || !validCause(row))
            throw new Error('Invalid speed event.');
        return { screen: row.screen, metric: row.metric, value: Math.round(row.value), cause: row.cause, age: Math.round(row.age) };
    });
    return { device: body.device, kind: body.kind, events };
}
const exact = (row, fields) => row && typeof row === 'object' && !Array.isArray(row) && Object.keys(row).every(key => fields.includes(key));
const bounded = (n, max) => Number.isFinite(n) && n >= 0 && n <= max;
const count = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
function frameStats(row, maxCount) {
    return exact(row, ['count', 'p50', 'p95', 'max']) && count(row.count, maxCount) && row.count > 0 &&
        [row.p50, row.p95, row.max].every(n => bounded(n, 120000)) && row.p50 <= row.p95 && row.p95 <= row.max;
}
export function frameReport(body) {
    const fields = ['device', 'kind', 'browser', 'version', 'os', 'clientRelease', 'standalone', 'reducedMotion', 'width', 'height', 'dpr', 'durationMs', 'reason', 'capabilities', 'longFrames', 'forcedLayoutMs', 'reads', 'work', 'rows'];
    const version = value => typeof value === 'string' && /^(?:\d{1,3}(?:\.\d{1,6}){0,2})?$/.test(value);
    if (!exact(body, fields) || !/^[a-f0-9]{32}$/.test(body.device || '') || !SPEED_KINDS.has(body.kind) ||
        !['Chrome', 'Safari', 'Firefox', 'Edge', 'other'].includes(body.browser) || !version(body.version) || !version(body.os) ||
        !(body.clientRelease === null || typeof body.clientRelease === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,100}$/.test(body.clientRelease)) ||
        typeof body.standalone !== 'boolean' || typeof body.reducedMotion !== 'boolean' ||
        !count(body.width, 10000) || !count(body.height, 10000) || !bounded(body.dpr, 10) || !bounded(body.durationMs, 120000) ||
        !['complete', 'hidden', 'pagehide', 'stopped'].includes(body.reason) || !['raf', 'loaf'].includes(body.capabilities) ||
        !(body.longFrames === null || frameStats(body.longFrames, 120)) || !bounded(body.forcedLayoutMs, 120000) ||
        !exact(body.reads, ['duration', 'firstByte']) || ![body.reads.duration, body.reads.firstByte].every(row => row === null || frameStats(row, 120)) ||
        !Array.isArray(body.rows) || !body.rows.length || body.rows.length > 16 || !Array.isArray(body.work) || body.work.length > 2)
        throw new Error('Invalid frame report.');
    const seen = new Set();
    let total = 0;
    for (const row of body.rows) {
        const key = `${row?.screen}:${row?.action}`;
        if (!exact(row, ['screen', 'action', 'intervals', 'spanMs', 'over12', 'over20', 'over34', 'over50', 'inputDelay', 'inputToCallback']) ||
            !SPEED_SCREENS.has(row.screen) || !['idle', 'input', 'scroll', 'money-pages', 'money-strip', 'money-tab'].includes(row.action) ||
            row.action.startsWith('money-') && row.screen !== 'money' || seen.has(key) || !frameStats(row.intervals, 8000) ||
            !bounded(row.spanMs, 120000) || row.spanMs <= 0 ||
            ![row.over12, row.over20, row.over34, row.over50].every(n => count(n, row.intervals.count)) ||
            row.over50 > row.over34 || row.over34 > row.over20 || row.over20 > row.over12 ||
            !(row.inputDelay === null || frameStats(row.inputDelay, 600)) || !(row.inputToCallback === null || frameStats(row.inputToCallback, 600)))
            throw new Error('Invalid frame row.');
        seen.add(key);
        total += row.intervals.count;
    }
    if (total > 8000)
        throw new Error('Frame count exceeded.');
    const names = new Set();
    for (const row of body.work) {
        if (!exact(row, ['name', 'count', 'p50', 'p95', 'max']) || !['money-follow', 'money-commit'].includes(row.name) || names.has(row.name) ||
            !frameStats({ count: row.count, p50: row.p50, p95: row.p95, max: row.max }, 1200))
            throw new Error('Invalid frame work.');
        names.add(row.name);
    }
    return body;
}
