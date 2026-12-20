import { liveRefresh } from './live.js';
import { api } from './api.js';
import { workHtml } from './jane-steps.js';
import { md, chatMarkdown } from './md.js';
import { chatDraft, saveChatDraft, onChatDrafts, chatView, captureChatView, restoreChatView, trackChatView, promptRecall, chatBottom } from './chat-memory.js';
import { esc, fmtDay, fmtTime, ICONS, sheet, toast } from './ui.js';
import { autoLoad, listEnd, keepPrepend } from './auto-load.js';
import { barChart, runs } from '/company-demo/vendor/ds/chart.js';
import { accountButton, wireAccount } from './account-panel.js';
import { openAppDrawer } from './system-header.js';
import { arrive, followBottom } from './motion.js';
import { stableHTML } from './stable-html.js';
const CONV_KEY = 'kos.working-jane.conversation';
const ABOUT = /^\[About your background job[^\]]*\]\s*/;
const memory = { entries: [], more: false, open: new Set(), text: '', about: null };
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const cap = (s) => String(s).replace(/^\p{Ll}/u, (c) => c.toUpperCase());
const conversation = () => { try {
    return localStorage.getItem(CONV_KEY);
}
catch {
    return null;
} };
const remember = (id) => { try {
    localStorage.setItem(CONV_KEY, id);
}
catch { } };
const HOLD = [[/Jane used|PC in use|Jane busy/, "Paused while you're here"], [/ZZZ dailies/, 'Paused while the ZZZ dailies run'],
    [/NIKKE/, 'Paused while NIKKE runs'], [/game running/, 'Paused for your game'], [/fullscreen/, 'Paused while a full-screen app runs'],
    [/driver timeout/, 'Paused after a graphics driver hiccup'], [/company switched off/, 'Off while the company is switched off'],
    [/config/, 'Off in her settings'], [/budget used/, 'Resting until noon'], [/waiting for a batch/, 'Waiting to start a batch']];
