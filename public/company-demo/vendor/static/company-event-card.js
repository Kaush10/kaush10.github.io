import { ringHtml, railHtml } from './company-steprail.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const line = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const G = { check: line('<path d="m5 12.5 4.5 4.5L19 7.5"/>'), x: line('<path d="M7 7l10 10M17 7 7 17"/>'), dash: line('<path d="M7 12h10"/>'), chev: line('<path d="m6 9 6 6 6-6"/>') };
const clockAt = ms => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const dur = ms => { const m = Math.max(1, Math.round(ms / 60000)); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; };
const running = ms => { const s = Math.max(0, Math.round(ms / 1000)), m = Math.floor(s / 60); return s < 3600 ? `${m}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const TONE = { scheduled: 'wait', winding: 'slow', ready: 'slow', running: 'run', restoring: 'back', done: 'done', failed: 'stall', stopped: 'idle', cancelled: 'idle', expired: 'idle' };
const WORD = { scheduled: 'Waiting', winding: 'Finishing', ready: 'Starting', running: 'Running', restoring: 'Restoring', done: 'Done', failed: 'Needs attention', stopped: 'Stopped', cancelled: 'Cancelled', expired: 'Expired' };
const LAST = { failed: 'Failed', stopped: 'Stopped', cancelled: 'Cancelled', expired: 'Expired' };
const PHASE = { scheduled: 0, winding: 1, ready: 1, running: 2, restoring: 3 };
const GAMES = { zzz: ['Zenless Zone Zero', '/apps/zzz/items/polychromes.png'], genshin: ['Genshin Impact', '/apps/genshin/icon-192.png'], 'brown-dust-2': ['Brown Dust 2', '/apps/brown-dust-2/icon-192.png'] };
const artOf = name => Object.values(GAMES).find(g => g[0] === name)?.[1] || '';
const STATES = { done: 'done', finished: 'done', failed: 'bad', skipped: 'skip', stopped: 'skip' };
export function eventGames(event) {
    const runs = event?.result?.runs || [], hrefOf = name => runs.find(r => r.title === name)?.href || '';
    const said = String(event?.result?.summary || '').split(' · ').map(part => /^(.+?): (\w+)$/.exec(part.trim())).filter(Boolean);
    if (said.length)
        return said.map(([, name, word]) => ({ name, word, state: STATES[word.toLowerCase()] || 'skip', href: hrefOf(name) }));
    if (runs.length)
        return runs.map(r => ({ name: r.title, word: 'Open run', state: 'done', href: r.href }));
    const ids = event?.action?.games || (event?.action?.game ? [event.action.game] : []);
    return ids.filter(id => GAMES[id]).map(id => ({ name: GAMES[id][0], word: ids.length > 1 ? 'In the lineup' : 'This run', state: 'todo', href: '' }));
}
export function eventWhy(event) {
    const stopped = event?.stopRequestedAt, limit = event?.expires;
    if (event?.status !== 'stopped' || !stopped)
        return '';
    if (limit && Math.abs(stopped - limit) < 120000)
        return `Hit its ${Math.round((limit - (event.since || event.startAt)) / 3600000)}-hour limit at ${clockAt(stopped)}`;
    return `Stopped at ${clockAt(stopped)}`;
}
const QUIET = new Set(['Native action running', 'Waiting to reconcile this game occurrence exclusively.']);
const PLAIN = { 'Verifying owned cleanup': 'Checked its cleanup', 'Native result and cleanup verified': 'Cleanup verified' };
export function eventLog(event) {
    const rows = [];
    for (const row of event?.trace || []) {
        const quiet = QUIET.has(row.what), what = quiet ? 'quiet' : row.what, last = rows.at(-1);
        if (last?.what === what) {
            last.n++;
            last.to = row.at;
            continue;
        }
        rows.push({ what, at: row.at, to: row.at, n: 1 });
    }
    return rows.map(r => ({ at: Date.parse(r.at), to: Date.parse(r.to), words: r.what === 'quiet' ? `Checked on the run ${r.n} ${r.n === 1 ? 'time' : 'times'}` : PLAIN[r.what] || r.what }));
}
const span = r => (r.to - r.at > 60000 ? `${clockAt(r.at)} to ${clockAt(r.to)}` : clockAt(r.at));
const PLAIN_STEPS = { scheduled: 0, winding: 1, ready: 2 };
const plainRail = event => {
    const at = PLAIN_STEPS[event.status], times = [event.startAt ? clockAt(event.startAt) : '', event.deadline ? `by ${clockAt(event.deadline)}` : '', ''];
    return ['Waiting', 'Finishing', 'Ready'].map((name, i) => ({ id: `evstop:${i}`, name, time: i <= at ? times[i] : '', state: i === at ? (i ? 'slow' : 'wait') : i < at ? 'done' : 'todo', say: name }));
};
const rail = (event, now, games) => {
    if (!event.action)
        return plainRail(event);
    const pending = event.status in PHASE, at = pending ? PHASE[event.status] : 4, end = Date.parse(event.result?.at) || null, stop = event.stopRequestedAt, go = event.dispatchAt;
    const failedRun = event.status === 'failed' || games.some(g => g.state === 'bad');
    const times = [event.startAt ? clockAt(event.startAt) : '', go && event.since ? dur(go - event.since) : '', go ? dur((stop || end || now) - go) : '', stop && end ? dur(end - stop) : '', end ? clockAt(end) : ''];
    const live = ['wait', 'slow', 'run', 'back'];
    return ['Waiting', 'Finishing', 'Running', 'Restoring', LAST[event.status] || 'Done'].map((name, i) => ({
        id: `evstop:${i}`, name, time: i <= at ? times[i] : '',
        state: i === at ? (pending ? live[i] : event.status === 'done' ? 'done' : event.status === 'failed' ? 'bad' : 'skip') : i < at ? (i === 2 && failedRun ? 'bad' : 'done') : 'todo',
        say: name,
    }));
};
const STOPS = ['It waits for its start time.', 'New work is held. Agents already working finish their turns first.', 'Work is paused while it runs.', 'Puts your settings back and proves the cleanup before work resumes.', 'Work has resumed.'];
const PLAIN_STOPS = ['Current work continues until it starts.', STOPS[1], 'Turns are finished, so its owner can start it.'];
export function eventStop(event, i) {
    const r = event && rail(event, Date.now(), eventGames(event))[i];
    return r ? { title: r.name, right: r.time, body: `<p class="k-popout-say">${esc((event.action ? STOPS : PLAIN_STOPS)[i])}</p>` } : null;
}
const mark = g => (g.state === 'done' ? ringHtml({ value: 1, tone: 'done', size: 'sm', mark: true, inner: `<i>${G.check}</i>` }) : g.state === 'bad' ? ringHtml({ value: 1, tone: 'stall', size: 'sm', mark: true, inner: `<i>${G.x}</i>` }) : g.state === 'skip' ? ringHtml({ value: 0, tone: 'idle', size: 'sm', mark: true, inner: `<i>${G.dash}</i>` }) : '');
const tile = g => { const body = `${artOf(g.name) ? `<img src="${esc(artOf(g.name))}" alt="">` : ''}<span class="ev-game-words"><b>${esc(g.name)}</b><small>${esc(g.word)}</small></span>${mark(g)}`; return g.href ? `<a class="ev-game" data-state="${g.state}" href="${esc(g.href)}" data-link>${body}</a>` : `<div class="ev-game" data-state="${g.state}">${body}</div>`; };
const stack = games => `<span class="ev-stack" aria-hidden="true">${games.filter(g => artOf(g.name)).map(g => `<span class="ev-chip" data-state="${g.state}"><img src="${esc(artOf(g.name))}" alt=""></span>`).join('')}</span>`;
const clockHtml = (event, now) => {
    if (event.status === 'scheduled')
        return event.startAt > now ? `<span class="rl-time ev-clock">in ${esc(dur(event.startAt - now))}</span>` : '';
    const from = event.status === 'winding' || event.status === 'ready' ? event.since : event.dispatchAt;
    return from ? `<span class="k-worked rl-time ev-clock" data-worked="${esc(new Date(from).toISOString())}">${esc(running(now - from))}</span>` : '';
};
export function eventCardHtml(event, { now = Date.now(), words = '', held = '', meter = '', people = '', actions = '', tag: named = '' } = {}) {
    const ended = !(event.status in PHASE), tone = TONE[event.status] || 'wait', games = eventGames(event), word = named || WORD[event.status] || 'Checking';
    const log = eventLog(event), said = eventWhy(event) || words, tag = `<span class="k-state-tag" data-tone="${tone}"><i aria-hidden="true"></i><span>${esc(word)}</span></span>`;
    const term = !ended && log.length ? `<section class="k-term ev-term" aria-label="What it’s doing"><header class="k-term-head"><span>right now</span></header><ol class="k-term-lines">${log.slice(-3).map(r => `<li><time>${esc(clockAt(r.at))}</time><span>${esc(r.words)}</span></li>`).join('')}</ol></section>` : '';
    const story = ended && log.length ? `<details class="k-fold" data-board-details="event-trace"><summary>What happened</summary><ul class="k-ledger dense">${log.map(r => `<li><span class="k-ledger-label">${esc(r.words)}</span><span class="k-ledger-value">${esc(span(r))}</span></li>`).join('')}</ul></details>` : '';
    const body = `${railHtml(rail(event, now, games))}<div class="ev-body${term ? ' two' : ''}">${games.length ? `<div class="ev-games">${games.map(tile).join('')}</div>` : ''}${meter}${term}</div><footer class="ev-foot"><span class="ev-held"><i aria-hidden="true"></i>${esc(held)}</span>${story}<div class="ev-keys">${actions}</div></footer>`;
    const title = event.action?.href ? `<a class="ev-title" id="company-event-title" href="${esc(event.action.href)}" data-link>${esc(event.title)}</a>` : `<span class="ev-title" id="company-event-title">${esc(event.title)}</span>`;
    if (ended) {
        const range = [event.startAt && clockAt(event.startAt), Date.parse(event.result?.at) && clockAt(Date.parse(event.result.at))].filter(Boolean).join(' to ');
        return `<section class="ca-board-sec ev-sec" aria-labelledby="company-event-title"><details class="ev-fold" data-board-details="event-card"><summary class="k-glass-clear ev-strip" data-tone="${tone}">${tag}<span class="ev-strip-what">${title}<small>${esc(said)}</small></span>${stack(games)}<time>${esc(range)}</time><i class="ev-strip-go" aria-hidden="true">${G.chev}</i></summary><div class="ev-open rl-now k-card k-glass-clear" data-rest data-tone="${tone}">${body}</div></details></section>`;
    }
    return `<section class="ca-board-sec ev-sec" aria-labelledby="company-event-title"><div class="ev rl-now k-card k-lit-glass" data-tone="${tone}" aria-label="Company event"><header class="rl-now-head">${people}<div class="rl-now-who"><b>${title}</b><small><span role="status">${esc(said)}</span></small></div><div class="rl-now-right">${tag}${clockHtml(event, now)}</div></header>${body}</div></section>`;
}
