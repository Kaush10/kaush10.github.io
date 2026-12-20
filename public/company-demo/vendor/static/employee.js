import { liveRefresh } from './live.js';
import { api } from './api.js';
import { DESK } from './desk.js';
import { live } from './live.js';
import { md } from './md.js';
import { navigate } from './router.js';
import { brainName, ROLE, T3_STATUS } from './system.js';
import { $, ago, avatar, esc, fmtDay, fmtTime, ICONS, sheet, toast, workedTag } from './ui.js';
import { autoLoad, listEnd, keepPrepend } from './auto-load.js';
import { chatDraft, saveChatDraft, onChatDrafts } from './chat-memory.js';
import { waitWords } from './company-turn-end.js';
const CSS = `
.emp-head { display: flex; align-items: center; gap: var(--k-s4); }
.emp-head .k-avatar { width: 56px; height: 56px; font-size: var(--k-t-lg); }
.watch-band .k-avatar { width: 40px; height: 40px; flex: none; }
.watch-band .emp-who > div { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.watch-band .k-pill, .watch-band .k-btn, .watch-band .k-icon-btn { flex: none; }
.emp-who { flex: 1; min-width: 0; }
.emp-who h1 { margin: 0; }
.emp-who .k-muted { margin: 0; }
.emp-stats { max-width: 520px; margin-bottom: var(--k-s6); }
.emp-cols { margin-top: var(--k-s6); }
.emp-older { text-align: center; }
.emp-seg { display: none; margin: 0 0 var(--k-s3); width: 100%; }
.emp-seg button { flex: 1; }
.emp-chips { width: max-content; max-width: 100%; margin: var(--k-s2) 0 var(--k-s3); }
.emp-chips button { padding: 4px 12px; min-width: 44px; font-size: var(--k-t-xs); }
.emp-older { margin: 0; }
.emp-older button { background: none; border: 0; color: var(--k-text-2); font: inherit; text-decoration: underline; cursor: pointer; padding: var(--k-s2); }
.emp-mail { display: grid; gap: var(--k-s3); }
.emp-msg { display: grid; grid-template-columns: 28px 1fr; gap: var(--k-s3); }
.emp-msg .k-avatar { width: 28px; height: 28px; font-size: var(--k-t-xs); }
.emp-msg-top { display: flex; gap: var(--k-s2); align-items: baseline; }
.emp-msg-top b { font-weight: 600; }
.emp-msg-text { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.emp-say, .watch-say { display: flex; gap: var(--k-s2); align-items: center; position: sticky; bottom: 0; padding: var(--k-s3) 0 calc(var(--k-s3) + env(safe-area-inset-bottom, 0px));
  background: var(--k-glass); -webkit-backdrop-filter: var(--k-blur); backdrop-filter: var(--k-blur); }
.emp-say .k-input, .watch-say .k-input { flex: 1; }
.send-circle { flex: none; width: 44px; height: 44px; border-radius: 50%; border: 0; background: #fff; color: #000; display: grid; place-items: center; cursor: pointer; }
.send-circle:disabled { opacity: .4; }
.watch-band { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; gap: var(--k-s3); padding: var(--k-s3) var(--k-s4); border-radius: var(--k-r-lg, 20px);
  background: var(--k-glass); -webkit-backdrop-filter: var(--k-blur); backdrop-filter: var(--k-blur); box-shadow: 0 0 0 .5px var(--k-line-strong); }
.watch-band .emp-who { font-size: var(--k-t-sm); }
/* desktop: a flat header like person chats (not a glass capsule over a scrolling pane): solid, covered above, hairline below */
body:not(.ph) .watch-band { background: var(--k-bg); border-radius: 0; box-shadow: 0 .5px 0 var(--k-line-strong); padding-inline: 0; }
body:not(.ph) .watch-band::before { content: ''; position: absolute; z-index: -1; inset: -50vh 0 0; background: var(--k-bg); pointer-events: none; }
.watch-band, .watch .thread-log, .watch-say { max-width: 820px; width: 100%; margin-left: auto; margin-right: auto; box-sizing: border-box; }
.watch .thread-log { padding-bottom: var(--k-s6); }
.watch-say { box-shadow: 0 var(--k-s6) 0 var(--k-bg); }   /* covers the scroller's end padding so text never shows below the composer */
@media (max-width: 1199px) {
  .emp-seg { display: flex; }
  .emp-cols { margin-top: 0; }
  .emp-cols[data-seg="mail"] .emp-aside, .emp-cols[data-seg="work"] .emp-main { display: none; }
}
body.ph .emp-msg-text:not(.open) { display: -webkit-box; -webkit-line-clamp: 6; -webkit-box-orient: vertical; overflow: hidden; }   /* one mail is up to 25 lines: six, tap for the rest */
body.ph .section-page:not(.watch) .page-crumbs { display: none; }   /* the phone's own bar carries Back */
body.ph .emp-say { position: sticky; bottom: var(--ph-bottom); margin: 0 calc(var(--k-s4) * -1); padding-bottom: var(--k-s3); background: var(--k-bg); padding-left: max(var(--k-s4), env(safe-area-inset-left, 0px)); padding-right: max(var(--k-s4), env(safe-area-inset-right, 0px)); z-index: 3; }
body.ph .emp-cols .emp-main { padding-bottom: 0; }
body.ph .section-page.watch { position: fixed; z-index: 1; inset: 0; display: flex; flex-direction: column; padding: 0; margin: 0; max-width: none; min-height: 0; background: var(--k-bg); }
body.ph.ph-kb .section-page.watch { top: var(--vvt, 0px); bottom: auto; height: var(--vvh, 100dvh); }
.watch .page-crumbs { display: none; }   /* the band carries Back on every device: one back, no empty band above */
body.ph .watch-band { position: static; flex: none; border-radius: 0; padding-top: calc(env(safe-area-inset-top, 0px) + var(--k-s2)); }
body.ph .watch .page-body { flex: 1; min-height: 0; display: flex; flex-direction: column; margin: 0; }
body.ph .watch .thread-log { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: var(--k-s3); max-width: none; align-content: start; }
body.ph .watch-say { position: static; flex: none; max-width: none; padding-left: max(var(--k-s3), env(safe-area-inset-left, 0px)); padding-right: max(var(--k-s3), env(safe-area-inset-right, 0px)); }
body.ph .watch-band { max-width: none; padding-left: max(var(--k-s3), env(safe-area-inset-left, 0px)); padding-right: max(var(--k-s3), env(safe-area-inset-right, 0px)); }
`;
const css = () => document.getElementById('emp-css') || document.head.append(Object.assign(document.createElement('style'), { id: 'emp-css', textContent: CSS }));
const roleName = (r) => ROLE[r]?.name || (r ? r.replace(/-/g, ' ') : 'Agent');
const desk = (r) => DESK[r] || roleName(r);
const workText = (title = '') => {
    const what = String(title).split(' · ').pop().trim();
    return /^\d+$/.test(what) ? `Task ${what}` : what;
};
const kTok = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : `${Math.round(n / 1000)}k`);
const stateOf = (e) => (e.status === 'retired' ? 'retired' : e.working ? 'working' : e.waitingOnKaush ? 'waiting' : e.wait ? 'event' : 'idle');
const STATE = { working: ['Working', 'work live'], waiting: ['Waiting on you', 'talk'], event: ['Waiting', 'plain'], idle: ['Idle', 'plain'], retired: ['Retired', 'plain'] };
const pill = (st) => `<span class="k-pill ${STATE[st][1]}">${STATE[st][0]}</span>`;
export const slug = (e) => String(e.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
const skeleton = '<div class="k-statusline"><span class="k-skeleton lg w60"></span></div><span class="k-skeleton"></span><span class="k-skeleton w60"></span><span class="k-skeleton w40"></span>';
const failure = (el, e, retry) => {
    el.innerHTML = `<p class="err">${esc(e.message)}</p><button class="k-btn" data-retry>Retry</button>`;
    $('[data-retry]', el).onclick = retry;
};
function frame(root, back, backLabel, cls = '') {
    root.innerHTML = `<div class="section-page k-view push ${cls}"><nav class="page-crumbs"><a class="k-back page-back" href="${esc(back)}" data-link>${ICONS.back}<span>${esc(backLabel)}</span></a></nav><main class="page-body">${skeleton}</main></div>`;
    return $('.page-body', root);
}
function memoryHtml(e) {
    if (!e.context)
        return '<div class="k-stat"><div class="k-stat-label">Memory not measured yet</div></div>';
    const { used, max } = e.context, pct = Math.min(100, (used / max) * 100);
    const dot = (c) => `<i aria-hidden="true" style="display:inline-block;width:6px;height:6px;border-radius:50%;background:var(${c});margin-right:6px"></i>`;
    const label = e.full ? `${dot('--k-bad')}Due to hand over` : 'Memory';
    return `<div class="k-stat"><div class="k-stat-value">${Math.round(pct)}<small>%</small></div><div class="k-stat-label">${label}</div>
    <div class="k-meter"><div class="k-bar"><i style="width:${pct.toFixed(1)}%"></i></div></div></div>`;
}
function statusLine(e, staff) {
    const last = (e.work || []).at(-1);
    if (e.status === 'retired') {
        const next = staff.find((x) => x.successorOf?.id === e.id);
        return `Retired${e.retired?.at ? ` ${esc(fmtDay(e.retired.at).toLowerCase())} ${esc(fmtTime(e.retired.at))}` : ''}${next ? `, handed over to <a href="/company/agents/${esc(slug(next))}" data-link>${esc(next.name)}</a>` : ', not replaced'}.`;
    }
    if (e.working)
        return `Working on ${esc(workText(last?.title) || 'something')}${e.workingSince ? ` for ${workedTag(e.workingSince)}` : last?.at ? `, started ${esc(ago(last.at))}` : ''}.`;
    if (e.waitingOnKaush)
        return `Waiting on you: ${esc(e.waiting?.question || 'a decision')}`;
    if (e.wait)
        return `Waiting: ${esc(waitWords(e.wait.on) || 'an event')}`;
    return e.lastActive ? `Idle since ${esc(fmtTime(e.lastActive))}.` : 'Idle.';
}
const senderName = (from) => String(from || '').replace(/\s*\(.*$/, '').trim();
const isKaush = (n) => /^kaush/i.test(n);
function mailbox(p, items, staff) {
    const byName = new Map(staff.map((s) => [s.name.toLowerCase(), s]));
    const mine = [];
    for (const m of items) {
        const from = senderName(m.from);
        const sentByMe = m.fromId === p.id || from.toLowerCase() === p.name.toLowerCase();
        if (m.to !== p.id && !sentByMe)
            continue;
        const otherName = sentByMe ? m.toName : from;
        const other = isKaush(otherName) ? { you: true, name: 'You' } : { ...(byName.get(String(otherName).toLowerCase()) || { name: otherName }), you: false };
        mine.push({ ...m, other, mine: sentByMe });
    }
    return mine.reverse();
}
function mailHtml(list, filter, limit) {
    const shown = list.filter((m) => filter === 'you' ? m.other.you : filter === 'lead' ? m.other.role === 'lead-engineer' : true);
    if (!shown.length)
        return '<p class="k-muted">No mail yet.</p>';
    let day = '';
    const page = shown.slice(-limit);
    return (shown.length > page.length ? listEnd('data-older', 'Earlier mail') : '') + page.map((m) => {
        const d = fmtDay(m.at);
        const head = d !== day ? `<div class="k-day">${esc(d)}</div>` : '';
        day = d;
        const who = m.mine ? `To ${esc(m.other.name)}` : esc(m.other.name);
        return `${head}<div class="emp-msg">${avatar(m.other.you ? { name: 'K' } : m.other, { size: 'sm' })}
      <div><div class="emp-msg-top"><b>${who}</b><span class="k-faint">${esc(fmtTime(m.at))}</span></div><p class="emp-msg-text">${esc(m.text)}</p></div></div>`;
    }).join('');
}
function stopSheet(p, threadId, done) {
    const s = sheet(`Stop ${p.name}?`, `<p class="k-muted">They stop what they are doing right now. Their work so far is kept.</p><div class="k-actions"><button class="k-btn danger" data-yes>Stop ${esc(p.name)}</button><button class="k-btn ghost" data-close>Keep going</button></div>`);
    $('[data-yes]', s.body).onclick = async () => {
        try {
            await api('POST', `/api/company/threads/${threadId}/stop`, {});
            toast('Stopped.');
        }
        catch (e) {
            toast(e.message, { tone: 'bad' });
        }
        s.close();
        done();
    };
    $('[data-close]', s.body)?.addEventListener('click', s.close);
}
export function mountEmployee(root, [name]) {
    css();
    const phone = document.body.classList.contains('ph');
    const body = frame(root, '/apps/company/people', 'Agents');
    let filter = 'all';
    let seg = 'mail';
    const draftKey = `employee:${name}`;
    let draft = chatDraft(draftKey).text, saving = false;
    const stopDraft = onChatDrafts((key, remote) => { if (remote && key === draftKey && !saving) {
        draft = chatDraft(key).text;
        const input = $('[data-say]', body);
        if (input)
            input.value = draft;
    } });
    let sig = '';
    let gone = false;
    let shown = false;
    let older = phone ? 12 : 40;
    const render = ({ staff, mail }) => {
        const p = staff.find((e) => slug(e) === name || e.name.toLowerCase() === name);
        if (!p)
            return void (body.innerHTML = `<p class="k-muted">Nobody here goes by “${esc(name)}”. <a href="/apps/company/people" data-link>See the agents</a>.</p>`);
        const s = JSON.stringify([p, mail.length, mail[0]?.id, filter, seg, older]);
        if (s === sig)
            return;
        sig = s;
        const typing = $('[data-say]', body);
        if (typing)
            draft = typing.value;
        const focused = !!typing && document.activeElement === typing;
        const st = stateOf(p);
        const retired = st === 'retired';
        const last = (p.work || []).at(-1);
        const box = mailbox(p, mail, staff);
        const spend = p.spend7d ? p.spend7d.claudeUsd + p.spend7d.codexUsd : 0;
        const recent = [...(p.work || [])].reverse().slice(0, 8);
        const first = p.name.split(' ')[0];
        body.innerHTML = `<header class="emp-head">${avatar(p, { gone: p.status === 'retired' })}<div class="emp-who"><h1 class="k-largetitle detail" style="padding:0">${esc(p.name)}</h1>
        <p class="k-muted">${esc(desk(p.role))} · ${esc(brainName(p.brain))}</p></div>${pill(st)}</header>
      <div class="k-statusline"><p>${statusLine(p, staff)}</p></div>
      <div class="k-stat-row emp-stats">${memoryHtml(p)}<div class="k-stat"><div class="k-stat-value">$${spend.toFixed(2)}</div><div class="k-stat-label">Spend, last 7 days</div></div></div>
      <div class="k-seg seg-wide emp-seg" role="group" aria-label="Section"><button data-seg="mail" aria-pressed="${seg === 'mail'}">Mail</button><button data-seg="work" aria-pressed="${seg === 'work'}">Work</button></div>
      <div class="k-cols emp-cols" data-seg="${seg}"><div class="k-col emp-main">
        <section class="k-group"><div class="k-group-head"><span class="k-eyebrow">Mailbox</span><span class="k-faint">${box.length}</span></div>
          <div class="emp-chips k-seg" role="group" aria-label="Filter">${[['all', 'All'], ['you', 'With you'], ['lead', 'With the lead']].map(([k, l]) => `<button data-chip="${k}" aria-pressed="${filter === k}">${l}</button>`).join('')}</div>
          <div class="emp-mail" data-mail>${mailHtml(box, filter, older)}</div></section>
        ${retired ? '' : `<form class="emp-say" data-form><textarea rows="1" class="k-input pill" data-say placeholder="Tell ${esc(first)}…" aria-label="Tell ${esc(first)}"></textarea><button class="send-circle" type="submit" aria-label="Send">${ICONS.send}</button></form>`}
      </div><aside class="k-col aside emp-aside">
        <section class="k-group"><div class="k-group-head"><span class="k-eyebrow">Now</span></div><div class="k-card">
          <p>${retired ? 'Not working any more.' : esc(st === 'idle' ? 'Nothing right now.' : workText(last?.title) || 'Working')}</p>
          <div class="emp-actions">${p.threadId ? `<a class="k-btn" href="/company/agents/${esc(p.threadId)}" data-link>Watch</a>` : ''}${st === 'working' ? '<button class="k-btn ghost" data-stop>Stop</button>' : ''}</div></div></section>
        <section class="k-group"><div class="k-group-head"><span class="k-eyebrow">Recent work</span></div>${recent.length ? `<div class="k-ledger dense">${recent.map((w) => {
            const link = w.ref && /^\d{4}-\d{2}-\d{2}-/.test(w.ref) ? `/apps/company/work/${esc(w.ref)}` : null;
            const inner = `<span class="k-ledger-label">${esc(workText(w.title) || 'Work')}</span><span class="k-ledger-value"><small>${esc(ago(w.at))}</small></span>`;
            return link ? `<a href="${link}" data-link>${inner}</a>` : `<div>${inner}</div>`;
        }).join('')}</div>` : '<p class="k-muted">Nothing yet.</p>'}</section>
        <section class="k-group"><div class="k-group-head"><span class="k-eyebrow">Role</span></div><p>${esc(ROLE[p.role]?.line || roleName(p.role))}</p>
          <a class="k-btn ghost" href="/library/roles/${esc(p.role)}.md" data-link>Read the role card</a></section>
      </aside></div>`;
        const input = $('[data-say]', body);
        if (input) {
            input.value = draft;
            input.readOnly = saving;
            if (focused)
                input.focus();
        }
        if (!shown) {
            shown = true;
            requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
        }
        body.dataset.pid = p.id;
        body._p = p;
    };
    let data = null;
    const load = async () => {
        const [{ staff }, mail] = await Promise.all([api('GET', '/api/company/staff'), api('GET', '/api/company/mail')]);
        data = { staff, mail: mail.mail };
        if (!gone)
            render(data);
    };
    const start = () => load().catch((e) => failure(body, e, () => ((body.innerHTML = skeleton), start())));
    body.addEventListener('click', (e) => {
        const m = e.target.closest('.emp-msg-text');
        if (m)
            m.classList.toggle('open');
        const c = e.target.closest('[data-chip]');
        if (c)
            return void ((filter = c.dataset.chip), data && render(data));
        const g = e.target.closest('[data-seg]');
        if (g && g.tagName === 'BUTTON')
            return void ((seg = g.dataset.seg), data && render(data));
        if (e.target.closest('[data-stop]') && body._p)
            stopSheet(body._p, body._p.threadId, () => load().catch(() => { }));
    });
    body.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = $('[data-say]', body), text = input.value;
        if (!text.trim() || !body._p || saving)
            return;
        saving = true;
        input.readOnly = true;
        saveChatDraft(draftKey, text);
        try {
            await api('POST', '/api/company/mail/send', { to: body._p.id, text });
            draft = '';
            input.value = '';
            saveChatDraft(draftKey, '');
            toast('Sent.');
            sig = '';
            await load();
        }
        catch (err) {
            draft = text;
            toast(err.status === 403 ? 'Only Kaush can send from here.' : err.message);
        }
        finally {
            saving = false;
            $('[data-say]', body)?.removeAttribute('readonly');
        }
    });
    body.addEventListener('input', e => { if (e.target.matches('[data-say]')) {
        draft = e.target.value;
        saveChatDraft(draftKey, draft);
    } });
    start();
    const offs = [live.on('company', () => load().catch(() => { })), live.on('agents', () => load().catch(() => { }))];
    const timer = liveRefresh(() => load().catch(() => { }), ['/api/company/staff', '/api/company/mail']);
    const stopEarlier = autoLoad(body, '[data-older]', () => {
        older += phone ? 12 : 40;
        const pane = body.closest('.ca-context') || body.closest('.ph-scroll') || document.scrollingElement;
        if (data)
            keepPrepend(pane, () => render(data));
    });
    return () => {
        gone = true;
        stopDraft();
        stopEarlier();
        offs.forEach((o) => o?.());
        timer?.();
    };
}
const scrollerOf = (el) => { for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (/auto|scroll/.test(o) && p.scrollHeight > p.clientHeight)
        return p;
} return document.scrollingElement; };
export function mountWatch(root, [id]) {
    css();
    const body = frame(root, '/apps/company/people', 'Agents');
    let gone = false, pending = false;
    const load = async () => {
        if (gone || pending)
            return;
        pending = true;
        try {
            const { person } = await api('GET', `/api/company/people/thread/${encodeURIComponent(id)}`, undefined, { fresh: true, timeoutMs: 15000 });
            if (!gone)
                navigate(person ? `/apps/company/${encodeURIComponent(person.id)}` : '/apps/company/people', { replace: true });
        }
        catch (error) {
            if (!gone)
                failure(body, error, load);
        }
        finally {
            pending = false;
        }
    };
    const resume = () => { if (document.visibilityState === 'visible')
        void load(); };
    void load();
    addEventListener('pageshow', resume);
    document.addEventListener('visibilitychange', resume);
    return () => { gone = true; removeEventListener('pageshow', resume); document.removeEventListener('visibilitychange', resume); };
}