export function nowLine(bg) {
    if (!bg)
        return 'Jane is not running';
    if (bg.line)
        return bg.line;
    const head = bg.running ? `Working on ${bg.running}` : bg.hold ? (HOLD.find(([re]) => re.test(bg.hold))?.[1] || 'Paused for now') : 'Nothing to do right now';
    return [head, bg.doneToday ? `${bg.doneToday} done today` : '', bg.waiting ? `${bg.waiting} to do` : ''].filter(Boolean).join(' · ');
}
export function barLine(bg) {
    return nowLine(bg).split(/:|;| · /)[0].trim();
}
const short = (v) => {
    if (v == null)
        return '';
    try {
        const o = typeof v === 'string' ? JSON.parse(v) : v;
        if (o && typeof o === 'object' && !Array.isArray(o)) {
            if (typeof o.summary === 'string')
                return o.summary;
            return Object.entries(o).slice(0, 4).map(([k, x]) => `${k}: ${Array.isArray(x) ? `${x.length} items` : typeof x === 'object' ? '…' : String(x).split(/[\\/]/).pop()}`).join(' · ');
        }
    }
    catch { }
    return String(v);
};
const errorText = (e) => String([...(e.steps || [])].reverse().find(s => s.step === 'error')?.why || e.why || '');
export function trail(e) {
    const steps = [], trace = [];
    const add = (text, detail = '', thought = '', full = false) => { steps.push(text); trace.push({ text, detail: full ? detail : clip(detail, 320), thought }); };
    for (const s of e.steps || []) {
        if (s.step === 'found')
            add('Found the job', short(s.input));
        else if (s.step === 'asked')
            add('Asked her model', `${s.user || ''}${s.images?.length ? ` (+ ${s.images.length} ${s.images.length === 1 ? 'picture' : 'pictures'})` : ''}`);
        else if (s.step === 'answer')
            add('Her answer', short(s.text), typeof s.thinking === 'string' ? s.thinking : '');
        else if (s.step === 'check')
            add(s.ok ? 'Checked the answer: it holds up' : 'Checked the answer: it failed', s.why || '');
        else if (s.step === 'delivered')
            add(s.where ? 'Delivered it' : 'Kept it back', s.where || s.why || '');
        else if (s.step === 'error')
            add('Error details', s.why || errorText(e), '', true);
        else
            add(`${s.step[0].toUpperCase()}${s.step.slice(1)}`, s.why || s.where || '');
    }
    if (e.outcome === 'error' && errorText(e) && !(e.steps || []).some(s => s.step === 'error'))
        add('Error details', errorText(e), '', true);
    return { id: `wj${e.n}`, steps, trace, seconds: Math.round(e.seconds || 0), error: e.outcome !== 'done' };
}
const OUTCOME = { done: ['Done', 'ok'], wrong: ['Kept back', ''], paused: ['Paused', ''], error: ['Error', 'bad'] };
export function jobFailure(e) {
    const why = errorText(e).replace(/^(?:RuntimeError|Error):\s*/, '').split(/\r?\n/)
        .filter(line => !/^\s*(?:\(node:\d+\)\s*(?:\[[^\]]+\]\s*)?\w*Warning:|\(Use [`'"]?node --trace-(?:warnings|deprecation)\b)/.test(line)).join('\n');
    if (/^Release screen check:\s*Use work,/m.test(why))
        return 'This screen check used an outdated command.';
    if (/private brain suspended/.test(why))
        return 'Jane stopped because a game started or her private model was off.';
    if (/JSONDecodeError:\s*Unterminated/.test(why))
        return 'Her answer came back cut off.';
    if (/JSONDecodeError/.test(why))
        return 'Her answer came back unreadable.';
    if (/\bENOENT\b|FileNotFoundError/.test(why))
        return 'Jane couldn’t find a file this job needs.';
    if (/\bEACCES\b|\bEPERM\b|PermissionError/.test(why))
        return 'Jane didn’t have permission to finish this job.';
    if (/TimeoutError|\btimed? out\b|\btimeout\b/i.test(why))
        return 'This job took too long and stopped.';
    if (/\bECONN(?:REFUSED|RESET)\b|fetch failed|connection refused|urlopen error/i.test(why))
        return 'Jane couldn’t reach a service this job needs.';
    return 'Jane couldn’t finish this job.';
}
export function failureLine(e, { tries = 1, latest = false } = {}) {
    return `${jobFailure(e).replace(/\.$/, '')}${tries > 1 ? ` (${tries} tries)` : ''}${latest && e.job === 'error' ? '; rerun it to try again' : ''}.`;
}
export const keptBackLine = (latest = false) => `Her answer didn’t hold up, so she kept it back${latest ? '; rerun it to try again' : ''}.`;
export function foldRetries(items) {
    const out = [];
    for (const it of items) {
        const prev = out.at(-1), e = it.job;
        if (e?.outcome === 'error' && prev?.job?.outcome === 'error' && prev.job.id && prev.job.id === e.id && jobFailure(prev.job) === jobFailure(e))
            out[out.length - 1] = { ...it, tries: (prev.tries || 1) + 1 };
        else
            out.push(it);
    }
    return out;
}
const BURST_MS = 5 * 60000;
const doneJob = (it) => it?.job?.outcome === 'done';
export function foldBursts(items) {
    const out = [];
    for (const it of items) {
        const prev = out.at(-1), last = prev?.burst?.at(-1) || prev;
        if (doneJob(it) && doneJob(last) && last.job.kind === it.job.kind && it.at - last.at <= BURST_MS && new Date(it.at).toDateString() === new Date(last.at).toDateString())
            out[out.length - 1] = { at: it.at, burst: [...(prev.burst || [prev]), it] };
        else
            out.push(it);
    }
    return out;
}
export function burstLabel(jobs, kinds) {
    if (jobs.every((e) => e.kind === 'shipped')) {
        const n = jobs.reduce((s, e) => s + (Number(String(e.title).match(/\b(\d+) new changes?\b/)?.[1]) || 1), 0);
        return `Explained ${n} ${n === 1 ? 'change' : 'changes'}`;
    }
    return `${kinds?.[jobs[0].kind]?.title || jobs[0].kind}: ${jobs.length} done`;
}
function burstHtml(b, kinds, latest) {
    const jobs = b.burst.map((it) => it.job), key = `fold${jobs[0].n}`, open = memory.open.has(key);
    return `<article class="wj-job wj-fold${open ? ' open' : ''}" data-key="${key}">
    <button class="wj-fold-row" type="button" data-fold="${key}" aria-expanded="${open}" aria-controls="${key}"><span class="wj-fold-label">${esc(burstLabel(jobs, kinds))}</span><time>${esc(fmtTime(jobs.at(-1).at))}</time><span class="k-work-chev" aria-hidden="true"></span></button>
    <div class="wj-fold-body" id="${key}"${open ? '' : ' hidden'}>${b.burst.map((it) => jobHtml(it.job, kinds, latest.get(it.job.id) === it.job.n, it.tries)).join('')}</div></article>`;
}
const keptNothing = (e) => /\(no note\)$/.test(e.where || '');
const plain = (w) => String(w || '').replace(/ \(no note\)$/, '').replace(/\b1 shot\(s\)/, '1 shot').replace(/shot\(s\)/, 'shots');
export function whereHtml(w) {
    const text = plain(w), tickets = [...new Set(text.match(/\b\d{4}-\d{2}-\d{2}-[a-z0-9-]+\b/g) || [])];
    const link = (id, label) => `<a href="/apps/company/work/${id}" data-link>${label}</a>`;
    if (/^Release screen check (passed|failed)\b/i.test(text)) {
        const failed = /^Release screen check failed\b/i.test(text);
        return [failed ? 'A released screen needs repair' : 'Released screens checked', ...tickets.map((id, i) => link(id, tickets.length === 1 ? 'Open repair ticket' : `Repair ticket ${i + 1}`))].join(' · ');
    }
    return esc(text).replace(/\b(\d{4}-\d{2}-\d{2}-[a-z0-9-]+)\b/g, (_, id) => link(id, 'Open ticket'))
        .replace(/^Library$/, '<a href="/library" data-link>Library</a>');
}
const ACTIONS = { queued: [['front', 'Do next'], ['discard', 'Discard']], done: [['rerun', 'Rerun'], ['discard', 'Discard']],
    wrong: [['rerun', 'Rerun']], error: [['rerun', 'Rerun']], discarded: [['rerun', 'Rerun']] };
const DID = { front: 'She does it next', rerun: 'She runs it again next', discard: 'Discarded' };
function jobHtml(e, kinds, latest, tries = 1) {
    const [word, tone] = OUTCOME[e.outcome] || [e.outcome, ''];
    const usd = e.outcome === 'done' && e.usd >= 0.01 ? ` · <span>$${e.usd.toFixed(2)} of paid work</span>` : '';
    const acts = latest && e.id ? (ACTIONS[e.job] || []).filter(([a]) => a !== 'discard' || e.job === 'queued' || !keptNothing(e)).map(([a, l]) => `<button class="k-btn ghost sm" type="button" data-job-act="${a}" data-job-id="${esc(e.id)}">${l}</button>`).join('') : '';
    return `<article class="wj-job" data-job="${e.n}" data-key="job${e.n}">
    <div class="wj-job-top"><span class="ca-tag">${esc(kinds?.[e.kind]?.title || e.kind)}</span><span class="k-pill sm ${tone}">${esc(word)}</span><time>${esc(fmtTime(e.at))}</time></div>
    <p class="wj-job-title">${esc(e.title)}</p>
    ${e.outcome === 'error' ? `<p class="wj-job-where">${esc(failureLine(e, { tries, latest }))}</p>` : e.outcome === 'wrong' ? `<p class="wj-job-where">${esc(keptBackLine(latest))}</p>` : e.where || e.why ? `<p class="wj-job-where">${whereHtml(cap(e.where || e.why))}${usd}</p>` : ''}
    <div class="wj-job-foot">${workHtml(trail(e), memory.open.has(`wj${e.n}`))}</div>
    <div class="wj-job-acts"><button class="k-btn ghost sm wj-ask" type="button" data-ask-about="${e.n}">Ask about this</button>${acts}</div></article>`;
}
const turnHtml = (t) => `${t.text ? `<div class="k-bubble-row me"><div class="k-bubble me">${esc(t.text.replace(ABOUT, ''))}</div></div>` : ''}
  ${t.reply ? `<div class="ca-them">${chatMarkdown(t.reply, `working-jane:${t.id}`)}<div class="k-bubble-meta">Jane · ${esc(fmtTime(t.at))}</div></div>` : ''}`;
export function mountWorkingJane(el, { phone, back = '/apps/company/people' } = {}) {
    el.innerHTML = `${phone ? '' : '<div class="ca-split">'}<section class="ca-chat ca-composer-glass wj${phone ? ' ph' : ''}">
    <header class="ca-head ph-thread-top">${phone ? `<a class="k-icon-btn ca-back" href="${back}" data-link aria-label="Back to Chats">${ICONS.back}</a>` : ''}
      <span class="ca-who wj-who"><span class="k-orb" style="--size:36px" data-state="idle" data-wj-orb><i></i></span><span class="ca-who-text k-bartitle"><b>Working Jane</b><span class="k-bartitle-sub" data-wj-line>Reading her work…</span></span></span>
      <button class="k-btn ghost" type="button" data-wj-kinds>Her jobs</button>
      <a class="k-btn ghost" href="/jane" data-link>Personal chat</a>
      ${phone ? `<span class="k-cluster"><button class="k-icon-btn" type="button" data-apps aria-label="Open app drawer" aria-haspopup="dialog" aria-expanded="false">${ICONS.apps}</button>${accountButton()}</span>` : ''}</header>
    <div class="ca-log" data-log><div class="ca-skel"><span class="k-skeleton w60"></span><span class="k-skeleton"></span><span class="k-skeleton w40"></span></div></div>
    <button class="k-icon-btn k-chat-jump" type="button" data-bottom aria-label="Scroll to bottom" hidden>${ICONS.chevronDown}</button>
    <footer class="ca-foot"><p class="wj-about" data-about hidden></p><form class="k-composer k-chatbox" data-form>
      <textarea rows="1" data-say placeholder="Ask Jane about her work…" aria-label="Message"></textarea>
      <div class="k-chatbox-bar"><span class="k-spacer"></span><button class="k-icon-btn primary" type="submit" data-send aria-label="Send" disabled>${ICONS.send}</button></div></form>
      <p class="k-faint wj-note" data-wj-state></p></footer></section>${phone ? '' : '</div>'}`;
    const $ = (s) => el.querySelector(s);
    const log = $('[data-log]'), ta = $('[data-say]'), send = $('[data-send]'), about = $('[data-about]');
    const chat = $('.ca-chat'), foot = $('.ca-foot');
    $('[data-apps]')?.addEventListener('click', (e) => openAppDrawer(e.currentTarget));
    const stopAccount = phone ? wireAccount($('.ca-head')) : null;
    const ro = new ResizeObserver(() => chat.style.setProperty('--ca-foot', `${foot.offsetHeight}px`));
    ro.observe(foot);
    let gone = false, bg = null, turns = [], sig = '', drawn = false, waitingFor = null;
    const draftKey = 'company:JANE';
    const draft = chatDraft(draftKey);
    memory.text = draft.text;
    memory.about = draft.about || null;
    let restore = chatView(draftKey);
    const jobsLimit = Math.max(30, restore?.count || 30);
    ta.value = memory.text;
    send.disabled = !ta.value.trim();
    const follow = log.kFollow = followBottom(log, { pinned: restore?.pinned ?? true });
    const bottom = chatBottom(log, $('[data-bottom]'), follow);
    const draw = () => {
        const items = foldBursts(foldRetries([...memory.entries.map((e) => ({ at: Date.parse(e.at), job: e })), ...turns.map((t) => ({ at: Date.parse(t.at), turn: t }))].sort((a, b) => a.at - b.at)));
        const next = JSON.stringify([items, bg?.running, bg?.waiting, bg?.hold, waitingFor, memory.more]);
        const latest = new Map(memory.entries.map((e) => [e.id, e.n]));
        $('[data-wj-line]').textContent = barLine(bg);
        $('[data-wj-state]').textContent = nowLine(bg);
        $('[data-wj-orb]').dataset.state = bg?.running ? 'thinking' : 'idle';
        if (next === sig)
            return;
        sig = next;
        let day = '', out = memory.more ? listEnd('data-earlier', 'Earlier jobs') : '';
        for (const it of items) {
            const d = new Date(it.at).toDateString();
            if (d !== day) {
                day = d;
                out += `<div class="k-day">${esc(fmtDay(new Date(it.at).toISOString()))}</div>`;
            }
            out += it.burst ? burstHtml(it, bg?.kinds, latest) : it.job ? jobHtml(it.job, bg?.kinds, latest.get(it.job.id) === it.job.n, it.tries) : `<div data-key="turn:${esc(it.turn.id)}">${turnHtml(it.turn)}</div>`;
        }
        if (!items.length)
            out = '<p class="ca-empty k-muted">No jobs yet. She starts once you’ve been away for 10 minutes, with no game running.</p>';
        if (waitingFor)
            out += '<div class="k-agent"><span class="k-orb" data-state="thinking"><i></i></span><span class="k-agent-label k-shimmer dotted">Jane is answering</span></div>';
        else if (bg?.running)
            out += `<div class="k-agent"><span class="k-orb" data-state="thinking"><i></i></span><span class="k-agent-label k-shimmer dotted">${esc(bg.running)}</span></div>`;
        const anchor = drawn && !follow.pinned ? captureChatView(log, false) : null;
        if (!drawn)
            log.replaceChildren();
        const fresh = stableHTML(log, out);
        if (restore) {
            restoreChatView(log, restore);
            restore = null;
        }
        else if (follow.pinned)
            follow.stick(drawn);
        else
            restoreChatView(log, anchor);
        if (drawn)
            arrive(fresh);
        drawn = true;
        bottom.paint();
    };
    const loadTurns = async () => {
        const id = conversation();
        if (!id)
            return;
        try {
            const r = await api('GET', `/api/jane/conversations/${id}`);
            turns = r.turns || [];
            if (waitingFor && turns.some((t) => t.id === waitingFor && t.reply))
                waitingFor = null;
        }
        catch { }
    };
    const load = async () => {
        try {
            const [mind, page] = await Promise.all([api('GET', '/api/jane/mind'), api('GET', `/api/jane/background?limit=${jobsLimit}`)]);
            if (gone)
                return;
            bg = mind.background || null;
            const known = new Set(memory.entries.map((e) => e.n));
            memory.entries = [...memory.entries.filter((e) => !page.entries.some((p) => p.n === e.n)), ...page.entries].sort((a, b) => a.n - b.n);
            if (!known.size)
                memory.more = !!page.more;
            await loadTurns();
            if (!gone)
                draw();
        }
        catch (err) {
            if (!gone && !memory.entries.length)
                log._viewHTML = null, log.innerHTML = `<p class="k-notice bad" role="alert"><span>Jane isn’t answering right now. ${esc(err.message)}</span></p>`;
        }
    };
    const setAbout = (e) => {
        memory.about = e;
        saveChatDraft(draftKey, ta.value, [], { about: e });
        about.hidden = !e;
        about.innerHTML = e ? `About: <b>${esc(e.title)}</b> <button class="k-icon-btn" type="button" data-about-clear aria-label="Ask without this job">✕</button>` : '';
    };
    setAbout(memory.about);
    const context = (e) => {
        const t = trail(e);
        return `[About your background job "${e.title}" (${bg?.kinds?.[e.kind]?.title || e.kind}, ${e.outcome}${e.where ? `, went to ${e.where}` : ''}). Its trail: ${t.trace.map((s) => `${s.text}${s.detail ? `: ${s.detail}` : ''}`).join(' | ')}]\n\n`;
    };
    el.addEventListener('click', async (ev) => {
        const toggle = ev.target.closest('[data-steps]');
        if (toggle) {
            const work = toggle.closest('.k-work'), open = !work.classList.contains('open');
            work.classList.toggle('open', open);
            toggle.setAttribute('aria-expanded', String(open));
            work.querySelector('.k-work-body')?.toggleAttribute('inert', !open);
            if (open)
                memory.open.add(toggle.dataset.steps);
            else
                memory.open.delete(toggle.dataset.steps);
            return;
        }
        const fold = ev.target.closest('[data-fold]');
        if (fold) {
            const key = fold.dataset.fold, open = !memory.open.has(key);
            if (open)
                memory.open.add(key);
            else
                memory.open.delete(key);
            fold.setAttribute('aria-expanded', String(open));
            fold.closest('.wj-fold').classList.toggle('open', open);
            fold.nextElementSibling.hidden = !open;
            return;
        }
        const askAbout = ev.target.closest('[data-ask-about]');
        if (askAbout) {
            setAbout(memory.entries.find((e) => String(e.n) === askAbout.dataset.askAbout));
            ta.focus();
            return;
        }
        if (ev.target.closest('[data-about-clear]')) {
            setAbout(null);
            return;
        }
        const act = ev.target.closest('[data-job-act]');
        if (act) {
            act.disabled = true;
            try {
                const r = await api('POST', '/api/jane/background/job', { id: act.dataset.jobId, action: act.dataset.jobAct });
                toast(r.tookBack ? `${DID[act.dataset.jobAct]}: ${r.tookBack}` : DID[act.dataset.jobAct]);
                await load();
            }
            catch (err) {
                toast(err.message, { tone: 'bad' });
                act.disabled = false;
            }
            return;
        }
        if (ev.target.closest('[data-wj-kinds]'))
            kindsSheet(bg, load);
    });
    const grow = () => {
        ta.style.height = 'auto';
        ta.style.height = `${Math.min(ta.scrollHeight, 160)}px`;
        memory.text = ta.value;
        saveChatDraft(draftKey, ta.value, [], { about: memory.about });
        send.disabled = ta.readOnly || !ta.value.trim();
    };
    ta.addEventListener('input', grow);
    const stopDraft = onChatDrafts((key, remote) => {
        if (!remote || key !== draftKey || ta.readOnly)
            return;
        const draft = chatDraft(key);
        memory.text = draft.text;
        memory.about = draft.about || null;
        ta.value = memory.text;
        setAbout(memory.about);
        grow();
    });
    grow();
    const stopRecall = promptRecall(ta, () => turns.filter(t => t.text).map(t => t.text.replace(ABOUT, '')));
    const stopView = trackChatView(draftKey, log, follow, () => ({ count: memory.entries.length }));
    $('[data-form]').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const text = ta.value;
        if (!text.trim() || waitingFor || ta.readOnly)
            return;
        send.disabled = true;
        ta.readOnly = true;
        try {
            const r = await api('POST', '/api/jane/ask', { text: `${memory.about ? context(memory.about) : ''}${text}`, conversation: conversation() });
            if (r.conversation)
                remember(r.conversation);
            waitingFor = r.turn || 'pending';
            turns = [...turns, { id: r.turn, at: new Date().toISOString(), text }];
            ta.value = memory.text = '';
            setAbout(null);
            draw();
            follow.toBottom();
        }
        catch (err) {
            toast(err.message, { tone: 'bad' });
        }
        finally {
            ta.readOnly = false;
            if (!gone)
                grow();
        }
    });
    const stopEarlier = autoLoad(log, '[data-earlier]', async () => {
        const page = await api('GET', `/api/jane/background?limit=30&before=${memory.entries[0]?.n ?? ''}`);
        if (gone)
            return;
        const known = new Set(memory.entries.map(e => e.n));
        memory.entries = [...page.entries.filter(e => !known.has(e.n)), ...memory.entries].sort((a, b) => a.n - b.n);
        memory.more = !!page.more;
        follow.pinned = false;
        keepPrepend(log, draw);
    });
    load();
    const timer = liveRefresh(paths => {
        if (document.hidden)
            return;
        return waitingFor && paths?.every(path => path.split('?')[0] === `/api/jane/conversations/${conversation()}`) ? loadTurns().then(() => !gone && draw()) : load();
    }, path => ['/api/jane/mind', '/api/jane/background', `/api/jane/conversations/${conversation()}`].includes(path.split('?')[0]), { paths: true });
    return () => { stopDraft(); stopView(); stopRecall(); bottom.off(); follow.off(); gone = true; stopAccount?.(); stopEarlier(); timer?.(); ro.disconnect(); };
}
const APP = { ZenlessZoneZero: 'ZZZ', dwm: 'Windows', System: 'Windows', chrome: 'Chrome', msedge: 'Edge', firefox: 'Firefox',
    MuMuVMMHeadless: 'MuMu', MuMuNxDevice: 'MuMu', MuMuPlayer: 'MuMu', nikke: 'NIKKE', Cyberpunk2077: 'Cyberpunk',
    'Marvel-Win64-Shipping': 'Marvel Rivals', 'FortniteClient-Win64-Shipping': 'Fortnite', SignalRgb: 'SignalRGB' };
const pctText = (n) => `${n >= 10 || n === 0 ? Math.round(n) : n.toFixed(1)}%`;
const secs = (s) => (s < 90 ? `${Math.round(s)}s` : `${Math.round(s / 60)} min`);
export function gpuHtml(d) {
    const bars = d?.bars || [];
    if (!bars.some((b) => b.gpu != null))
        return '<p class="k-muted">No GPU readings from the last 24 hours yet.</p>';
    const when = (iso) => `${new Date(iso).toLocaleDateString('en-US', { weekday: 'short' })} ${fmtTime(iso)}`;
    const chart = barChart({
        label: 'GPU use over the last 24 hours, Jane and everything else', height: 132, axis: (n) => `${Math.round(n)}%`,
        spans: bars.flatMap((b, i) => (b.jobs.length ? [i] : [])),
        bars: bars.map((b) => {
            const others = [...new Set(b.apps.map((a) => APP[a] || a))].join(', ');
            const jobs = b.jobs.slice(0, 2).map((j) => ({ label: clip(j.title, 26), value: secs(j.seconds), tone: 'jane' }));
            if (b.jobs.length > 2)
                jobs.push({ label: `${b.jobs.length - 2} more ${b.jobs.length === 3 ? 'job' : 'jobs'}`, value: '' });
            if (b.gpu == null)
                return { label: when(b.at), value: 'No reading', y: 0, gap: true, rows: jobs };
            const split = b.jane != null;
            return { label: when(b.at), value: `GPU ${pctText(b.gpu)} · peak ${pctText(b.peak)}`,
                parts: split ? [{ y: b.jane, tone: 'jane' }, { y: b.other, tone: 'other' }] : [{ y: b.gpu, tone: 'other' }],
                rows: [...(split ? [{ label: 'Jane', value: pctText(b.jane), tone: 'jane' }, { label: clip(others ? `You · ${others}` : 'Everything else', 26), value: pctText(b.other), tone: 'other' }]
                        : [{ label: 'Her share not recorded yet', value: '' }]), ...jobs] };
        }),
    });
    const t = d.totals || {};
    const since = t.splitFrom && t.splitFrom !== bars[0].at ? `Since ${fmtTime(t.splitFrom)}, her` : 'Her';
    const share = t.jane != null ? ` ${since} share of the GPU averaged ${pctText(t.jane)}; everything else ${pctText(t.other)}.` : '';
    const gaps = runs(bars.flatMap((b, i) => (b.gpu == null ? [i] : [])));
    const [ga, gz] = gaps.sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]))[0] || [];
    const end = (i) => (bars[i + 1] ? bars[i + 1].at : null);
    const gap = ga != null && gz - ga + 1 >= 4 ? ` No readings from ${fmtTime(bars[ga].at)} to ${end(gz) ? fmtTime(end(gz)) : 'now'}.` : '';
    return `<p class="k-muted">In the last 24 hours she ran ${t.jobs || 'no'} ${t.jobs === 1 ? 'job' : 'jobs'}${t.jobs ? `, about ${secs(t.jobSeconds)} of work` : ''}.${share}${gap}</p>
    <div class="wj-gpu-legend"><span class="jane">Jane</span><span class="other">Everything else</span>${t.jobs ? '<span class="job">She was working</span>' : ''}${gaps.length ? '<span class="gap">No reading</span>' : ''}</div>${chart}
    <p class="k-faint">Each bar is 15 minutes: the average, with the peak in the details. Hover or tap a bar.</p>`;
}
const offText = (off) => off.replace(/^turned itself off [\d:T.-]+: /, 'Turned itself off: ').replace(/^turned off by Kaush .*/, 'Turned off by you');
function kindsSheet(bg, reload) {
    const kinds = Object.entries(bg?.kinds || {});
    const row = ([name, k]) => {
        const n = k.right + k.wrong, pct = n ? Math.round((k.right / n) * 100) : 0;
        return `<li class="k-row wrap"><div class="k-row-main"><div class="k-row-title" id="wj-kind-${esc(name)}">${esc(k.title)}</div>
      <div class="k-row-sub">${n ? `${k.right} right, ${k.wrong} failed their check` : 'Nothing done yet'}${k.off ? ` · ${esc(offText(k.off))}` : ''}</div>
      ${n ? `<div class="k-bar ${k.off ? '' : pct >= 90 ? 'done' : ''}" role="img" aria-label="${pct}% right"><i style="width:${pct}%"></i></div>` : ''}</div>
      <span class="k-switch"><input type="checkbox" role="switch" data-kind="${esc(name)}" ${k.off ? '' : 'checked'} aria-labelledby="wj-kind-${esc(name)}"><i aria-hidden="true"></i></span></li>`;
    };
    const s = sheet('Her jobs', `<section class="wj-gpu" data-wj-gpu><h3>Last 24 hours on your GPU</h3><div class="ca-skel"><span class="k-skeleton w60"></span><span class="k-skeleton"></span></div></section>
    <h3>Each kind of job</h3><p class="k-muted">What each kind of job has done, and whether it holds up. A kind turns itself off when too many of its answers fail their check; switch it back on to give it a fresh start. So far she has done $${(bg?.usd ?? 0).toFixed(2)} of work you'd otherwise pay for.</p><ul class="k-list">${kinds.map(row).join('')}</ul>`);
    const gpu = s.body.querySelector('[data-wj-gpu]');
    api('GET', '/api/jane/gpu-day').then((d) => { gpu.lastElementChild.outerHTML = `<div>${gpuHtml(d)}</div>`; })
        .catch((err) => { gpu.lastElementChild.outerHTML = `<p class="k-muted" role="alert">GPU readings unavailable: ${esc(err.message)}</p>`; });
    s.body.addEventListener('change', async (ev) => {
        const box = ev.target.closest('[data-kind]');
        if (!box)
            return;
        box.disabled = true;
        try {
            const k = await api('POST', '/api/jane/background/kind', { kind: box.dataset.kind, on: box.checked });
            box.checked = !k.off;
            toast(`${k.title}: ${k.off ? 'off' : 'on'}`);
            reload?.();
        }
        catch (err) {
            box.checked = !box.checked;
            toast(err.message, { tone: 'bad' });
        }
        box.disabled = false;
    });
}
