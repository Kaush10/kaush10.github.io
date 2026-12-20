import { keyState } from './company-release-model.js';
import { linkHref } from './internal-links.js';
import { live, liveRefresh } from './live.js';
import { api } from './api.js';
import { glassLens } from './glass-lens.js';
import { deskName } from './desk.js';
import { onChatDrafts } from './chat-memory.js';
import { draftRowHtml } from './chat-draft-row.js';
import { brainShort } from './company.js';
import { $, avatar, esc, isGemini, isOpenAI, providerMark, toast, workedTag } from './ui.js';
import { focusLineHtml, personFocus, wakeLineHtml } from './company-board.js';
import { onScheduler, schedulerState } from './scheduler-live.js';
import { subagentChipHtml } from './company-subagents.js';
import { endTag } from './company-turn-end.js';
import { openAskJane } from './ask-jane.js';
import { pickMenu } from './pick-menu.js';
import { companyListControls, showRunDates } from './company-list-controls.js';
import { navigate, onRoute, lazyRoute } from './router.js';
import { companyFoot, companyNav, companySection, companyTitle, listView, setListView, showsSwitch, workLight } from './company-navigation.js';
import { prepareCompanyStyles } from './company-frame.js';
export { prepareCompanyStyles } from './company-frame.js';
import { wireEmployeeDrops } from './company-attachments.js';
import { captureList, flowList } from './motion.js';
import { stableHTML } from './stable-html.js';
import { cache, loadPeople, onPeople, personHref } from './session-activity.js';
const isPhone = () => document.body.classList.contains('ph');
const deskOf = p => deskName(p.role);
const asideNow = new Set();
const attachToPerson = (id, files) => import('./company-app.js').then(m => m.attachToPerson(id, files)).catch(error => toast(error.message));
const mountWorkingJane = lazyRoute(() => import('./working-jane.js').then(m => m.mountWorkingJane));
const PIN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/></svg>';
let releaseWords = new Map();
const noteReleases = d => { releaseWords = new Map([...(d?.waiting || []).map(w => [w.commit, 'In line']), ...(d?.live?.commit ? [[d.live.commit, 'Live']] : []), ...(d?.running?.commit ? [[d.running.commit, 'Shipping']] : [])].filter(([c]) => c)); };
const releaseWord = hash => { for (const [c, w] of releaseWords)
    if (c.startsWith(hash) || hash.startsWith(c))
        return w; return ''; };
