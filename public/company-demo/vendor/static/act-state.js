export const PROMISES = Object.freeze({
    send: { received: 2000, working: 10000 },
    save: { received: 2000 },
    read: { received: 3000 },
    run: { received: 2000, working: 10000 },
});
export const SETTLE_MS = 700;
export const STATES = Object.freeze(['sent', 'received', 'working', 'done', 'slow', 'failed']);
const SLOW_WORDS = { received: 'Waiting for the PC', working: 'Still working' };
export function trackAct(el, { kind = 'save', slow = {}, timers = globalThis } = {}) {
    const promise = PROMISES[kind] || PROMISES.save;
    let state = null, timer = null, settle = null, stage = 'received', retryFn = null;
    const note = el.querySelector?.('.k-act-note') || null;
    const retry = el.querySelector?.('.k-act-retry') || null;
    const onRetry = () => { if (retryFn)
        retryFn(); };
    retry?.addEventListener?.('click', onRetry);
    const say = text => { if (note)
        note.textContent = text || ''; };
    const set = next => { state = next; el.dataset.act = next; };
    const clear = () => { timers.clearTimeout(timer); timer = null; };
    const wait = (next, ms) => {
        clear();
        stage = next;
        if (ms == null)
            return;
        timer = timers.setTimeout(() => { if (state === 'failed' || state === 'done')
            return; set('slow'); say(slow[next] || SLOW_WORDS[next]); }, ms);
    };
    const api = {
        get state() { return state; },
        received() { if (state === 'done' || state === 'failed')
            return api; say(''); set('received'); wait('working', promise.working); return api; },
        working(text) { if (state === 'done' || state === 'failed')
            return api; clear(); set('working'); say(text || ''); return api; },
        slow(text) { if (state === 'done' || state === 'failed')
            return api; set('slow'); say(text || SLOW_WORDS[stage]); return api; },
        done() {
            clear();
            say('');
            set('done');
            timers.clearTimeout(settle);
            settle = timers.setTimeout(() => { if (state === 'done') {
                delete el.dataset.act;
                state = null;
            } }, SETTLE_MS);
            return api;
        },
        failed(text, again) { clear(); retryFn = again || null; set('failed'); say(text || 'Didn’t go through.'); if (retry)
            retry.hidden = !again; return api; },
        restart() { clear(); timers.clearTimeout(settle); set('sent'); say(''); if (retry)
            retry.hidden = true; wait('received', promise.received); return api; },
        stop() { clear(); timers.clearTimeout(settle); retry?.removeEventListener?.('click', onRetry); },
    };
    return api.restart();
}
export function act(el, run, { kind = 'save', failed = 'Didn’t go through.', slow, timers } = {}) {
    const a = trackAct(el, { kind, slow, timers });
    const go = () => {
        if (a.state === 'failed')
            a.restart();
        return Promise.resolve().then(run).then(value => { a.done(); return value; }, error => { a.failed(typeof failed === 'function' ? failed(error) : failed, go); throw error; });
    };
    return go();
}