const listState = { query: '', runsQuery: '', scroll: 0, person: null };
function css() { prepareCompanyStyles().catch(() => { }); }
const listTime = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const listDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const ago = (iso) => {
    if (!iso)
        return '';
    const d = new Date(iso);
    const now = new Date();
    if (d.toDateString() === now.toDateString())
        return listTime.format(d);
    const y = new Date(now);
    y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString())
        return 'Yesterday';
    return listDate.format(d);
};
const rowMemo = new WeakMap(), focusMemo = new WeakMap();
const workHoldOf = id => schedulerState()?.waiting?.find(w => w.person?.id === id && w.wake === 'hold') || null;
const focusOf = (id) => {
    const s = schedulerState();
    if (!s || typeof s !== 'object')
        return focusLineHtml(personFocus(s, id));
    let m = focusMemo.get(s);
    if (!m)
        focusMemo.set(s, m = new Map());
    if (!m.has(id))
        m.set(id, focusLineHtml(personFocus(s, id)));
    return m.get(id);
};
function rowInner(p, current) {
    const on = p.id === current, top = topState(p), draft = draftRowHtml(`company:${p.id}`), focus = (p.wake && !p.wakeUnavailable && wakeLineHtml(p.wake, !!p.overdue)) || focusOf(p.id);
    const sig = `${on}\u0001${top}\u0001${draft}\u0001${focus}\u0001${!!p.answer?.unread}`, kept = rowMemo.get(p);
    if (kept?.sig === sig)
        return kept.html;
    const gone = p.status === 'retired';
    const last = p.last ? `${p.last.mine ? 'You: ' : p.last.mail ? (p.last.who ? `${p.last.dir === 'to' ? 'To' : 'From'} ${p.last.who}: ` : 'Mail: ') : ''}${p.last.text}` : gone ? 'Retired' : 'No messages yet';
    const html = `<a class="ca-row k-side-row k-select-row${on ? ' on' : ''}" href="${personHref(p)}${p.answer?.unread ? '#answer' : p.proposals?.length ? '#proposal' : ''}" data-link data-id="${esc(p.id)}"${p.answer?.unread ? ' data-answered' : ''}${on ? ' aria-current="page"' : ''}>
    <span class="ca-pic">${p.id === 'JANE' ? '<span class="k-orb" style="--size:44px" data-state="idle"><i></i></span>' : avatar(p, { gone })}${busy(p) || p.helpers?.count ? '<i class="ca-live" role="img" aria-label="Working now"></i>' : ''}</span>
    <span class="ca-main"><span class="ca-top"><b>${esc(p.name)}</b><span class="ca-desk">${esc(p.id === 'JANE' ? 'Assistant' : deskOf(p))}</span>${p.pinned ? `<i class="ca-pinned" role="img" aria-label="Pinned">${PIN}</i>` : ''}${top}</span>
      <span class="ca-sub"><span class="ca-last">${draft || esc(last)}</span></span><span class="ca-row-meta">${focus}${brainTag(p.brain)}</span></span><span class="ca-drop" aria-hidden="true">Attach images to ${esc(p.name)}</span></a>`;
    rowMemo.set(p, { sig, html });
    return html;
}
function row(p, current, rows = null) {
    if (!rows)
        return `<li data-key="${esc(p.id)}">${rowInner(p, current)}</li>`;
    rows.set(p.id, rowInner(p, current));
    return `<li data-key="${esc(p.id)}" data-k-own></li>`;
}
const since = (iso) => { const ms = Date.now() - Date.parse(iso); if (!Number.isFinite(ms))
    return ''; const m = Math.max(0, Math.floor(ms / 60e3)); return m < 1 ? 'now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : m < 10080 ? `${Math.floor(m / 1440)}d` : `${Math.floor(m / 10080)}w`; };
const topState = (p) => {
    const at = p.at ? esc(since(p.at)) : '', tip = p.at ? esc(ago(p.at)) : '';
    const working = busy(p), when = working ? (p.workingSince ? workedTag(p.workingSince) : '') : at ? `<time datetime="${esc(p.at)}">${at}</time>` : '';
    const lamps = lampsOf(p), words = [working ? 'Working' : '', ...lamps.map((k) => LAMP[k] || laterWord(p))].filter(Boolean).join(', ');
    const stack = `<span class="k-lamps" data-key="lamps">${lamps.map((k) => `<i class="k-lamp" data-lamp="${k}" data-key="${k}" role="img" aria-label="${esc(LAMP[k] || laterWord(p))}"></i>`).join('')}<span class="k-lamp-orb" data-key="orb"><span class="k-state-orb" data-orb-state="${working ? 'working' : 'idle'}"${working ? ' role="img" aria-label="Working"' : ' aria-hidden="true"'}></span></span></span>`;
    if (p.helpers?.count)
        return `<span class="ca-top-state" data-tip="${esc(words || `${p.helpers.count} working`)}">${subagentChipHtml(p.helpers, { mark: providerMark, time: p.helpers.since ? workedTag(p.helpers.since) : '' })}${stack}</span>`;
    return `<span class="ca-top-state" data-tip="${esc(words)}${words && !working && tip ? ' · ' : ''}${working ? '' : tip}">${stack}${when}</span>`;
};
const LAMP = { proposal: 'Proposal to see', answer: 'Answered you', needs: 'Needs you', input: 'Waiting for your input' };
const busy = (p) => p.working && !p.input;
const needOf = (p) => (p?.need && asideNow.has(`${p.need.id}:${p.need.questionId}`) ? { ...p.need, state: 'set-aside' } : p?.need);
const needsYou = (p) => { const need = needOf(p); return need ? need.state === 'active' : !!(p.waiting && p.wait?.ask) || p.wait?.wake === 'kaush'; };
const laterWord = (p) => />([^<]+)</.exec(endTag(p))?.[1] || 'Carrying on';
const lampsOf = (p) => {
    const lit = [p.proposals?.length ? 'proposal' : '', p.answer?.unread ? 'answer' : '', needsYou(p) ? 'needs' : '', p.input ? 'input' : ''].filter(Boolean);
    return lit.includes('needs') || p.input || p.working || !endTag(p) ? lit : ['later', ...lit];
};
export const chatRowHtml = row;
const brainTag = (brain) => {
    if (!brain?.model)
        return '';
    const name = brainShort(brain);
    return `<span class="ca-brain" role="img" aria-label="${esc(name)}">${providerMark(brain.model)}</span>`;
};
const SORTS = ['recent', 'working', 'name', 'team'];
const SHOW_ALL = { working: false, answered: false, claude: true, chatgpt: true, retired: true };
let sortFallback = 'recent', showFallback = { ...SHOW_ALL };
const sortMode = () => {
    try {
        const v = localStorage.getItem('ca-sort');
        return SORTS.includes(v) ? v : 'recent';
    }
    catch {
        return sortFallback;
    }
};
const showMode = () => {
    try {
        return { ...SHOW_ALL, ...JSON.parse(localStorage.getItem('ca-show') || '{}') };
    }
    catch {
        return showFallback;
    }
};
const bandOf = (p) => p.pinned ? -1 : needsYou(p) || p.input ? 0 : p.answer?.unread ? 1 : p.proposals?.length ? 2 : p.working ? 3 : 4;
const waitingOnYou = (p) => bandOf({ ...p, pinned: false, working: false }) < 4;
const bandTime = (p) => Date.parse(p.working ? p.workingSince : p.finishedAt || p.at) || 0;
const banded = (list) => {
    const rows = list.map((p) => ({ p, band: bandOf(p), time: bandTime(p) }));
    return rows.sort((a, b) => a.band - b.band || (a.band < 0 ? 0 : b.time - a.time || String(a.p.id).localeCompare(String(b.p.id), undefined, { numeric: true }))).map((r) => r.p);
};
const narrowed = (show) => Object.keys(SHOW_ALL).some((k) => show[k] !== SHOW_ALL[k]);
function listHtml(people, q, current, by = 'recent', show = SHOW_ALL, rows = null) {
    const needle = q.trim().toLowerCase();
    const hit = (p) => !needle || [p.name, p.project, deskOf(p), p.last?.text].some((s) => String(s || '').toLowerCase().includes(needle));
    const shown = (p) => (!show.working || p.working) && (!show.answered || waitingOnYou(p)) && (!p.brain?.model || isGemini(p.brain.model) || (isOpenAI(p.brain.model) ? show.chatgpt : show.claude));
    let act = people.filter((p) => p.status !== 'retired' && (p.id === current || hit(p) && shown(p)));
    const old = people.filter((p) => p.status === 'retired' && (p.id === current || show.retired && hit(p) && shown(p)));
    if (by === 'recent' || by === 'working')
        act = banded(act);
    if (by === 'name')
        act = [...act].sort((a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true }));
    if (!act.length && !old.length)
        return `<p class="ca-empty k-muted">${needle ? 'Nobody matches that.' : narrowed(show) ? 'Nobody matches what the sort menu shows.' : 'Nobody here yet.'}</p>`;
    let main = `<ul class="ca-list">${act.map((p) => row(p, current, rows)).join('')}</ul>`;
    if (by === 'team') {
        const groups = new Map();
        const add = (key, label, order, p) => (groups.get(key) || groups.set(key, { label, order, rows: [] }).get(key)).rows.push(p);
        for (const p of banded(act)) {
            if (p.pinned)
                add('pinned', 'Pinned', -1, p);
            else
                add(p.team?.key || 'other', p.team?.label || 'Everyone else', p.team?.order ?? 3, p);
        }
        main = [...groups.values()].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label))
            .map((g) => `<section class="ca-group"><h2 class="ca-group-h"><span>${esc(g.label)}</span><span class="k-faint">${g.rows.length}${g.rows.some((p) => p.working) ? ` · ${g.rows.filter((p) => p.working).length} working` : ''}</span></h2><ul class="ca-list">${g.rows.map((p) => row(p, current, rows)).join('')}</ul></section>`).join('');
    }
    return `${main}
    ${old.length ? `<details class="ca-archive"${needle || old.some(p => p.id === current) ? ' open' : ''}><summary><span>Archive</span><span class="k-faint">${old.length} retired</span></summary><ul class="ca-list">${old.map((p) => row(p, current, rows)).join('')}</ul></details>` : ''}`;
}
const segHtml = companyNav;
const shownTab = (path = globalThis.companyDemoLocation.pathname) => companySection(path);
const LAST_CHAT = 'ca-last-chat';
const lastChat = () => { try {
    return localStorage.getItem(LAST_CHAT);
}
catch {
    return null;
} };
const keepChat = (id) => { try {
    localStorage.setItem(LAST_CHAT, id);
}
catch { } };
const skelRow = ([name, last]) => `<li><div class="ca-row k-skel-row" aria-hidden="true"><span class="ca-pic"><i class="k-skel-c"></i></span><span class="ca-main"><span class="ca-top"><b><i class="k-skel-t" style="--w:${name}"></i></b></span><span class="ca-sub"><span class="ca-last"><i class="k-skel-t" style="--w:${last}"></i></span></span></span></div></li>`;
const LIST_SKEL = `<ul class="ca-list" data-loading>${[['5em', '14em'], ['4.5em', '12em'], ['5.5em', '15em'], ['4em', '11em'], ['5em', '13em'], ['4.5em', '14.5em'], ['5.5em', '10em']].map(skelRow).join('')}</ul>`;
function mountList(el, { current = null } = {}) {
    el.innerHTML = `<div class="ca-listpane k-side-pane">
    ${isPhone() ? '' : companyTitle()}
    ${isPhone() ? '' : segHtml(listView(globalThis.companyDemoLocation.pathname) === 'runs' ? 'runs' : 'people', { work: false })}
    ${companyListControls()}
    <div class="ca-people k-side-list" data-list>${cache.people ? '' : LIST_SKEL}</div><div class="ca-people ca-runs k-side-list" data-runs-list hidden></div>${isPhone() ? '' : companyFoot(globalThis.companyDemoLocation.pathname)}</div>`;
    const listEl = $('[data-list]', el), runsBox = $('[data-runs-list]', el), navRow = $('.ca-navrow', el) || $('[data-list-controls]', el), sortBtn = $('[data-filter]', el);
    const q = $('[data-q]', el);
    let runsList = null, gone = false;
    const applyView = () => {
        const runs = listView(globalThis.companyDemoLocation.pathname) === 'runs';
        listEl.hidden = runs;
        runsBox.hidden = !runs;
        for (const a of navRow.querySelectorAll('.ca-seg a')) {
            if ((linkHref(a).endsWith('/history')) === runs)
                a.setAttribute('aria-current', 'page');
            else
                a.removeAttribute('aria-current');
        }
        sortBtn.setAttribute('aria-label', runs ? 'Show runs' : 'Sort and show');
        sortBtn.classList.toggle('narrowed', runs ? !!listState.runsQuery.trim() : narrowed(showMode()));
        q.setAttribute('aria-label', runs ? 'Search runs by day or date' : 'Search agents and messages');
        const want = runs ? listState.runsQuery : listState.query;
        if (q.value !== want)
            q.value = want;
        if (runs && !isPhone() && !runsList)
            Promise.all([import('./company-history.js'), prepareCompanyStyles()]).then(([m]) => {
                if (gone || runsList || listView(globalThis.companyDemoLocation.pathname) !== 'runs')
                    return;
                runsList = m.mountRunsList(runsBox);
                runsList.setQuery(listState.runsQuery);
            }).catch(() => { if (!gone && listView(globalThis.companyDemoLocation.pathname) === 'runs')
                runsBox.textContent = 'Runs could not load. Switch to Agents and try again.'; });
        if (!runs && runsList) {
            runsList.destroy();
            runsList = null;
        }
        if (runsList && companySection(globalThis.companyDemoLocation.pathname) !== 'runs')
            runsList.select(null);
    };
    applyView();
    navRow.addEventListener('click', (e) => {
        const a = e.target.closest('.ca-seg a');
        if (!a || isPhone() || showsSwitch(globalThis.companyDemoLocation.pathname))
            return;
        e.preventDefault();
        e.stopPropagation();
        setListView(linkHref(a).endsWith('/history') ? 'runs' : 'chats');
        applyView();
    });
    const ask = el.querySelector('[data-ask-company]');
    if (ask) {
        ask.dataset.keys = 'ask';
        ask.addEventListener('click', () => openAskJane(ask));
    }
    let cur = current, revealCurrent = !!current;
    const reveal = () => {
        if (!revealCurrent || isPhone())
            return;
        const chosen = [...listEl.querySelectorAll('.ca-row')].find(a => a.dataset.id === cur);
        if (chosen) {
            chosen.scrollIntoView({ block: 'nearest' });
            revealCurrent = false;
        }
    };
    const lens = isPhone() ? null : glassLens(listEl, { row: '.ca-row[data-id]', key: (a) => a.dataset.id, parts: ['.ca-pic', '.ca-main'], offset: (a) => flow.offset(a.closest('li')) });
    const flow = isPhone() ? null : flowList(listEl, { selector: '.ca-list > li[data-key]', key: n => n.dataset.key });
    const draw = (animate = false) => {
        if (!cache.people)
            return;
        const rows = new Map(), html = listHtml(cache.people, listState.query, cur, sortMode(), showMode(), rows);
        const own = [...listEl.querySelectorAll('li[data-k-own][data-key]')];
        if (listEl._viewHTML === html && own.every((li) => li._viewHTML === rows.get(li.dataset.key))) {
            reveal();
            return;
        }
        const settle = animate ? (flow ? flow.capture() : captureList(listEl, { selector: '.ca-list > li[data-key]', key: n => n.dataset.key })) : null;
        stableHTML(listEl, html);
        for (const li of listEl.querySelectorAll('li[data-k-own][data-key]')) {
            const inner = rows.get(li.dataset.key);
            if (inner != null)
                stableHTML(li, inner);
        }
        settle?.();
        lens?.refresh();
        aimLens();
        reveal();
    };
    let lensOn;
    const aimLens = () => { if (lensOn === cur)
        return; lensOn = cur; lens?.select(cur); };
    const move = () => draw(true);
    draw();
    q.addEventListener('input', () => {
        if (listView(globalThis.companyDemoLocation.pathname) === 'runs') {
            listState.runsQuery = q.value;
            sortBtn.classList.toggle('narrowed', !!q.value.trim());
            runsList?.setQuery(q.value);
            return;
        }
        listState.query = q.value;
        flow?.clear();
        draw();
    });
    const sortKey = el.querySelector('[data-filter]');
    sortKey.addEventListener('click', () => {
        if (listView(globalThis.companyDemoLocation.pathname) === 'runs')
            return showRunDates(sortKey, q);
        const n = (f) => cache.people?.filter((p) => p.status !== 'retired' && f(p)).length || 0;
        const count = (k) => (k === 'answered' ? null : cache.totals?.[k]) ?? ({ working: n((p) => p.working), answered: n(waitingOnYou) })[k];
        const show = showMode();
        pickMenu(sortKey, { label: 'Sort and show', value: sortMode(), sections: [
                { label: 'Sort', items: [['recent', 'Recent'], ['working', 'Working first'], ['name', 'Name'], ['team', 'By team']].map(([value, label]) => ({ value, label })) },
                { label: 'Show', items: [['working', 'Working now only'], ['answered', 'Waiting on you'], ['claude', 'Claude', providerMark('claude')], ['chatgpt', 'ChatGPT', providerMark('gpt')], ['retired', 'Retired']]
                        .map(([value, label, mark]) => ({ value, label, mark, toggle: true, on: show[value], sub: count(value) ? `${count(value)} now` : '' })) },
            ],
            onPick(v) {
                try {
                    localStorage.setItem('ca-sort', v);
                }
                catch {
                    sortFallback = v;
                }
                move();
            },
            onToggle(k, on) {
                const next = { ...showMode(), [k]: on };
                try {
                    localStorage.setItem('ca-show', JSON.stringify(next));
                }
                catch {
                    showFallback = next;
                }
                sortKey.classList.toggle('narrowed', narrowed(next));
                move();
            } });
    });
    let draftDraw = 0;
    const patchDraft = key => {
        if (!key.startsWith('company:'))
            return true;
        const line = listEl.querySelector(`li[data-key="${CSS.escape(key.slice(8))}"] .ca-last`), html = draftRowHtml(key);
        if (!line)
            return true;
        if (!html)
            return false;
        if (line.innerHTML !== html) {
            line.innerHTML = html;
            const li = line.closest('li');
            if (li)
                li._viewHTML = null;
        }
        return true;
    };
    const drafted = (key, remote) => { clearTimeout(draftDraw); if (remote)
        return draw(); draftDraw = setTimeout(() => patchDraft(key) || draw(), 400); };
    let focusKey = null;
    const scheduled = () => { const key = (cache.people || []).map(p => p.id + '=' + focusOf(p.id)).join('|'); if (key === focusKey)
        return; focusKey = key; draw(); };
    const offs = [onPeople(move), onScheduler(scheduled), onChatDrafts(drafted), () => clearTimeout(draftDraw), wireEmployeeDrops(listEl, {
            person: id => cache.people?.find(p => p.id === id), attach: attachToPerson, navigate, notify: toast,
        })];
    loadPeople({ shown: !!cache.people }).catch((e) => !cache.people && (listEl.innerHTML = `<p class="ca-empty k-muted">${esc(e.message)}</p>`));
    const back = () => { if (gone || document.visibilityState !== 'visible')
        return; flow?.clear(); lens?.refresh(); };
    document.addEventListener('visibilitychange', back);
    addEventListener('pageshow', back);
    offs.push(() => { document.removeEventListener('visibilitychange', back); removeEventListener('pageshow', back); });
    const keepLitTime = () => requestAnimationFrame(() => { for (const a of $('.ca-sidefoot', el)?.getAnimations({ subtree: true }) || [])
        if (/^k-lit-/.test(a.animationName))
            a.startTime = 0; });
    const lightWork = () => {
        const w = workLight(cache.people || []);
        for (const key of el.querySelectorAll('.ca-sidefoot a[href$="/work"],.ca-navrow .ca-work')) {
            if (w) {
                key.dataset.lit = w.lit;
                key.dataset.litTone = w.tone;
                key.dataset.tip = w.words;
            }
            else {
                delete key.dataset.lit;
                delete key.dataset.litTone;
                delete key.dataset.tip;
            }
            key.setAttribute('aria-label', w ? `Work: ${w.words}` : 'Work');
        }
        const tab = isPhone() ? el.closest('.ph-screen')?.querySelector('.corp-top [data-pagetab="work"]') : null;
        if (tab) {
            if (w)
                tab.dataset.waiting = w.tone;
            else
                delete tab.dataset.waiting;
        }
        keepLitTime();
    };
    offs.push(onPeople(lightWork));
    lightWork();
    const door = $('.ca-sidefoot .ca-releases', el);
    if (door) {
        let t = 0;
        const read = async () => {
            clearTimeout(t);
            if (gone)
                return;
            if (document.visibilityState === 'visible') {
                try {
                    const ships = await api('GET', '/api/company/ships?limit=1'), r = ships?.running;
                    noteReleases(ships);
                    const shown = r ? keyState(ships) : null;
                    if (r) {
                        door.dataset.lit = 'live';
                        door.dataset.litTone = shown.tone;
                        door.dataset.tip = shown.words;
                    }
                    else {
                        delete door.dataset.lit;
                        delete door.dataset.litTone;
                        delete door.dataset.tip;
                    }
                    keepLitTime();
                    door.setAttribute('aria-label', r ? `Releases: ${r.from?.name || 'a teammate'} is shipping. ${shown.words}` : 'Releases');
                }
                catch { }
            }
            if (!gone)
                t = setTimeout(read, 60000);
        };
        const seen = () => { if (document.visibilityState === 'visible')
            read(); };
        document.addEventListener('visibilitychange', seen);
        offs.push(() => { clearTimeout(t); document.removeEventListener('visibilitychange', seen); }, liveRefresh(read, '/api/company/ships'));
        read();
    }
    return {
        setCurrent(id) {
            cur = id;
            revealCurrent = !!id;
            applyView();
            draw();
            for (const a of el.querySelectorAll('.ca-doors a, .ca-sidefoot a')) {
                const on = companySection(linkHref(a)) === shownTab();
                if (on)
                    a.setAttribute('aria-current', 'page');
                else
                    a.removeAttribute('aria-current');
            }
            for (const a of listEl.querySelectorAll('.ca-row')) {
                const on = a.dataset.id === id;
                a.classList.toggle('on', on);
                if (on)
                    a.setAttribute('aria-current', 'page');
                else
                    a.removeAttribute('aria-current');
            }
            aimLens();
        },
        unmount: () => { gone = true; offs.forEach((o) => o()); flow?.destroy(); lens?.destroy(); runsList?.destroy(); runsList = null; },
    };
}
function wireLive() {
    const reload = () => loadPeople().catch(() => { });
    return live.on('open', reload);
}
export function mountPhoneChats(el) {
    css();
    el.innerHTML = '<div class="section-page k-view"></div>';
    const list = mountList(el.firstElementChild);
    const head = el.querySelector('.ca-listpane > .ca-title');
    if (head)
        el.firstElementChild.prepend(head);
    const off = wireLive();
    return () => { off(); list.unmount(); };
}
export { mountList, listState, asideNow, deskOf, isPhone, css, lastChat, keepChat, wireLive, workHoldOf, needOf, PIN, releaseWord, mountWorkingJane };
