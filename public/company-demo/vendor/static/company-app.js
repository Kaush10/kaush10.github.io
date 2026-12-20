import { mountList, listState, asideNow, deskOf, isPhone, css, lastChat, keepChat, wireLive, workHoldOf, needOf, PIN, releaseWord, mountWorkingJane } from './company-list.js';
import { mountDesktop as mountDesktopFrame, keepLogEnd } from './company-desktop.js';
export { chatRowHtml, deskOf } from './company-list.js';
import { forYouKeyHtml, forYouPanelHtml } from './company-for-you.js';
import { linkHref } from './internal-links.js';
import { liveRefresh } from './live.js';
import { api, rewatch, companyTap, onCompanyTaps, companyTaps, companyAsks, onCompanyAsks, refusedSay } from './api.js';
import { edgeFade } from './edge-fade.js';
import { deskName } from './desk.js';
import { live } from './live.js';
import { chatMessageId } from './chat-message-id.js';
import { workedClock } from './work-summary.js';
import { chatKeep, chatSaid, chatNeedsRefresh, chatPersonKey, chatWithPerson, chatReplyStatus, chatReplyDue } from './company-chat-live.js';
import { savedRead } from './read-cache.js';
import { PROMISES } from './act-state.js';
import { md, chatMarkdown } from './md.js';
import { htmlArtifactHtml, mountHtmlArtifacts } from './html-artifact.js';
import { textPreview } from './text-preview.js';
const NEXT_LINE = /^[ \t]*NEXT: (?:continue|done|blocked\b[^\n]*)[ \t]*$/gim;
const NEXT_TAIL = /\s*\bNEXT: (?:continue|done|blocked\b[^\n]*)\s*$/i;
export const withoutNext = (text) => String(text || '').replace(NEXT_LINE, '').replace(NEXT_TAIL, '').trimEnd();
import { chatDraft, saveChatDraft, keepDraftUntilSent, onChatDrafts, chatView, captureChatView, restoreChatView, trackChatView, promptRecall } from './chat-memory.js';
import { brainChip, brainShort } from './company.js';
import { $, avatar, confirmSheet, copyText, esc, fmtDay, fmtTime, ICONS, isOpenAI, providerMark, startWorkedClocks, toast, workedTag } from './ui.js';
import { focusLineHtml, nowCardHtml, personFocus, personState, stateLineHtml } from './company-board.js';
import { onScheduler, schedulerState } from './scheduler-live.js';
import { dropEchoes, turnHtml } from './company-turns.js';
import { chatOrder, createOutbox, held as heldBack, onItsWay, serverQueue, sendState } from './chat-outbox.js';
import { matches } from './shortcuts.js';
import { changedFilesHtml, fillChangedFiles } from './company-files.js';
import { cardMoment, subagentChatHtml, subagentsHtml, subagentFinishedHtml, subagentChipHtml } from './company-subagents.js';
import { mountQuestionDock, mountQuestions } from './company-questions.js';
import { askHtml, endTag, finishedAnchors, finishedHtml, finishedStackHtml, turnEndHtml, withoutAsk, refreshTurnEnds, liveAskFor, currentAsk, waitWords } from './company-turn-end.js';
import { openAskJane } from './ask-jane.js';
import { actionsHtml, compactionHtml } from './company-actions.js';
import { mountQueue, pcSlotHtml } from './company-queue.js';
import { mountTaskPlan } from './company-plan.js';
import { keyboardFit, keyboardTest, setKeyboardTest } from './phone/chatfit.js';
import { steadyWatch } from './chat-steady-watch.js';
import { chatFlight } from './chat-flight.js';
import { chatMore, moreHtml } from './chat-more.js';
import { chatEject, chatHold, chatMoment, chatOpen, chatPush, chatRide, foldRow } from './chat-motion.js';
import { turnStart } from './chat-window.js';
import { clientAct } from './client-act.js';
import { openSheet } from './phone/sheet.js';
import { pickMenu } from './pick-menu.js';
import { navigate, goBack, onRoute, lazyRoute } from './router.js';
import { companyFoot, companyNav, companySection, companyTitle, listView, setListView, showsSwitch, workLight } from './company-navigation.js';
import { prepareCompanyStyles, withinPhoneCompany } from './company-frame.js';
export { prepareCompanyStyles } from './company-frame.js';
import { mountEmployeeModel } from './employee-model.js';
import { stageCompanyFiles, wireEmployeeDrops } from './company-attachments.js';
import { uploadCompanyFile } from './company-video.js';
import { openAppDrawer } from './system-header.js';
import { accountButton, wireAccount } from './account-panel.js';
import { schedulesHtml } from './company-schedules.js';
import { keepPrepend } from './auto-load.js';
import { afterPaint, appear, captureList, enterPane, fadeGone, fadeIn, flowList, fold, followBottom, glideTo, leave, reducedMotion, settleWidth, slideSize, time } from './motion.js';
import { htmlFragment, stableHTML } from './stable-html.js';
import { createChatRender, chatTurnIndex, visibleChatRows } from './chat-render.js';
import { BASE, first, personHref, cache, loadPeople, onPeople, markRead, markProposalViewed, acceptChatProposals } from './session-activity.js';
import { inboxItem } from './inbox-prefetch.js';
import { proposalPillHtml } from './company-proposal.js';
import { indexEntries, indexHtml } from './company-chat-index.js';
import { chipify, readerHtml } from './company-chips.js';
export { BASE, loadPeople } from './session-activity.js';
const chatSeen = new Map();
const chatReadAt = new Map();
const profileSeen = new Map();
const askLive = new Map(), askUi = new Map();
const askWaiting = key => key ? companyAsks.rows().find(row => row.effect.key === key) : null;
function askView(key) {
    const row = askWaiting(key), ui = askUi.get(key) || {};
    if (!row)
        return ui;
    return { ...ui, sending: true, text: row.effect.text || ui.text, error: Date.now() - row.at > 2000 ? 'Waiting for your PC. Your answer is kept on this device.' : '' };
}
const proposalPending = new Set();
const turnLive = new Map();
const conversations = new Map();
onChatDrafts((key, remote) => {
    if (!remote || !key.startsWith('company:'))
        return;
    const saved = conversations.get(key.slice(8));
    if (!saved || saved.saving || saved.queueEdit)
        return;
    const draft = chatDraft(key), pending = saved.staged?.filter(file => file.busy || file.error) || [];
    saved.text = draft.text;
    saved.queueEdit = draft.queueEdit;
    saved.staged.splice(0, saved.staged.length, ...draft.staged, ...pending);
});
function conversation(id) {
    if (!conversations.has(id)) {
        const view = chatView(`company:${id}`);
        conversations.set(id, { ...chatDraft(`company:${id}`), pinned: view?.pinned ?? true, scroll: null,
            limit: view?.limit, all: false, saving: false, selection: null });
    }
    return conversations.get(id);
}
export function attachToPerson(id, files) {
    const state = conversation(id);
    return stageCompanyFiles({ id, state, files, read: toBase64, preview: file => URL.createObjectURL(file), notify: toast,
        upload: (to, body) => body.previewFor ? api('POST', `/api/company/files/${to}/${encodeURIComponent(body.previewFor)}/preview`, { frames: body.frames, duration: body.duration }) : api('POST', `/api/company/people/${to}/attach`, body),
        uploadRaw: uploadCompanyFile,
        changed: () => {
            saveChatDraft(`company:${id}`, state.queueEdit?.draft.text ?? state.text, state.queueEdit?.draft.staged ?? state.staged, state.queueEdit ? { queueEdit: state.queueEdit } : {});
            state.changed?.();
        } });
}
const CHAT_SKEL = '<div class="ca-skel-chat" role="status" aria-label="Opening the chat" data-loading><div class="ca-skel-bands" aria-hidden="true"><i></i><i></i><i></i></div></div>';
const openingHtml = (p) => {
    const said = p?.last?.text && !p.last.mail ? (p.last.mine ? `<div class="k-bubble-row me"><div class="k-bubble me">${esc(p.last.text)}</div></div>` : `<div class="ca-them"><p>${esc(p.last.text)}</p></div>`) : '';
    if (!said && !p?.working)
        return p ? `<div class="ca-skel-chat hello" role="status" aria-label="Opening the chat" data-loading><span class="ca-skel-face" aria-hidden="true">${avatar(p)}</span><b>${esc(p.name)}</b><small>Opening your chat</small></div>` : CHAT_SKEL;
    return `<div class="ca-skel-chat" role="status" aria-label="Opening the chat" data-loading><div class="ca-skel-bands" aria-hidden="true"><i></i><i></i><i></i></div>${said}${p.working ? '<div class="k-turn-live"><span class="k-agent-now"><span class="k-orb xs" data-state="thinking" aria-hidden="true"><i></i></span><span class="k-agent-label k-shimmer">Working</span></span></div>' : ''}</div>`;
};
export const newTicket = (opts = {}) => import('./work-new.js').then(m => m.openNewTicket(opts));
function desktopSheet(title, html, { onClose } = {}) {
    const dlg = document.createElement('dialog');
    dlg.className = 'ca-dialog';
    dlg.innerHTML = `<header><h2>${esc(title)}</h2><button class="k-icon-btn" type="button" data-close aria-label="Close">${ICONS.close}</button></header><div class="ca-dialog-body">${html}</div>`;
    document.body.append(dlg);
    const close = () => {
        if (dlg.hasAttribute('inert'))
            return;
        onClose?.();
        const cs = getComputedStyle(dlg);
        if (!reducedMotion())
            dlg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: time(cs.getPropertyValue('--k-dur-out'), 160), easing: cs.getPropertyValue('--k-ease-in').trim() || 'ease-in', pseudoElement: '::backdrop', fill: 'forwards' });
        leave(dlg, { y: '8px', scale: 0.98 });
    };
    dlg.addEventListener('click', (e) => (e.target === dlg || e.target.closest('[data-close]')) && close());
    dlg.addEventListener('cancel', (e) => {
        e.preventDefault();
        close();
    });
    dlg.showModal();
    return { body: dlg.querySelector('.ca-dialog-body'), close };
}
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const JUMP_DOWN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>';
const wordsOpen = new Set();
let ticketChips = new Map(), ticketsRead = 0;
const TICKET_WORD = { planning: 'Planning', working: 'Working', line: 'In line', shipped: 'Shipped', closed: 'Closed' };
const ticketChip = ticket => ticketChips.get(ticket) || null;
const readTickets = async (then) => {
    if (Date.now() - ticketsRead < 60000)
        return;
    ticketsRead = Date.now();
    try {
        const d = await api('GET', '/api/company/work?view=home');
        ticketChips = new Map((d?.items || []).filter(t => t.id).map(t => [t.id, { title: t.title, word: TICKET_WORD[t.stage] || '' }]));
        then?.();
    }
    catch {
        ticketsRead = 0;
    }
};
let chipMarks = [];
const noteChipMarks = (items, p) => {
    const mail = new Map();
    for (const x of items || []) {
        if (x.kind === 'mail-in' && x.from)
            mail.set(`from:${x.from}`, { kind: 'mail', words: [`mail from ${x.from}`, `mail from ${x.from.split(' ')[0]}`], id: x.id || x.at });
        if (x.kind === 'mail-out' && x.to)
            mail.set(`to:${x.to}`, { kind: 'mail', words: [`mail to ${x.to}`, `mail to ${x.to.split(' ')[0]}`], id: x.id || x.at });
    }
    const wait = waitWords(p?.wait?.on);
    chipMarks = [...mail.values(), ...(wait ? [{ kind: 'wait', words: [wait], id: '' }] : [])];
};
const chipOptions = (it, p) => ({ refs: it.refs, states: releaseWord, tickets: ticketChip, unviewed: new Set((p?.proposals || []).map(x => x.url)), marks: chipMarks });
const excerpt = (s, n = 110) => clip(textPreview(s), n);
const FILE_LINE = /\n?\[file: ([^\]\n]+)\]/g;
const IMAGE = /\.(png|jpe?g|gif|webp|avif)$/i;
function splitFiles(text) {
    const files = [...String(text).matchAll(FILE_LINE)].map((m) => m[1]);
    return { text: String(text).replace(FILE_LINE, '').replace(/^\[Video preview: [^\r\n]*\]\n?/gm, '').trim(), files };
}
let settling = null, settleAsked = false;
const askSettle = () => { if (settleAsked)
    return; settleAsked = true; import('./chat-settle.js').then((m) => { settling = m; }, () => { settleAsked = false; }); };
const FILE_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"></path></svg>';
const FILE_GONE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="2.5"></rect><path d="M4 5l16 14"></path></svg>';
const videoLength = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const sentCopies = new Map();
function fileHtml(p, states = {}) {
    const name = p.split(/[\\/]/).pop();
    const id = p.split(/[\\/]/).slice(-2, -1)[0];
    const url = `/api/company/files/${encodeURIComponent(id)}/${encodeURIComponent(name)}`;
    const label = name.replace(/^\d{14}-|^tmp-[a-f0-9]{32}-/, '');
    const video = /\.(mp4|mov|m4v|webm)$/i.test(name);
    if (states[p]?.expired)
        return video || IMAGE.test(name) ? `<span class="ca-img ca-img-gone" role="img" aria-label="Expired: ${esc(label)}" data-tip="Expired">${FILE_GONE}</span>` : `<span class="k-faint ca-file-expired" role="status">Attachment expired · ${esc(label)}</span>`;
    if (video)
        return `<span class="ca-img ca-vid" data-view-src="${url}" data-view-video data-view-name="${esc(label)}" tabindex="0" role="button" aria-label="Play ${esc(label)}">${states[p]?.poster ? `<img src="${esc(states[p].poster)}" alt="" loading="lazy">` : ''}<i aria-hidden="true">${FILE_PLAY}</i>${states[p]?.duration ? `<b>${videoLength(states[p].duration)}</b>` : ''}</span>`;
    return IMAGE.test(name)
        ? `<span class="ca-img"><img data-view data-view-src="${url}" tabindex="0" role="button" src="${sentCopies.get(p) || url}" alt="${esc(label)}" loading="lazy"></span>`
        : `<a class="ca-filechip" href="${url}" download="${esc(label)}">${ICONS.doc}<span>${esc(clip(label, 36))}</span></a>`;
}
const sizedShots = (html, sizes) => html.replace(/<img class="k-prose-img" src="\/api\/shots\?f=([^"]+)"/g, (tag, f) => { const size = sizes?.[decodeURIComponent(f)], out = tag.replace('k-prose-img', 'k-prose-img ca-shot'); return size ? `${out} style="--shot-w:${size[0]}px;--shot-r:${(size[0] / size[1]).toFixed(4)}"` : out; });
const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const filesHtml = (files, states = {}) => files.map(p => fileHtml(p, states)).join('');
const WHY = {
    'owner-working-can-read-inbox': (n) => `after ${n}’s current turn`,
    'shared-gate': () => 'company work limit',
    'starting-owner': () => 'company work limit',
    'company-paused': () => 'company paused',
    'scheduled-checkpoint': () => 'scheduled pause',
    'provider-paused': () => 'engine paused',
    'daily-mail-budget': () => 'daily message limit',
    'watchdog-retry': () => 'trying again',
    'authentication-rejected': () => 'engine sign-in needs fixing',
    'thread-service-unavailable': () => 'chat service was down',
    'delivery-failed': () => 'will retry',
    'delivery-outcome-unknown': () => 'it may not have arrived',
    'reconciled-unsent-awaiting-gate': () => 'will retry',
    'owner-recovery': () => 'the lead is fixing delivery',
    'missing-thread': () => 'their chat needs recovery',
};
function sendStamp(it) {
    const state = sendState(it), label = { sent: 'Sent', received: 'Received', slow: 'Waiting for the PC', failed: 'Not sent' }[state];
    const dot = state ? `<span class="k-act-dot" role="status" aria-label="${label}"></span>` : '';
    if (state === 'failed')
        return `${dot}<span class="k-act-note">${esc(it.error || 'The PC didn’t answer')}</span><button type="button" class="k-act-retry" data-outbox-retry="${esc(it.eventId)}">Retry</button><button type="button" data-outbox-delete="${esc(it.eventId)}">Delete</button>`;
    if (state === 'sent' || state === 'slow' || state === 'received')
        return `<span class="k-sendstamp ${state === 'received' ? 'delivered' : 'sending'}">${messageTime(it.at)}<span class="k-sendline" role="status" aria-label="${label}"><i></i></span></span>${pcSlotHtml(state === 'slow')}`;
    return `${dot}<span class="k-act-note"></span>${messageTime(it.at)}`;
}
const toBase64 = (file) => new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] || '');
    r.onerror = () => no(new Error('Couldn’t read that file.'));
    r.readAsDataURL(file);
});
const messageTime = (at, prefix = '') => `<time class="k-message-time" datetime="${esc(at)}">${prefix}${esc(fmtTime(at))}</time>`;
const MAIL_STATE = { delivered: ['Delivered', 'ok'], queued: ['Not delivered yet', 'wait'], sending: ['Sending', 'work'], retrying: ['Retrying', 'wait'], failed: ['Couldn’t deliver', 'bad'], unread: ['Not read yet', 'wait'], fyi: ['FYI', ''] };
const mailState = (state) => { const s = MAIL_STATE[state]; return s ? `<span class="ca-ev-state" data-tone="${s[1]}"><i aria-hidden="true"></i>${s[0]}</span>` : ''; };
function itemHtml(it, p, next) {
    const name = first(p);
    switch (it.kind) {
        case 'work':
            return turnHtml(it);
        case 'subagent-finished':
            return `${subagentFinishedHtml(it.subagent, { mark: providerMark, time: fmtTime })}${it.subagent.start ? `<button type="button" class="ca-fin-from k-pill-hit" data-agent-jump="${esc(it.subagent.child)}">${ICONS.send}Started ${esc(fmtTime(it.subagent.start))}</button>` : ''}`;
        case 'kaush': {
            const { text, files } = splitFiles(it.text);
            const longKey = text.length >= 200 || text.split('\n').length > 6 ? String(it.id || it.at) : '';
            const copyKey = `<button type="button" class="k-icon-btn k-message-copy" data-hit44 data-act="copy" aria-label="Copy your message">${ICONS.copy}</button>`;
            const words = longKey ? `<div class="ca-mine${wordsOpen.has(longKey) ? ' open' : ''}" data-mine="${esc(longKey)}"><div class="ca-mine-text">${esc(text)}</div><button type="button" class="ca-mine-more" data-mine-more data-hit44 hidden>Show all</button></div>` : text ? esc(text) : '';
            return `<div class="k-bubble-row me"><div class="k-bubble me${it.fresh ? ' k-send-in' : ''}${files.length && !text ? ' ca-media' : ''}">${files.length ? `<div class="ca-files ca-thumbs" data-view-group>${filesHtml(files, it.fileStates)}</div>` : ''}${words}</div></div><div class="k-bubble-meta k-message-footer me k-act-meta">${sendStamp(it)}${copyKey}</div>`;
        }
        case 'them': {
            const tail = next?.kind !== 'them' || next?.speaker !== it.speaker;
            const live = it.ask ? liveAskFor(it.ask, askLive.get(p.id)) : null;
            return `<div class="ca-them">${it.artifact ? htmlArtifactHtml(it.artifact) : ''}${chipify(sizedShots(chatMarkdown(withoutNext(it.ask ? withoutAsk(it.text) : it.text), `${p.id}:${it.id || it.at}`), it.shotSizes), chipOptions(it, p))}${it.ask ? askHtml(it.ask, { name, live, ui: askView(live?.id) }) : ''}${tail ? `<div class="k-bubble-meta k-them-meta"><span>${esc(it.speaker || name)}</span><button type="button" class="k-icon-btn k-message-copy" data-hit44 data-act="copy" aria-label="Copy message">${ICONS.copy}</button>${messageTime(it.at)}</div>` : ''}</div>`;
        }
        case 'brief':
            return `<details class="ca-event ca-brief k-message"><summary><i class="ca-g">${ICONS.doc}</i><span class="ca-tag">Brief</span><span class="ca-ev-title">${esc(it.title || clip(it.text.split('\n')[0], 90))}</span>${messageTime(it.at)}</summary><div class="ca-ev-body">${md(it.text)}</div></details>`;
        case 'mail-in':
            return `<details class="ca-event ca-mail k-message" data-mail="${esc(it.id || it.at)}"><summary><i class="ca-g">${ICONS.inbox}</i><span class="ca-tag">${it.from ? recWho(it.fromId, it.from) : 'Mail'}</span><span class="ca-ev-title">${esc(excerpt(it.title || it.text))}</span><span class="ca-ev-end">${messageTime(it.at)}${it.pending ? mailState(it.fyi ? 'fyi' : 'unread') : ''}</span></summary><div class="ca-ev-body">${md(it.text)}</div></details>`;
        case 'mail-out': {
            if (it.ask) {
                const live = (askLive.get(p.id) || []).find(i => i.conversation === it.conversation) || liveAskFor(it.ask, askLive.get(p.id));
                return askHtml(it.ask, { name, live, ui: askView(live?.id) });
            }
            return `<details class="ca-event ca-mail out k-message" data-mail="${esc(it.id || it.at)}"><summary><i class="ca-g">${ICONS.send}</i><span class="ca-tag">${recWho(it.toId, it.to)}</span><span class="ca-ev-title">${esc(excerpt(it.text))}</span><span class="ca-ev-end">${messageTime(it.at)}${mailState(it.delivery)}</span></summary><div class="ca-ev-body">${it.workToMailMs != null ? `<p class="k-faint">${Math.round(it.workToMailMs / 1000)}s after the last recorded work step</p>` : ''}${md(it.text)}</div></details>`;
        }
        case 'shipped':
            return '';
        case 'proposal':
            return (it.proposals || []).map((x) => `<div class="ca-slot" data-id="proposal:${esc(x.version || x.url)}">${proposalPillHtml(x, { pending: proposalPending.has(x.version || x.url) })}</div>`).join('');
        case 'system':
            return `<p class="ca-sys k-message">${esc(it.text)} ${messageTime(it.at, '· ')}</p>`;
        default:
            return `<details class="ca-event k-message"><summary><i class="ca-g">${ICONS.chat}</i><span class="ca-tag">Company</span><span class="ca-ev-title">${esc(clip(it.text.replace(/\s+/g, ' '), 110))}</span>${messageTime(it.at)}</summary><div class="ca-ev-body">${md(it.text)}</div></details>`;
    }
}
const recWho = (id, n) => /^kaush$/i.test(id || n) ? '<span class="k-avatar ca-k" aria-hidden="true">K</span>You' : `${id ? avatar({ id, name: n }) : ''}${esc(n)}`;
const pinKey = (m) => `${m.at}|${String(m.text || '').slice(0, 60)}`;
const PINNABLE = new Set(['kaush', 'them', 'mail-in', 'mail-out', 'brief']);
function rowKey(it, seen) {
    if (it.kind === 'work')
        return it.id || `work:${it.at}`;
    if (it.kind !== 'kaush')
        return `${it.kind}:${it.id || it.at}`;
    const text = splitFiles(String(it.text || '')).text.trim().slice(0, 80);
    const n = (seen.get(text) || 0) + 1;
    seen.set(text, n);
    return `me:${n}:${text}`;
}
const foldable = (x) => (x.kind === 'them' ? !x.ask && !x.artifact : x.kind === 'mail-in' || x.kind === 'subagent-finished' || x.kind === 'mail-out' && !x.ask);
const agentBatches = (list = []) => {
    const out = [];
    for (const a of [...list].sort((x, y) => String(x.start || '').localeCompare(String(y.start || '')))) {
        const last = out.at(-1), gap = last ? Date.parse(a.start) - Date.parse(last.at(-1).start) : Infinity;
        if (last && !(gap > 90000))
            last.push(a);
        else
            out.push([a]);
    }
    return out;
};
const stillOut = (a) => ['working', 'waiting', 'queued'].includes(a.state);
const wokeBy = (items, i, index) => { const n = items[index.nextHuman.get(i)], gap = n?.kind === 'work' ? Date.parse(n.at) - Date.parse(items[i].at) : NaN; return gap >= 0 && gap <= 60000; };
const openAgents = new Set();
const openActions = new Set();
function logHtml(items, p, working, reading = new Set(), memo = createChatRender()) {
    const index = chatTurnIndex(items);
    const drawItem = (it, next) => memo.row(it, `row:${next?.kind}:${next?.speaker}`, () => itemHtml(it, p, next));
    let day = '';
    let out = '';
    const parts = [];
    const seen = new Map();
    const footers = new Map(), replyOf = new Map(), hidden = new Set(), saidOf = new Map(), moments = new Map(), pillsAt = new Map();
    for (const [wi, w] of items.entries()) {
        if (w.kind !== 'work' || w.active)
            continue;
        const anchor = index.bounds.get(wi).anchor;
        footers.set(anchor, [...(footers.get(anchor) || []), w]);
        replyOf.set(w.id, anchor);
        const said = (w.actions || []).map((a) => ({ at: a.at, kind: 'event', html: actionsHtml([a], { icons: ICONS, time: fmtTime, avatar, key: `${w.id}:${a.id}`, open: openActions.has(`${w.id}:${a.id}`) }) }));
        for (let i = wi + 1; i < anchor && !reading.has(w.id); i++) {
            const x = items[i];
            if (!foldable(x))
                continue;
            const html = memo.row(x, 'folded', () => x.kind === 'them' ? chipify(sizedShots(chatMarkdown(withoutNext(x.text), `${p.id}:${x.id || x.at}`), x.shotSizes), chipOptions(x, p)) : itemHtml(x, p, null));
            if (x.proposals?.length)
                pillsAt.set(anchor, [...(pillsAt.get(anchor) || []), ...x.proposals]);
            hidden.add(i);
            if (String(html).trim())
                said.push({ at: x.at, kind: x.kind === 'them' ? 'say' : 'event', html });
        }
        for (const [n, batch] of agentBatches(w.subagents).entries())
            said.push({ at: batch[0].start || w.at, kind: 'event', html: subagentsHtml(batch, { mark: providerMark, k: `${w.id}:${n}:worked`, open: openAgents.has(`${w.id}:${n}:worked`) }) });
        saidOf.set(w.id, said.sort((a, b) => String(a.at).localeCompare(String(b.at))));
    }
    items.forEach((w, wi) => {
        if (w.kind !== 'work')
            return;
        for (const [n, batch] of agentBatches(w.subagents).entries()) {
            const k = `${w.id}:${n}`;
            const slot = `<div class="ca-slot" data-id="agents:${esc(k)}">${subagentsHtml(batch, { mark: providerMark, k, open: openAgents.has(k) })}</div>`;
            const key = cardMoment(items, { turn: wi, reply: replyOf.get(w.id), start: batch[0].start, hidden });
            moments.set(key, [...(moments.get(key) || []), slot]);
        }
    });
    const lastSaid = items.findLastIndex((x) => x.kind === 'them' || x.kind === 'kaush');
    const helping = items.filter((x) => x.kind === 'work').flatMap((x) => x.subagents || []).filter(stillOut).length;
    const endState = helping && p.ended?.state !== 'blocked' ? { state: 'blocked', on: `on ${helping} subagent${helping === 1 ? '' : 's'}` } : p.ended;
    const liveEnd = !working && endState && items[lastSaid]?.kind === 'them' ? { ...items[lastSaid], end: endState } : null;
    let liveWork = '';
    const acts = (w) => actionsHtml(w.actions, { icons: ICONS, time: fmtTime, avatar, key: w.id, open: openActions.has(w.id) });
    const finished = finishedAnchors(items, index);
    items.forEach((it, i) => {
        for (const slot of moments.get(i) || [])
            out += slot;
        if (hidden.has(i)) {
            rowKey(it, seen);
            return;
        }
        const d = new Date(it.at).toDateString();
        if (d !== day && !(it.kind === 'work' && it.active) && it.kind !== 'shipped' && !it.outbox && (!day || Date.parse(it.at) > Date.parse(day))) {
            day = d;
            out += `<div class="k-day">${esc(fmtDay(it.at))}</div>`;
        }
        const html = it.kind === 'compacted' ? memo.row(it, 'compacted', () => compactionHtml(it, fmtTime)) : it.kind === 'work' ? it.active ? acts(it) + drawItem(it, items[i + 1]) : '' : drawItem(it, items[i + 1]);
        const key = rowKey(it, seen), id = esc(it.kind === 'work' && it.active ? 'work:live' : key), act = it.kind === 'kaush' ? sendState(it) : '', receipt = act ? ` data-act="${act}"` : '';
        out += PINNABLE.has(it.kind) && !it.sending && !it.outbox ? `<div class="ca-msg k-message" data-m="${i}" data-key="${esc(pinKey(it))}" data-id="${id}"${receipt}>${html}</div>`
            : it.kind === 'work' || it.kind === 'kaush' || it.kind === 'subagent-finished' ? `<div class="ca-slot k-message" data-m="${i}" data-id="${id}"${receipt}>${html}</div>` : html;
        for (const w of footers.get(i) || [])
            out += `<div class="ca-slot" data-id="foot:${esc(w.id)}">${changedFilesHtml(w.files, `files:${w.id}`, { deferred: true })}</div>`;
        const work = (footers.get(i) || []).map((w) => `<div class="ca-slot ca-workline" data-id="worked:${esc(w.id)}">${turnHtml(w, { said: saidOf.get(w.id) })}</div>`).join('');
        if (liveEnd && i === lastSaid && !items.slice(i + 1).some((x) => x.kind === 'subagent-finished'))
            liveWork = work;
        else
            out += work;
        if (it.kind === 'subagent-finished' && wokeBy(items, i, index))
            out += `<div class="ca-slot" data-id="woke:${esc(it.id)}"><p class="k-act k-message ca-woke"><i class="k-act-g" aria-hidden="true">${ICONS.people || ''}</i><span>Woke ${esc(first(p))} · <b>${esc(it.subagent.title)} finished</b></span></p></div>`;
        const pills = [...(pillsAt.get(i) || []), ...(it.kind === 'them' ? it.proposals || [] : [])];
        const pillHtml = pills.map((x) => `<div class="ca-slot" data-id="proposal:${esc(x.version || x.url)}">${proposalPillHtml(x, { pending: proposalPending.has(x.version || x.url) })}</div>`).join('');
        out += pillHtml;
        const done = finished.get(i) || [];
        if (!pills.length && done.length)
            out += `<div class="ca-slot" data-id="fin:${esc(done[0].request)}">${done.length > 1 ? finishedStackHtml(done) : finishedHtml(done[0])}</div>`;
        if (out) {
            parts.push(out);
            out = '';
        }
    });
    for (const slot of moments.get(items.length) || [])
        out += slot;
    if (!items.length)
        out = `<p class="ca-empty k-muted">No messages with ${esc(first(p))} yet.</p>`;
    const liveHtml = liveEnd ? turnEndHtml(liveEnd.end, { id: p.id, name: first(p), at: liveEnd.at, live: currentAsk(askLive.get(p.id)), people: cache.people || [], hold: workHoldOf(p.id) }) : '';
    const was = turnLive.get(p.id);
    if (liveHtml)
        turnLive.set(p.id, { html: liveHtml });
    else if (was && !was.leftAt)
        was.leftAt = Date.now();
    out += liveWork;
    if (liveHtml || was && Date.now() - was.leftAt < 1500)
        out += `<div class="ca-turn-live" data-id="turn-live"${liveHtml ? '' : ' data-leaving aria-hidden="true"'}><div>${liveHtml || was.html}</div></div>`;
    else
        turnLive.delete(p.id);
    if (working && !items.some((it) => it.kind === 'work' && it.active))
        out += `<div class="ca-slot k-message" data-id="work:live">${turnHtml({ active: true, at: p.workingSince, steps: [] })}</div>`;
    if (out)
        parts.push(out);
    return parts;
}
function mountPersonChat(el, id, { phone }) {
    listState.person = id;
    keepChat(id);
    const draftKey = `company:${id}`;
    const paneOff = new AbortController(), onPane = (type, fn, opts) => el.addEventListener(type, fn, { ...(typeof opts === 'boolean' ? { capture: opts } : opts), signal: paneOff.signal });
    const view = chatView(draftKey);
    const saved = conversation(id);
    const known = cache.people?.find((x) => x.id === id);
    el.innerHTML = `${phone ? '' : '<div class="ca-split">'}<section class="ca-chat ca-composer-glass${phone ? ' ph ph-thread' : ''}">
    <header class="ca-head ca-head-model ph-thread-top">${phone ? `<a class="k-icon-btn ca-back" href="${BASE}" aria-label="Back to Chats">${ICONS.back}</a>` : ''}
      <button class="ca-who" type="button" data-who aria-label="Open ${esc(known?.name || 'agent')}’s agent panel" aria-expanded="false" aria-controls="agent-panel-${esc(id)}"${phone ? ' aria-haspopup="dialog"' : ''}>
        <span class="ca-pic" data-pic>${known ? avatar(known) : ''}</span><span class="ca-who-text k-bartitle"><b data-name>${esc(known?.name || '')}</b><span class="ca-head-schedules k-bartitle-sub" data-schedule-mark hidden aria-hidden="true">${ICONS.clock}<span data-schedule-count></span></span><span class="k-bartitle-sub" data-meta></span></span></button>
      <span class="ca-foryou-slot" data-foryou></span>
      ${phone ? `<span class="k-cluster"><button class="k-icon-btn" type="button" data-apps aria-label="Open app drawer" aria-haspopup="dialog" aria-expanded="false">${ICONS.apps}</button>${accountButton()}</span>` : ''}
      <div class="ca-head-state k-bartitle-sub" data-head-state hidden></div>
    </header>
    <div class="k-notice bad ca-chat-error" data-chat-error role="status" hidden><span data-chat-error-text></span><button type="button" class="k-btn ghost sm" data-chat-retry data-hit44>Retry</button></div>
    <div class="ca-subfloat" data-subfloat hidden></div>
    <div class="ca-foryou-host" data-foryou-host></div>
    <div class="ca-log" data-log data-reveal-owned>${openingHtml(known)}</div>
    <button class="k-icon-btn k-chat-jump" type="button" data-bottom aria-label="Scroll to bottom" hidden>${JUMP_DOWN}<span data-new hidden></span></button>
    <footer class="ca-foot"><div class="k-queue" data-queue hidden></div><div class="k-queue-edit" data-queue-edit-strip hidden></div><div class="k-task-plan" data-task-plan hidden></div><div class="k-task-plan k-question-dock" data-question-dock hidden></div><form class="k-composer k-chatbox" data-form>
      <div class="ca-tray" data-tray hidden></div><textarea rows="1" data-say placeholder="Tell them…" aria-label="Message"></textarea>
      <div class="k-chatbox-bar"><button class="k-icon-btn" type="button" data-attach aria-label="Attach photos or files">${ICONS.plus}</button><input type="file" multiple hidden data-file>
        <span class="k-chatbox-model" data-turn-model></span><span class="k-chatbox-chip ca-answering" data-answering hidden></span><span class="k-spacer"></span>
        <button class="k-icon-btn k-chatbox-stop" type="button" data-stop hidden aria-label="Stop this turn"><i aria-hidden="true"></i></button>
        <button class="k-icon-btn primary k-livekey" type="submit" data-send aria-label="Send" data-keys="chat.send" disabled>${ICONS.send}</button></div></form><p class="k-faint" data-send-status role="status" hidden></p><div class="ca-model" data-model></div><p class="ca-ro k-faint" data-ro hidden></p></footer>
    <div class="ca-drop" aria-hidden="true">Drop to attach</div></section>${phone ? '' : '<button class="k-subscrim" type="button" data-subscrim hidden tabindex="-1" aria-label="Close the subagent"></button><aside class="ca-subpanel" data-sub hidden aria-label="Subagent"></aside><aside class="ca-prof" data-prof id="agent-panel-${esc(id)}" hidden aria-label="Agent panel"></aside></div>'}`;
    const log = $('[data-log]', el);
    const stopArtifacts = mountHtmlArtifacts(log);
    const ta = $('[data-say]', el);
    const send = $('[data-send]', el);
    function syncSendKey() {
        const stop = $('[data-stop]', el), running = stop.dataset.can === '1', show = running && send.disabled;
        stop.hidden = !show;
        stop.classList.toggle('hidden', !show);
        send.closest('.k-chatbox-bar').toggleAttribute('data-running', running);
        send.setAttribute('aria-label', questionControl.taking() ? questionControl.word() : running ? 'Queue' : 'Send');
    }
    const form = $('[data-form]', el);
    const modelControl = mountEmployeeModel($('[data-turn-model]', el), { id, person: known, chip: true, changed: () => load() });
    const chatSection = $('.ca-chat', el), footEl = $('.ca-foot', el);
    const split = $('.ca-split', el), panels = split ? [...split.querySelectorAll(':scope > .ca-prof, :scope > .ca-subpanel')] : [];
    const panelLayout = () => {
        split?.classList.toggle('ca-panel-open', panels.some(n => !n.hidden && !n.classList.contains('k-subpop')));
        const prof = $('[data-prof]', el);
        if (prof)
            $('[data-who]', el).setAttribute('aria-expanded', String(!prof.hidden && !prof.hasAttribute('inert')));
    };
    const panelObserver = new MutationObserver(panelLayout);
    panels.forEach(n => panelObserver.observe(n, { attributes: true, attributeFilter: ['hidden', 'class', 'inert'] }));
    let data = null;
    let sig = '';
    const renderMemo = createChatRender();
    let renderedRows = null, renderContext = '';
    let gone = false;
    let opening = true;
    let openingPainted = false;
    let positioning = false, renderPending = false, cancelPosition = () => { };
    const CHAT_ROWS = 25, CHAT_ROWS_HELD = 100, FOOT_STEP_PX = 3;
    let limit = saved.pinned === false ? Math.min(saved.limit || CHAT_ROWS, 400) : CHAT_ROWS;
    const olderBy = (step = 0) => Math.min(data.earlier, 100 << step);
    const outbox = createOutbox(id, { thread: () => data?.person.threadId, onChange: () => { sig = ''; render(); }, onSent: () => { sig = ''; load(); } });
    const waitingQueue = () => { const { hide } = outbox.place(data); return serverQueue(data).filter(item => !hide.has(item)); };
    let queueControl = null;
    const planControl = mountTaskPlan($('[data-task-plan]', el), { personId: id, icons: ICONS });
    let tell = '', growBox = () => { };
    const questionControl = mountQuestionDock($('[data-question-dock]', el), { key: draftKey, icons: ICONS, box: { ta, busy: () => !!queueControl?.editing(),
            take(on) { form.toggleAttribute('data-question-answer', on); ta.value = on ? questionControl.text() : saved.queueEdit?.text ?? saved.text; ta.placeholder = questionControl.hint() || tell; growBox(); },
            refresh() { ta.placeholder = questionControl.hint() || tell; growBox(); } },
        send: (request, answers) => api('POST', `/api/company/people/${id}/questions/${encodeURIComponent(request.id)}/answer`, { threadId: request.threadId, answers }),
        changed: () => load(),
    });
    ta.value = saved.queueEdit?.text ?? saved.text;
    let restoreScroll = view;
    const follow = log.kFollow = followBottom(log, { pinned: saved.pinned, initialTop: 0 });
    const steady = steadyWatch(log, { pinned: () => follow.pinned });
    const flight = chatFlight(log, { chat: id });
    const inView = () => visibleChatRows(log).map(({ node, rect }) => ({ node, top: rect.top }));
    let footWas = 0;
    const footRo = new ResizeObserver(entries => {
        const height = entries[0]?.borderBoxSize?.[0]?.blockSize ?? footEl.offsetHeight;
        const step = footWas && Math.abs(height - footWas) >= FOOT_STEP_PX && !opening && drawn && follow.pinned ? inView() : null;
        footWas = height;
        chatSection.style.setProperty('--ca-foot', `${height}px`);
        if (!opening && drawn)
            follow.stick(false);
        if (step)
            chatRide(step);
    });
    footRo.observe(footEl, { box: 'border-box' });
    let drawn = false;
    let replyTimer = null, historyTimer = null, historyFailed = false;
    function historyFreshness(stale) {
        historyFailed = stale;
        clearTimeout(historyTimer);
        if (!stale) {
            delete chatSection.dataset.connectionNote;
            return;
        }
        const update = () => {
            if (gone)
                return;
            const at = chatReadAt.get(id), age = at ? Math.max(0, Date.now() - at) : null;
            if (age !== null && age < PROMISES.read.received) {
                delete chatSection.dataset.connectionNote;
                historyTimer = setTimeout(update, PROMISES.read.received - age);
                return;
            }
            chatSection.dataset.connectionNote = age === null ? 'History hasn’t refreshed' : age < 60000 ? 'Updated just now' : `Updated ${Math.floor(age / 60000)} min ago`;
            historyTimer = setTimeout(update, age === null ? 60000 : 60000 - age % 60000);
        };
        update();
    }
    let readAnswer = null;
    const answerNode = () => {
        const index = shown.findIndex(i => i.kind === 'them' && i.at === data?.answer?.at);
        return index < 0 ? null : log.querySelector(`[data-m="${index}"]`);
    };
    const readAnswerNow = () => {
        if (!data?.answer?.unread || readAnswer === data.answer.turn)
            return;
        readAnswer = data.answer.turn;
        data.answer.unread = false;
        markRead(id, data.answer.completedAt);
    };
    const reading = () => {
        $('[data-bottom]', el).hidden = follow.pinned || log.scrollHeight - log.scrollTop - log.clientHeight <= 40;
        if (document.hidden)
            return;
        const node = answerNode(), bounds = log.getBoundingClientRect();
        if (node && node.getBoundingClientRect().top >= bounds.top && node.getBoundingClientRect().top < bounds.bottom - 40)
            readAnswerNow();
    };
    $('[data-bottom]', el).addEventListener('click', () => follow.toBottom());
    async function jumpToAnswer() {
        if (!answerNode() && data.earlier) {
            limit += olderBy();
            sig = '';
            await load({ prepend: true });
        }
        if (gone)
            return;
        const node = answerNode();
        if (!node) {
            readAnswerNow();
            return void follow.toBottom();
        }
        follow.pinned = false;
        glideTo(log, node.offsetTop - log.offsetTop);
        readAnswerNow();
    }
    async function jumpToProposal(url = '') {
        const all = () => [...log.querySelectorAll(url ? `[data-proposal="${CSS.escape(url)}"]` : '[data-proposal]:not([data-viewed])')];
        const open = () => all().pop();
        for (let tries = 0; !open() && data?.earlier && tries < 6 && !gone; tries++) {
            limit += olderBy(tries);
            sig = '';
            await load({ prepend: true });
        }
        if (gone)
            return;
        const card = open();
        if (!card)
            return toast('That proposal is further back than this chat keeps.');
        landOn(card);
    }
    async function viewProposal(url, version) {
        const key = version || url;
        if (proposalPending.has(key))
            return;
        proposalPending.add(key);
        try {
            const sent = markProposalViewed(id, url, version);
            const at = new Date().toISOString();
            for (const it of data?.items || [])
                for (const x of it.proposals || [])
                    if (x.url === url && (!version || x.version === version))
                        x.viewed ||= at;
            if (data?.person?.proposals)
                data.person.proposals = data.person.proposals.filter((x) => x.url !== url || version && x.version !== version);
            sig = '';
            render();
            await sent;
        }
        catch {
            load();
        }
        finally {
            proposalPending.delete(key);
        }
    }
    log.addEventListener('scroll', reading, { passive: true });
    log.addEventListener('load', (event) => { if (event.target.tagName === 'IMG' && follow.pinned)
        follow.stick(); }, true);
    let savedDetail = null;
    async function showSavedInformation(button, action) {
        savedDetail?.close();
        let control, closed = false;
        const done = () => { closed = true; control?.dispose(); savedDetail = null; button.isConnected && button.focus({ preventScroll: true }); };
        const title = action.kind === 'preference' ? 'Your saved preference' : 'Saved to memory';
        const loading = '<p class="k-muted" role="status">Reading saved information…</p>';
        const sheet = phone ? openSheet({ title, detents: [0.94], html: loading, onClose: done }) : desktopSheet(title, loading, { onClose: done });
        savedDetail = sheet;
        const url = `/api/company/people/${id}/saved/${encodeURIComponent(action.id)}`;
        try {
            const { mountSavedInformation } = await import('./company-saved-information.js');
            if (gone || closed || !sheet.body.isConnected)
                return;
            control = mountSavedInformation(sheet.body, { key: `${id}:${action.id}`, read: () => api('GET', url),
                change: (entryId, body) => api(body.remove ? 'DELETE' : 'PATCH', `${url}/${encodeURIComponent(entryId)}`, body), close: phone ? sheet.close : null });
        }
        catch {
            if (!closed && sheet.body.isConnected)
                sheet.body.innerHTML = '<p class="k-muted" role="alert">This editor could not load. Close it and try again.</p>';
        }
    }
    let askRead = 0;
    async function refreshAsk(force = false) {
        if (!data || (!force && Date.now() - askRead < 10000))
            return;
        askRead = Date.now();
        const live = await api('GET', `/api/inbox/asks/${id}`).catch(() => undefined);
        if (gone || live === undefined)
            return;
        data.asks = live.items || [];
        askLive.set(id, data.asks);
        sig = '';
        render();
    }
    const askKey = (node) => node?.closest('[data-ask]')?.dataset.askId;
    const askSet = (key, patch) => { if (!key)
        return; askUi.set(key, { ...askUi.get(key), ...patch }); sig = ''; render(); };
    function keepAnswer(key, body, text) {
        if (askWaiting(key))
            return true;
        try {
            void companyAsks.enqueue(`/api/inbox/${key}/act`, { action: 'reply', ...body }, { person: id, key, text: text || '', draft: draftKey, closed: 'That ask closed before your answer reached the PC.' }).catch(() => { });
        }
        catch {
            return false;
        }
        sig = '';
        render();
        return true;
    }
    let lateTimer = null;
    const offAsks = onCompanyAsks(event => {
        if (gone)
            return;
        const row = event.acknowledged || event.refused;
        if (!row) {
            if (companyAsks.rows().some(r => r.effect.person === id)) {
                sig = '';
                render();
            }
            return;
        }
        if (row.effect.person !== id)
            return;
        askUi.delete(row.effect.key);
        if (event.refused) {
            event.kept = true;
            const words = row.effect.text;
            if (words) {
                const now = ta.value;
                saved.text = now ? `${words}\n${now}` : words;
                ta.value = saved.text;
                grow();
            }
            toast(refusedSay(event), { tone: 'bad' });
        }
        sig = '';
        render();
        refreshAsk(true);
        if (event.acknowledged) {
            load();
            loadPeople();
        }
    });
    async function answerAsk(body, key) {
        const live = (askLive.get(id) || []).find(i => i.id === key), questionId = live?.blocked?.questionId;
        if (!questionId)
            return askSet(key, { error: 'This question changed. Refreshing…' }), refreshAsk(true);
        if (keepAnswer(live.id, { questionId, ...body }, body.text))
            return askSet(key, { sending: true, error: '' });
        askSet(key, { sending: true, error: '' });
        try {
            await api('POST', `/api/inbox/${live.id}/act`, { action: 'reply', questionId, ...body });
            askUi.delete(key);
            await refreshAsk(true);
        }
        catch (e) {
            askSet(key, { sending: false, error: e.status === 409 ? 'This question changed or was already answered. Refreshing…' : 'Your answer couldn’t be sent. Try again.' });
            if (e.status === 409)
                refreshAsk(true);
        }
    }
    log.addEventListener('click', (event) => {
        const t = event.target;
        const seenBtn = t.closest('[data-proposal-viewed]');
        if (seenBtn) {
            viewProposal(seenBtn.dataset.proposalViewed, seenBtn.dataset.proposalVersion);
            return;
        }
        const pickBtn = t.closest('[data-ask-pick]');
        if (pickBtn) {
            const n = Number(pickBtn.dataset.askPick), key = askKey(pickBtn);
            askSet(key, { choice: askUi.get(key)?.choice === n ? null : n, error: '' });
            return;
        }
        const act = t.closest('[data-ask-act]');
        if (act) {
            answerAsk({ act: act.dataset.askAct }, askKey(act));
            return;
        }
        const box = t.closest('[data-ask-box]');
        if (box) {
            const key = askKey(box);
            askSet(key, { box: box.dataset.askBox });
            requestAnimationFrame(() => [...log.querySelectorAll('[data-ask]')].find(n => n.dataset.askId === key)?.querySelector('textarea')?.focus());
            return;
        }
        const jump = t.closest('[data-ask-jump]');
        if (jump) {
            const card = [...log.querySelectorAll('[data-ask][data-state="open"]')].find(n => n.dataset.askId === jump.dataset.askJump);
            if (card) {
                event.preventDefault();
                card.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
                card.querySelector('button,textarea')?.focus({ preventScroll: true });
            }
            else if (jump.dataset.askJump)
                inboxItem(jump.dataset.askJump).catch(() => { });
        }
    });
    log.addEventListener('input', (event) => { const ta = event.target.closest('[data-ask-reply] textarea'); if (ta) {
        const key = askKey(ta), ui = askUi.get(key) || {};
        ui.text = ta.value;
        askUi.set(key, ui);
        ta.style.height = 'auto';
        ta.style.height = `${Math.min(ta.scrollHeight, innerHeight * 0.3)}px`;
    } });
    log.addEventListener('submit', (event) => {
        const form = event.target.closest('[data-ask-reply]');
        if (!form)
            return;
        event.preventDefault();
        const text = form.querySelector('textarea').value.trim(), key = askKey(form), ui = askUi.get(key) || {}, act = form.dataset.askReplyAct;
        if (Number.isInteger(ui.choice) && !text)
            answerAsk({ act: 'choose', choice: ui.choice }, key);
        else if (text || ['decline', 'cant'].includes(act))
            answerAsk({ act: act === 'text' && Number.isInteger(ui.choice) ? 'text' : act, text }, key);
        else
            askSet(key, { error: 'Pick an answer or write one first.' });
    });
    log.addEventListener('click', (event) => {
        const more = event.target.closest('[data-more-actions]');
        if (more) {
            const key = more.dataset.moreActions;
            openActions.has(key) ? openActions.delete(key) : openActions.add(key);
            sig = '';
            render();
            return;
        }
        const button = event.target.closest('[data-saved-action]');
        if (!button)
            return;
        const key = button.dataset.savedAction, split = key.lastIndexOf(':'), w = data.items.find((x) => x.id === key.slice(0, split));
        const action = w?.actions?.[Number(key.slice(split + 1))];
        if (action)
            showSavedInformation(button, action);
    });
    let lastHead = null;
    let headKey = null;
    const paintState = () => { const box = $('[data-head-state]', el); if (box)
        box.hidden = true; };
    function head(p, t) {
        lastHead = [p, t];
        paintState();
        $('[data-name]', el).textContent = p.name;
        paintScheduleHeader();
        if (!$('[data-pic] .k-avatar', el))
            $('[data-pic]', el).innerHTML = avatar(p, { gone: p.status === 'retired' });
        $('[data-pic]', el).classList.toggle('live', !!p.working);
        $('[data-meta]', el).textContent = deskOf(p);
        modelControl.update(data.model, p);
        $('[data-model]', el).textContent = '';
        const canStop = p.status !== 'retired' && p.working && t?.status === 'running';
        $('[data-stop]', el).dataset.can = canStop ? '1' : '';
        syncSendKey();
        send.dataset.keys = p.working || waitingQueue().length ? 'chat.queue chat.send-now' : 'chat.send';
        const ro = p.status === 'retired' ? `${first(p)} is retired: this chat is read-only.` : !p.threadId ? `${first(p)} has no thread to write into.` : '';
        form.hidden = !!ro;
        form.classList.toggle('hidden', !!ro);
        $('[data-ro]', el).hidden = !ro;
        $('[data-ro]', el).textContent = ro;
        tell = `Tell ${first(p)}…`;
        ta.placeholder = questionControl.hint() || tell;
    }
    function render() {
        try {
            if (drawChat())
                $('[data-chat-error]', el).hidden = true;
        }
        catch (error) {
            sig = '';
            showChatError(error, true);
        }
    }
    function showChatError(error, renderError = false) {
        if (gone)
            return;
        if (data && drawn && !renderError && ![401, 403].includes(error?.status)) {
            $('[data-chat-error]', el).hidden = true;
            historyFreshness(true);
            follow.stick(false);
            return;
        }
        historyFreshness(false);
        if (renderError)
            console.error(`Company chat ${id} could not render`, error);
        cancelPosition();
        positioning = false;
        renderPending = false;
        sig = '';
        log.classList.remove('ca-log-positioning');
        if (!log.querySelector('[data-id]')) {
            const messages = (data?.items || []).filter(item => item && typeof item.text === 'string');
            log._viewHTML = null;
            log.innerHTML = messages.map((item, index) => `<div class="ca-msg k-message" data-id="fallback:${index}"><div class="${item.kind === 'kaush' ? 'k-bubble-row me' : 'ca-them k-prose'}"><p>${esc(item.text).replace(/\n/g, '<br>')}</p></div></div>`).join('') || '<p class="ca-empty k-muted">The chat hasn’t loaded yet.</p>';
        }
        $('[data-chat-error-text]', el).textContent = renderError ? 'Some chat details couldn’t load. Your messages are still here.' : 'This chat couldn’t load. Try again.';
        $('[data-chat-error]', el).hidden = false;
        follow.stick(false);
    }
    $('[data-chat-retry]', el).addEventListener('click', () => { sig = ''; render(); load(); });
    const forYouKey = $('[data-foryou]', el), forYouHost = $('[data-foryou-host]', el);
    const saidLines = () => [...log.querySelectorAll(':scope > [data-id^="them:"]')].map((n) => n.dataset.id);
    const foldWords = () => { for (const t of log.querySelectorAll('.ca-mine:not(.open) > .ca-mine-text'))
        t.nextElementSibling.hidden = t.scrollHeight <= t.clientHeight + 1; };
    log.addEventListener('click', (e) => {
        const more = e.target.closest('[data-mine-more]');
        if (!more)
            return;
        const box = more.closest('[data-mine]');
        wordsOpen.add(box.dataset.mine);
        box.classList.add('open');
        more.hidden = true;
    });
    let pendingOpen = false, queuedNow = [];
    function drawPending(items = shown) {
        const p = data?.person, rows = [], canStop = $('[data-stop]', el).dataset.can === '1';
        for (const q of queuedNow)
            rows.push({ side: 'agent', glyph: 'clock', kind: `Your message, sends when ${first(p)} is free`, group: 'queued', what: excerpt(String(q.text || '').replace(/^Kaush says:\s*/, '')), many: n => `${n} of your messages`, stop: canStop, spot: 'queue' });
        for (const x of items || []) {
            if (x.kind === 'mail-out' && x.delivery && !['delivered', 'failed'].includes(x.delivery) && !/^jane$/i.test(`${x.to || ''}`) && !/^jane$/i.test(`${x.toId || ''}`))
                rows.push({ side: 'agent', glyph: 'send', kind: 'Not delivered yet', group: `to:${x.toId || x.to}`, what: `To ${x.to}: ${excerpt(x.text)}`, many: n => `To ${x.to}: ${n} messages`, moment: x.id || x.at });
            if (x.kind === 'mail-in' && x.pending && !x.fyi)
                rows.push({ side: 'agent', glyph: 'inbox', kind: `${first(p)} reads it after this turn`, what: `From ${x.from}: ${excerpt(x.title || x.text)}`, moment: x.id || x.at });
        }
        const asked = currentAsk(askLive.get(id)), need = needOf(p);
        if (need ? need.state === 'active' : asked)
            rows.push({ side: 'need', glyph: 'ask', kind: `${first(p)} asks`, what: need?.title || asked?.blocked.question || waitWords(p?.wait?.on) || 'Your answer', key: 'ask' });
        else if (!need && p?.wait?.on && p.wait.wake === 'kaush')
            rows.push({ side: 'need', glyph: 'ask', kind: `${first(p)} is waiting on you`, what: waitWords(p.wait.on) || 'Your answer', key: 'ask' });
        if (p?.wait?.on && p.wait.wake !== 'kaush')
            rows.push({ side: 'agent', glyph: 'clock', kind: `Wakes ${first(p)}`, what: waitWords(p.wait.on) || 'An event', key: 'wake', spot: 'end' });
        for (const x of p?.proposals || [])
            rows.push({ side: 'look', glyph: 'doc', kind: x.updated ? 'Updated proposal' : 'Proposal', what: x.title, href: x.url, version: x.version });
        const key = forYouKeyHtml(rows, { who: first(p), open: pendingOpen, short: phone });
        if (forYouKey._viewHTML !== key)
            slideSize(() => forYouKey.firstElementChild, () => stableHTML(forYouKey, key))?.finished.then(placeForYou, placeForYou);
        const emptied = pendingOpen && !rows.length && forYouHost.childElementCount;
        stableHTML(forYouHost, pendingOpen ? forYouPanelHtml(rows, { who: first(p) }) : '');
        placeForYou();
        if (emptied)
            pendingOpen = false, drawPending(items);
    }
    function placeForYou() {
        const pop = $('.ca-foryou-pop', forYouHost), key = forYouKey.firstElementChild;
        if (!pop || !key || phone)
            return;
        const box = pop.offsetParent?.getBoundingClientRect(), at = key.getBoundingClientRect();
        if (!box)
            return;
        const x = Math.max(8, Math.min(at.left - box.left, box.width - pop.offsetWidth - 8));
        pop.style.setProperty('--pop-x', `${x}px`);
        pop.style.setProperty('--pop-o', `${Math.round(at.left - box.left - x + 24)}px`);
    }
    const forYouOpen = (on) => { if (pendingOpen === on)
        return; pendingOpen = on; drawPending(); };
    onPane('click', (e) => {
        if (e.target.closest('[data-for-you]'))
            return void forYouOpen(!pendingOpen);
        if (!pendingOpen || !e.target.closest('[data-foryou-host]')) {
            if (pendingOpen && !e.target.closest('[data-wait-chip]'))
                forYouOpen(false);
            return;
        }
        if (e.target.closest('[data-foryou-stop]'))
            return void $('[data-stop]', el).click();
        const seen = e.target.closest('[data-proposal-viewed]');
        if (seen) {
            const url = seen.dataset.proposalViewed, version = seen.dataset.proposalVersion;
            return void foldRow(seen.closest('li')).then(() => viewProposal(url, version));
        }
        const go = e.target.closest('.ca-foryou-words[data-proposal-jump]');
        if (go) {
            forYouOpen(false);
            return void jumpToProposal(go.dataset.proposalJump);
        }
        if (e.target.closest('[data-foryou-answer]')) {
            forYouOpen(false);
            return void answerNeed();
        }
        if (e.target.closest('[data-foryou-aside]'))
            return void setAskAside(e.target.closest('li'));
        const moment = e.target.closest('[data-foryou-moment]');
        if (moment) {
            forYouOpen(false);
            return void jumpToMoment(moment.dataset.foryouMoment);
        }
        const spot = e.target.closest('[data-foryou-spot]');
        if (spot) {
            forYouOpen(false);
            return void (spot.dataset.foryouSpot === 'queue' ? jumpToQueue() : jumpToEnd());
        }
    });
    onPane('keydown', (e) => { if (e.key === 'Escape' && pendingOpen) {
        e.stopPropagation();
        forYouOpen(false);
        $('[data-for-you]', el)?.focus();
    } });
    const subfloat = $('[data-subfloat]', el);
    let floatSeen = [], floatDone = 0, floatTimer = 0, floatShown = false;
    function placeSubfloat(items = shown) {
        const all = (items || []).filter((x) => x.kind === 'work').flatMap((x) => x.subagents || []);
        const live = all.filter(stillOut);
        if (!live.length && floatSeen.length && !floatDone) {
            floatDone = Date.now();
            clearTimeout(floatTimer);
            floatTimer = setTimeout(() => { floatDone = 0; floatSeen = []; placeSubfloat(); }, 2000);
        }
        if (live.length) {
            floatSeen = live.map((a) => a.child);
            floatDone = 0;
        }
        const cards = [...log.querySelectorAll(':scope > .ca-slot > .k-subagents')], card = cards.at(-1), box = log.getBoundingClientRect(), at = card?.getBoundingClientRect();
        const away = card && (at.bottom <= box.top + 8 || at.top >= box.bottom - 8);
        const list = live.length ? live : floatDone ? all.filter((a) => floatSeen.includes(a.child)) : [];
        const show = !!(away && list.length);
        if (show) {
            subfloat.dataset.dir = at.bottom <= box.top + 8 ? 'up' : 'down';
            stableHTML(subfloat, `${subagentsHtml(list, { mark: providerMark })}${live.length ? '' : '<i class="ca-subfloat-line" aria-hidden="true"></i>'}`);
        }
        if (show === floatShown)
            return;
        floatShown = show;
        if (show) {
            subfloat.getAnimations().forEach((a) => a.cancel());
            subfloat.hidden = false;
            subfloat.removeAttribute('inert');
            subfloat.style.removeProperty('pointer-events');
            fadeIn(subfloat, 200);
        }
        else
            leave(subfloat, { hide: true });
    }
    subfloat.addEventListener('click', (e) => { e.preventDefault(); [...log.querySelectorAll(':scope > .ca-slot > .k-subagents')].at(-1)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
    log.addEventListener('scroll', () => { placeSubfloat(); if (follow.pinned && readingTurns.size) {
        readingTurns.clear();
        sig = '';
        render();
    } }, { passive: true });
    log.addEventListener('click', (e) => { const go = e.target.closest('[data-agent-jump]'); if (!go)
        return; const row = log.querySelector(`:scope > .ca-slot > .k-subagents [data-subagent="${CSS.escape(go.dataset.agentJump)}"]`); row?.closest('.k-subagents')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
    let liveWorkId = null, jumpNew = 0, saidThen = null;
    const readingTurns = new Set();
    function drawChat() {
        if (!data || opening || gone)
            return;
        if (positioning) {
            renderPending = true;
            return;
        }
        outbox.began(data.person.workingSince);
        const mail = outbox.place(data), held = serverQueue(data);
        let items = dropEchoes([...data.items.map((x) => mail.fresh.has(x) ? { ...x, justDelivered: true } : x), ...mail.inChat]);
        const liveTurn = items.findIndex((x) => x.kind === 'work' && x.active);
        const turn = liveTurn >= 0 ? items.splice(liveTurn, 1) : [];
        const inChat = (x) => x.outbox || x.placed;
        const waits = heldBack;
        const queueRows = [...held.filter((q) => !mail.hide.has(q)).map((q) => ({ ...q, ...(mail.keyed.has(q) ? { key: mail.keyed.get(q) } : {}), act: mail.states.get(q) || (q.native && !q.kept ? 'received' : '') })), ...mail.queued.filter((q) => q.id)];
        const queue = data.queue ? { ...data.queue, items: queueRows } : { items: queueRows };
        const optimistic = mail.queued.filter((q) => !q.id);
        queueControl?.draw(queue, optimistic);
        const pendingQueue = { ...queue, items: [...queueRows, ...optimistic] }, now = Date.now();
        queuedNow = pendingQueue.items;
        const replyStatus = chatReplyStatus(data.person, items, pendingQueue, now);
        clearTimeout(replyTimer);
        const replyDue = chatReplyDue(items, pendingQueue);
        if (pendingQueue.sendAll !== false && replyDue > now)
            replyTimer = setTimeout(() => render(), replyDue - now);
        const sendStatus = $('[data-send-status]', el);
        sendStatus.textContent = replyStatus;
        sendStatus.hidden = !replyStatus;
        planControl.draw(data.taskPlan, { unavailable: data.taskPlanUnavailable, supported: data.taskPlanSupported, threadId: data.person.threadId, name: first(data.person) });
        const mine = items.filter((x) => inChat(x) && onItsWay(x, now)), past = items.filter((x) => inChat(x) && !mine.includes(x));
        items.splice(0, items.length, ...chatOrder(items.filter((x) => !waits(x) && !inChat(x)), past, mine, turn));
        const asking = companyAsks.rows().filter(r => r.effect.person === id).map(r => [r.effect.key, now - r.at > 2000, r.at]);
        const soon = asking.filter(([, late]) => !late).map(([, , at]) => at + 2050 - now);
        if (soon.length && !lateTimer)
            lateTimer = setTimeout(() => { lateTimer = null; if (!gone) {
                sig = '';
                render();
            } }, Math.max(0, Math.min(...soon)));
        items = renderMemo.retain(items);
        const next = JSON.stringify([askLive.get(id) || null, [...askUi], asking.map(([key, late]) => [key, late]), data.questions, data.questionsUnavailable && data.questionsAwaited, data.answer, chatPersonKey(data.person), data.thread?.status, data.pinnedChat]);
        head(data.person, data.thread);
        if (next === sig && items === renderedRows)
            return true;
        if (!sig || next !== renderContext) {
            renderMemo.clear();
            renderContext = next;
        }
        renderedRows = items;
        sig = next;
        const open = new Set([...log.querySelectorAll('details[open]')].filter(d => !d.closest('[data-files-body]')).map((d) => d.dataset.k));
        const focused = log.contains(document.activeElement) ? document.activeElement.closest('details')?.dataset.k : null;
        const anchor = drawn && !follow.pinned ? captureChatView(log, false) : null;
        const box = drawn ? log.getBoundingClientRect() : null;
        if (drawn)
            flight.before();
        const rowsWas = drawn ? visibleChatRows(log, { margin: box.height }).filter(({ node }) => node.dataset.id !== 'work:live' && !node.hasAttribute('data-k-keep')).map(({ node, rect }) => ({ node, rect, top: rect.top, first: node.firstElementChild, last: node.lastElementChild?.className })) : [];
        const trailWas = [...log.querySelectorAll('.k-turn-live .k-agent-trail > li')].map((n) => n.textContent);
        const asksWas = log.querySelectorAll('.k-ask[data-state="open"]').length, thoughtEl = log.querySelector('.k-turn-live > .ca-thought:not(:empty)'), thoughtWas = thoughtEl ? { node: thoughtEl, rect: thoughtEl.getBoundingClientRect() } : null;
        const nowWas = log.querySelector('.k-turn-live .k-agent-label')?.textContent, settleWas = drawn ? settling?.settleFrom(log) : null;
        if (data.person.working)
            askSettle();
        const pillWas = log.querySelector('.k-turn-live .k-agent-now')?.getBoundingClientRect(), tallWas = log.scrollHeight, topWas = log.scrollTop, heldLines = new Set(saidLines());
        startWorkedClocks(workedClock);
        if (liveWorkId && liveWorkId !== turn[0]?.id && !follow.pinned)
            readingTurns.add(liveWorkId);
        liveWorkId = turn[0]?.id || null;
        noteChipMarks(items, data.person);
        const parts = logHtml(items, data.person, data.person.working && data.thread?.status === 'running', readingTurns, renderMemo);
        if (data.earlier)
            parts.unshift(moreHtml());
        const html = parts.join('');
        const pending = drawn ? null : parts;
        const fresh = pending ? [] : stableHTML(log, html, { rows: true, parts });
        const settled = follow.pinned && settleWas && !settleWas.pill.isConnected ? settling.settleRow(settleWas, fresh, box) : null;
        const finish = () => {
            refreshTurnEnds(log, Date.now(), workHoldOf(id));
            questionControl.draw(data.questions || [], data.questionsUnavailable && data.questionsAwaited);
            shown = items;
            foldWords();
            const nth = new Map();
            [...log.querySelectorAll('details')].filter(d => !d.closest('[data-files-body]')).forEach((d) => {
                const slot = d.closest('[data-id]')?.dataset.id || '', n = nth.get(slot) || 0, k = `${slot}:${n}`;
                nth.set(slot, n + 1);
                d.dataset.k = k;
                if (open.has(k))
                    d.open = true;
                if (focused === k)
                    d.querySelector('summary')?.focus({ preventScroll: true });
            });
            placeSubfloat(items);
            drawPending(items);
            paintIndex();
            const saidAll = items.filter((x) => x.kind === 'them'), saidNow = saidAll.reduce((a, x) => Math.max(a, Date.parse(x.at) || 0), 0);
            if (follow.pinned)
                jumpNew = 0;
            else if (saidThen != null)
                jumpNew += saidAll.filter((x) => (Date.parse(x.at) || 0) > saidThen).length;
            saidThen = Math.max(saidThen ?? 0, saidNow);
            const jump = $('[data-bottom]', el), jumpWords = $('[data-new]', el);
            jump.classList.toggle('has-new', jumpNew > 0);
            if (jumpNew) {
                jumpWords.hidden = false;
                jumpWords.textContent = `${jumpNew} new`;
            }
            else
                Promise.allSettled(jump.getAnimations().map((a) => a.finished)).then(() => { if (!jump.classList.contains('has-new')) {
                    jumpWords.hidden = true;
                    jumpWords.textContent = '';
                } });
            for (const d of log.querySelectorAll('details.ca-files[open]'))
                fillChangedFiles(d, items.find(w => `files:${w.id}` === d.dataset.id)?.files);
            if (restoreScroll != null) {
                restoreChatView(log, restoreScroll);
                restoreScroll = null;
            }
            else if (follow.pinned)
                follow.stick(false);
            else if (!follow.busy)
                restoreChatView(log, anchor);
            if (drawn) {
                const stay = rowsWas.find((r) => r.node.isConnected && r.rect.bottom > box.top && !fresh.includes(r.node));
                const above = stay ? stay.node.getBoundingClientRect().top - stay.top + log.scrollTop - topWas : 0;
                const lost = tallWas - log.scrollHeight + above;
                const here = (r) => r.node.isConnected && !fresh.includes(r.node);
                if (follow.pinned) {
                    const pillNow = log.querySelector('.k-turn-live > .k-agent-now'), thoughtNow = log.querySelector('.k-turn-live > .ca-thought:not(:empty)');
                    const slot = pillNow?.closest('[data-id="work:live"]');
                    const pillTop = pillNow?.getBoundingClientRect().top, headBy = pillWas && pillNow ? pillWas.top - pillTop : 0;
                    const rows = rowsWas.filter(here).map((r) => ({ ...r, over: pillWas && pillNow && r.top > pillWas.top && r.node.getBoundingClientRect().top < pillTop }));
                    const all = slot ? [...rows, { node: slot, dy: headBy }] : rows, riding = slot ? [] : fresh.filter((n) => n !== settled), pill = settled ? [{ node: settled, dy: settling.settleBy(settled, settleWas) }] : [];
                    const answered = log.querySelectorAll('.k-ask[data-state="open"]').length < asksWas;
                    if (answered || fresh.length && lost < -1) {
                        chatPush(all, riding, chatMoment(fresh, { live: !!slot, answered }));
                        chatRide(pill);
                    }
                    else
                        chatRide([...all, ...pill], riding);
                    if (settled)
                        settling.chatSettle(settled, settleWas);
                    chatOpen(thoughtNow, -lost - headBy);
                }
                for (const was of rowsWas) {
                    const n = was.node;
                    if (!n.isConnected)
                        continue;
                    if (n.firstElementChild !== was.first)
                        fadeIn(n.firstElementChild);
                    else if (n.lastElementChild?.className !== was.last)
                        fadeIn(n.lastElementChild);
                }
                const now = log.querySelector('.k-turn-live .k-agent-label');
                if (now && nowWas != null && now.textContent !== nowWas)
                    fadeIn(now);
                const trailNow = [...log.querySelectorAll('.k-turn-live .k-agent-trail > li')], trailGrew = trailNow.length > trailWas.length;
                for (const [i, line] of trailNow.entries()) {
                    if (line.textContent === trailWas[i] || trailGrew && line.textContent === trailWas[i - 1])
                        continue;
                    if (i)
                        fadeIn(line);
                    else
                        chatEject(line);
                }
                settleWidth(log.querySelector('.k-turn-live .k-agent-now'), pillWas);
                fadeGone(log, rowsWas);
                if (thoughtWas && !thoughtWas.node.isConnected && follow.pinned) {
                    fadeGone(log, [thoughtWas], THOUGHT_OUT_MS);
                    log.querySelector('.k-turn-live > .ca-thought:not(:empty)')?.style.setProperty('--ca-thought-wait', `${THOUGHT_OUT_MS - 40}ms`);
                }
                for (const line of saidLines())
                    heldLines.delete(line);
                for (const line of heldLines)
                    if (!items.some((x) => x.kind === 'them' && String(x.at) === line.slice(5, 29)))
                        globalThis.kaushosSpeed?.event('chat-line-gone', id);
            }
            if (drawn) {
                if (log.querySelector(':scope > [data-id="work:live"]'))
                    chatHold(fresh);
                else
                    fadeIn(fresh.filter((n) => n !== settled));
            }
            else if (openingPainted)
                appear(log);
            if (log.querySelector(':scope > [data-id="work:live"]'))
                steady.drawn();
            drawn = true;
            reading();
        };
        if (!drawn) {
            const staged = document.createDocumentFragment();
            positioning = true;
            log.classList.add('ca-log-positioning');
            const positioned = () => {
                positioning = false;
                if (gone)
                    return;
                try {
                    finish();
                    log.classList.remove('ca-log-positioning');
                    watchEarlier();
                    if (renderPending) {
                        renderPending = false;
                        render();
                    }
                }
                catch (error) {
                    sig = '';
                    showChatError(error, true);
                }
            };
            const scheduleFill = () => { const task = setTimeout(fill, 0); cancelPosition = () => clearTimeout(task); };
            const fill = () => {
                if (gone)
                    return;
                try {
                    let batch = '', groups = 0;
                    while (pending.length && groups < 5 && (!batch || batch.length + pending[0].length <= 48000)) {
                        batch += pending.shift();
                        groups++;
                    }
                    const fragment = htmlFragment(batch, { rows: true });
                    fresh.push(...fragment.children);
                    staged.append(fragment);
                    if (pending.length)
                        scheduleFill();
                    else {
                        log.replaceChildren(staged);
                        log._viewHTML = html;
                        positioned();
                    }
                }
                catch (error) {
                    showChatError(error, true);
                }
            };
            scheduleFill();
        }
        else
            finish();
        return true;
    }
    let shown = [], pinChatBusy = false, pinVersion = 0;
    function paintChatPin() {
        const button = profileTarget?.querySelector('[data-cp-pinchat]');
        if (!button)
            return;
        button.setAttribute('aria-pressed', String(!!data?.pinnedChat));
        button.setAttribute('aria-label', data?.pinnedChat ? 'Unpin chat' : 'Pin chat');
        const word = button.querySelector('span');
        if (word)
            word.textContent = data?.pinnedChat ? 'Pinned' : 'Pin';
        button.disabled = !data || pinChatBusy;
    }
    async function toggleChatPin() {
        if (!data || pinChatBusy)
            return;
        const on = !data.pinnedChat;
        const version = ++pinVersion;
        pinChatBusy = true;
        data.pinnedChat = on;
        paintChatPin();
        render();
        try {
            const sent = companyTap('/api/company/pins/chat', { id, on }, { kind: 'pin', id, on });
            queueMicrotask(() => { if (version === pinVersion) {
                pinChatBusy = false;
                paintChatPin();
            } });
            await sent;
            loadPeople();
        }
        catch (err) {
            if (version === pinVersion) {
                data.pinnedChat = !on;
                render();
            }
            if (!err.companyTapRefusal)
                toast(err.status === 403 ? 'Only Kaush can pin.' : err.message);
        }
        finally {
            if (version === pinVersion)
                pinChatBusy = false;
            paintChatPin();
        }
    }
    log.addEventListener('click', (e) => {
        const again = e.target.closest('[data-outbox-retry]'), gone_ = e.target.closest('[data-outbox-delete]');
        if (again) {
            outbox.retry(again.dataset.outboxRetry);
            return;
        }
        if (gone_) {
            outbox.remove(gone_.dataset.outboxDelete);
            return;
        }
        const act = e.target.closest('button[data-act="copy"]');
        const msg = e.target.closest('.ca-msg, .ca-slot[data-m]');
        if (act && msg) {
            const it = shown[Number(msg.dataset.m)];
            if (it)
                copyText(splitFiles(withoutNext(withoutAsk(it.text))).text);
        }
    });
    let loading = null, again = false, behindKey = '', shownPath = '';
    const sharedPerson = () => cache.stale ? null : cache.people?.find((x) => x.id === id);
    function behind(r) {
        const row = sharedPerson(), key = chatPersonKey(row);
        if (key === behindKey || !chatNeedsRefresh(r, row))
            return false;
        behindKey = key;
        rewatch(`/api/company/people/${id}/chat?limit=${limit}`);
        return true;
    }
    function followPeople() {
        if (gone || !data)
            return;
        const previous = data;
        data = chatWithPerson(data, sharedPerson());
        if (data !== previous) {
            chatSeen.set(id, data);
            render();
        }
        if (behind(previous))
            load();
    }
    function load(opts = {}) {
        readTickets(() => { if (!gone && data)
            drawChat(); });
        if (loading && !opts.prepend) {
            again = true;
            return loading;
        }
        const run = fetchChat(opts).finally(() => {
            if (loading === run)
                loading = null;
            if (again && !gone && !loading) {
                again = false;
                load();
            }
        });
        return (loading = run);
    }
    let loadVersion = 0;
    const THOUGHT_OUT_MS = 140;
    function backToLatest() {
        if (!data || !follow.pinned || limit <= CHAT_ROWS_HELD)
            return;
        rewatch(`/api/company/people/${id}/chat?limit=${limit}`);
        limit = CHAT_ROWS;
        sig = '';
        const from = turnStart(data.items, data.items.length - CHAT_ROWS);
        data = { ...data, items: data.items.slice(from), earlier: (data.earlier || 0) + from };
    }
    async function fetchChat({ prepend = false } = {}) {
        const version = ++loadVersion;
        if (!prepend)
            backToLatest();
        try {
            const readPath = `/api/company/people/${id}/chat?limit=${limit}`;
            if (shownPath && shownPath !== readPath)
                rewatch(shownPath);
            shownPath = readPath;
            const r = await api('GET', readPath, undefined, { timeoutMs: 15000 });
            const checked = (await savedRead(readPath))?.checked || Date.now();
            if (gone || version !== loadVersion)
                return;
            if (!historyFailed || checked > (chatReadAt.get(id) || 0))
                historyFreshness(false);
            chatReadAt.set(id, checked);
            if (!r.partial)
                acceptChatProposals(r.person);
            data = chatWithPerson(chatKeep(data, r), sharedPerson());
            chatSeen.set(id, data);
            if (!r.partial && Array.isArray(r.asks))
                askLive.set(id, r.asks);
            outbox.settle(r);
            if (behind(r))
                again = true;
            if (prepend) {
                follow.pinned = false;
                keepPrepend(log, render);
            }
            else
                render();
            if (globalThis.companyDemoLocation.hash === '#answer' && data.answer) {
                history.replaceState(null, '', globalThis.companyDemoLocation.pathname + globalThis.companyDemoLocation.search);
                await jumpToAnswer();
            }
            else if (globalThis.companyDemoLocation.hash === '#proposal') {
                history.replaceState(null, '', globalThis.companyDemoLocation.pathname + globalThis.companyDemoLocation.search);
                await jumpToProposal();
            }
            return true;
        }
        catch (e) {
            if (!gone)
                showChatError(e);
            return false;
        }
    }
    let stopEarlier = () => { };
    const watchEarlier = () => { stopEarlier(); stopEarlier = chatMore(log, () => { limit += 50; sig = ''; return load({ prepend: true }); }); };
    let growAnimation = null;
    const grow = () => {
        if (gone)
            return;
        if (queueControl?.editing() && questionControl.taking())
            questionControl.fold();
        const answering = questionControl.taking();
        if (answering)
            questionControl.typed(ta.value);
        else {
            saved.text = ta.value;
            if (saved.queueEdit)
                saved.queueEdit.text = ta.value;
            saveChatDraft(draftKey, saved.queueEdit?.draft.text ?? saved.text, saved.queueEdit?.draft.staged ?? saved.staged, saved.queueEdit ? { queueEdit: saved.queueEdit } : {});
        }
        const tallWas = ta.offsetHeight;
        growAnimation?.cancel();
        ta.style.height = 'auto';
        const tall = Math.min(ta.scrollHeight, 160);
        ta.style.height = `${tall}px`;
        if (tallWas && Math.abs(tall - tallWas) > 2 && !reducedMotion())
            growAnimation = ta.animate([{ height: `${tallWas}px` }, { height: `${tall}px` }], { duration: 180, easing: 'ease-out' });
        ta.readOnly = saved.saving || questionControl.locked();
        $('[data-attach]', el).disabled = saved.saving;
        send.disabled = saved.saving || (answering ? !questionControl.ready() : !ta.value.trim() && !staged.some((f) => f.path || f.busy));
        syncSendKey();
    };
    growBox = grow;
    ta.addEventListener('input', grow);
    const staged = saved.staged;
    const stopDraft = onChatDrafts((key, remote) => {
        if (!remote || key !== draftKey || saved.saving)
            return;
        if (!questionControl.taking())
            ta.value = saved.queueEdit?.text ?? saved.text;
        drawTray();
        grow();
        queueControl?.draw();
    });
    const tray = $('[data-tray]', el);
    let answering = null;
    $('[data-answering]', el).addEventListener('click', (e) => { if (e.target.closest('[data-answering-x]')) {
        answering = null;
        paintAnswering();
        ta.focus({ preventScroll: true });
    } });
    const fileInput = $('[data-file]', el);
    const chatEl = $('.ca-chat', el);
    function drawTray() {
        if (gone)
            return;
        tray.setAttribute('data-view-group', '');
        if (staged.length)
            tray.removeAttribute('data-sent');
        if (staged.length)
            tray.innerHTML = staged.map((f, i) => `<div class="ca-stage${f.busy ? ' busy' : ''}${f.error ? ' bad' : ''}">${f.image && f.preview ? `<img data-view tabindex="0" role="button" src="${f.preview}" alt="${esc(f.label)}">` : `<span class="ca-stage-doc">${ICONS.doc}</span>`}
      <span class="ca-stage-name">${esc(f.label)}<small role="status">${f.error ? esc(f.error) : f.busy ? esc(f.progress || 'Uploading…') : `${kb(f.size)} · deletes 30 min after receipt`}</small></span>
      <button class="ca-stage-x" type="button" data-hit44 data-unstage="${i}" aria-label="Remove ${esc(f.label)}">${ICONS.close}</button></div>`).join('');
        fold(tray, !!staged.length);
        grow();
    }
    queueControl = mountQueue({ root: $('[data-queue]', el), strip: $('[data-queue-edit-strip]', el), form, ta, personId: id, saved,
        getThread: () => data?.person.threadId, getQueue: () => ({ ...data?.queue, items: waitingQueue() }), refresh: () => { sig = ''; return load(); }, grow, adopt: (item) => outbox.adopt(item), accepted: (qid, r) => outbox.accepted(qid, r), forget: (qid) => outbox.forget(qid), promote: (eventId) => outbox.promote(eventId), mine: (eventId) => outbox.mine(eventId), held: () => data ? serverQueue(data) : [], getStaged: () => staged, drawAttachments: drawTray,
        why: (queue) => { const reason = queue?.items?.find((i) => i.reason)?.reason; return reason ? WHY[reason]?.(first(data.person)) || 'Waiting to deliver' : data?.person.working ? `until ${first(data.person)}’s turn ends` : ''; } });
    async function addFiles(list) {
        if (!data?.person.threadId)
            return;
        await attachToPerson(id, [...list]);
    }
    tray.addEventListener('click', (e) => {
        if (saved.saving)
            return;
        const x = e.target.closest('[data-unstage]');
        if (!x)
            return;
        const [f] = staged.splice(Number(x.dataset.unstage), 1);
        if (f?.preview)
            URL.revokeObjectURL(f.preview);
        drawTray();
    });
    $('[data-attach]', el).addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
        addFiles(fileInput.files);
        fileInput.value = '';
    });
    ta.addEventListener('paste', (e) => {
        const files = [...(e.clipboardData?.files || [])];
        if (!files.length)
            return;
        e.preventDefault();
        addFiles(files);
    });
    let dragDepth = 0;
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    chatEl.addEventListener('dragenter', (e) => hasFiles(e) && (dragDepth++, chatEl.classList.add('dropping')));
    chatEl.addEventListener('dragover', (e) => hasFiles(e) && e.preventDefault());
    chatEl.addEventListener('dragleave', (e) => hasFiles(e) && --dragDepth <= 0 && ((dragDepth = 0), chatEl.classList.remove('dropping')));
    chatEl.addEventListener('drop', (e) => {
        if (!hasFiles(e))
            return;
        e.preventDefault();
        dragDepth = 0;
        chatEl.classList.remove('dropping');
        addFiles(e.dataTransfer.files);
    });
    let forceNext = false;
    ta.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.altKey || isPhone())
            return;
        e.preventDefault();
        forceNext = matches(e, 'mod+enter');
        form.requestSubmit();
    });
    const stopRecall = promptRecall(ta, () => (data?.items || []).filter(i => i.kind === 'kaush').map(i => splitFiles(i.text).text), () => staged.length > 0);
    const stopView = trackChatView(draftKey, log, follow, () => ({ limit }));
    const cancelOpen = afterPaint(({ painted }) => {
        if (gone)
            return;
        openingPainted = painted;
        opening = false;
        edgeFade(tray);
        edgeFade(ta, { axis: 'y' });
        drawTray();
        render();
    });
    saved.changed = () => {
        if (gone)
            return;
        ta.value = questionControl.taking() ? questionControl.text() : saved.queueEdit?.text ?? saved.text;
        drawTray();
        sig = '';
        render();
    };
    if (saved.selection)
        ta.setSelectionRange(...saved.selection);
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const now = forceNext;
        forceNext = false;
        if (questionControl.taking()) {
            questionControl.submit();
            return;
        }
        if (queueControl.editing()) {
            queueControl.saveEdit();
            return;
        }
        const typed = ta.value;
        const sent = staged.filter((f) => f.path), uploading = staged.filter((f) => f.busy);
        const text = [typed, ...sent.map((f) => `[file: ${f.path}]`)].filter(Boolean).join('\n');
        if (!text.trim() && !uploading.length || !data?.person.threadId)
            return;
        const kbTest = /^\/kb (new|old)$/.exec(typed.trim());
        if (kbTest) {
            setKeyboardTest(kbTest[1]);
            ta.value = '';
            saved.text = '';
            saveChatDraft(draftKey, '', []);
            grow();
            return void toast(`Keyboard: ${keyboardTest()}`);
        }
        if (answering?.questionId && typed.trim() && !staged.length) {
            const { id: askId, questionId } = answering;
            answering = null;
            paintAnswering();
            saved.text = '';
            ta.value = '';
            grow();
            if (keepAnswer(askId, { questionId, act: 'text', text: typed }, typed))
                return;
            keepDraftUntilSent(draftKey, typed, () => api('POST', `/api/inbox/${askId}/act`, { action: 'reply', questionId, act: 'text', text: typed }), { typedSince: () => !!saved.text }).then(() => { refreshAsk(true); load(); loadPeople(); }).catch((err) => { saved.text = typed; ta.value = typed; grow(); toast(err.message, { tone: 'bad' }); });
            return;
        }
        flight.sent();
        const sentNow = outbox.add({ text, eventId: `queue:${chatMessageId()}`, direct: !(data.queue?.held || data.person.working || waitingQueue().length), files: uploading });
        const answered = needOf(data.person);
        if (answered?.state === 'active' && answered.questionId) {
            asideNow.add(`${answered.id}:${answered.questionId}`);
            drawPending();
            loadPeople();
        }
        if (now && !sentNow.direct)
            queueControl.sendNow(`o:${sentNow.eventId}`);
        saved.text = '';
        tray.toggleAttribute('data-sent', staged.length > 0);
        for (const f of staged)
            if (f.path && f.image && f.preview)
                sentCopies.set(f.path, f.preview);
        staged.length = 0;
        saveChatDraft(draftKey, '', []);
        ta.value = '';
        drawTray();
        if (answering) {
            answering = null;
            paintAnswering();
        }
        follow.toBottom();
    });
    $('[data-stop]', el).addEventListener('click', async () => {
        const p = data?.person;
        if (!p?.threadId || !await confirmSheet(`Stop ${p.name}?`, { detail: 'Their thread stays; you can pick it up in T3.', yes: 'Stop', tone: 'bad' }))
            return;
        const live = data.items?.findLast?.(x => x.kind === 'work' && x.active), said = live?.waitReason;
        if (live) {
            live.waitReason = 'Stopping';
            sig = '';
            render();
        }
        try {
            const sent = companyTap(`/api/company/threads/${p.threadId}/stop`, {}, { kind: 'stop', id, thread: p.threadId });
            data = companyTaps.project(`/api/company/people/${id}/chat`, data);
            sig = '';
            render();
            await sent;
            sig = '';
            load();
        }
        catch (err) {
            if (live) {
                live.waitReason = said;
                sig = '';
                render();
            }
            if (!err.companyTapRefusal)
                toast(err.status === 403 ? 'Only Kaush can stop them.' : err.message);
            load();
        }
    });
    onPane('toggle', (e) => {
        const d = e.target;
        if (d.matches?.('details.ca-files[open]'))
            fillChangedFiles(d, shown.find(w => `files:${w.id}` === d.dataset.id)?.files);
        if (d.matches?.('details.k-subagents[data-agents]'))
            d.open ? openAgents.add(d.dataset.agents) : openAgents.delete(d.dataset.agents);
    }, true);
    let sub = null;
    const POP_KEY = 'kaushos.subpop';
    const popped = () => !phone && localStorage.getItem(POP_KEY) === 'pop';
    function placeSub() {
        if (phone)
            return;
        const on = !!sub && popped();
        $('[data-sub]', el).classList.toggle('k-subpop', on);
        $('[data-subscrim]', el).hidden = !on;
    }
    function closeSubagent(now = false) {
        if (!sub)
            return;
        const was = sub;
        sub = null;
        if (was.child === 'index') {
            $('[data-chat-index]', el)?.setAttribute('aria-expanded', 'false');
            delete $('[data-sub]', el)?.dataset.index;
        }
        clearTimeout(was.timer);
        was.questions?.dispose();
        if (phone)
            return void (now || was.close?.());
        const scrim = $('[data-subscrim]', el);
        if (now)
            scrim.hidden = true;
        else if (!scrim.hidden)
            leave(scrim, { hide: true });
        if (now)
            was.target.hidden = true;
        else
            leave(was.target, { y: '6px', hide: true });
    }
    async function drawSubagent(me) {
        try {
            const d = await api('GET', `/api/company/people/${id}/subagents/${encodeURIComponent(me.child)}`);
            if (gone || sub !== me)
                return;
            const html = subagentChatHtml(d, { parent: first(data.person), mark: providerMark, md, turnHtml, popped: phone ? null : popped() });
            const questionFocus = me.target.querySelector('[data-questions]')?.contains(document.activeElement) ? document.activeElement : null;
            if (html !== me.html) {
                const was = me.target.querySelector('[data-subchat-log]'), scroller = phone ? me.target : was;
                const opened = new Set([...(was?.querySelectorAll('details[open]') || [])].map((x, i) => x.dataset.k ?? i));
                const atEnd = scroller && scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 40, top = scroller?.scrollTop;
                const keep = me.target.contains(document.activeElement) ? ['data-subchat-pop', 'data-subchat-close'].find((a) => document.activeElement.hasAttribute(a)) : null;
                me.target.innerHTML = `<div class="k-subchat">${html}</div>`;
                if (keep)
                    me.target.querySelector(`[${keep}]`)?.focus({ preventScroll: true });
                const log = me.target.querySelector('[data-subchat-log]'), now = phone ? me.target : log;
                log.querySelectorAll('details').forEach((x, i) => { x.dataset.k = String(i); if (opened.has(String(i)))
                    x.open = true; });
                if (me.html == null)
                    now.scrollTop = d.subagent.state === 'working' ? now.scrollHeight : 0;
                else
                    now.scrollTop = atEnd ? now.scrollHeight : top;
                me.html = html;
            }
            const questionLog = me.target.querySelector('[data-subchat-log]');
            me.questions ||= mountQuestions(questionLog, { key: `${draftKey}:sub:${me.child}`,
                send: (request, answers) => api('POST', `/api/company/people/${id}/questions/${encodeURIComponent(request.id)}/answer`, { threadId: request.threadId, answers }),
                changed: () => { clearTimeout(me.timer); if (!gone && sub === me)
                    drawSubagent(me); load(); },
            });
            me.questions.moveTo(questionLog);
            me.questions.draw(d.questions || [], d.questionsUnavailable && d.subagent?.state === 'waiting');
            questionFocus?.isConnected && questionFocus.focus({ preventScroll: true });
            if (['working', 'waiting', 'queued'].includes(d.subagent.state))
                me.timer = setTimeout(() => document.visibilityState === 'visible' ? drawSubagent(me) : (me.timer = setTimeout(() => drawSubagent(me), 4000)), 4000);
        }
        catch (err) {
            if (gone || sub !== me)
                return;
            me.target.innerHTML = `<div class="k-subchat"><header class="k-subchat-head"><span class="k-subchat-who"><b>Subagent</b></span><button class="k-icon-btn" type="button" data-subchat-close aria-label="Close">${ICONS.close}</button></header><p class="ca-empty k-muted">${esc(err.status === 404 ? 'That subagent isn’t in this chat.' : 'Its chat couldn’t load. Try again in a moment.')}</p></div>`;
        }
    }
    async function openReader(rel) {
        const child = `file:${rel}`;
        if (sub?.child === child)
            return;
        closeSubagent(true);
        const me = { child }, name = rel.split('/').pop();
        sub = me;
        const skeleton = `<div class="k-subchat">${CHAT_SKEL}</div>`;
        if (phone) {
            const s = openSheet({ title: '', detents: [0.94], html: skeleton, onClose: () => { if (sub === me)
                    sub = null; } });
            Object.assign(me, { target: s.body, close: s.close });
            s.body.classList.add('ca-subsheet');
        }
        else {
            const panel = $('[data-sub]', el), prof = $('[data-prof]', el);
            if (!prof.hidden)
                prof.hidden = true;
            panel.dataset.reading = '';
            panel.innerHTML = skeleton;
            panel.hidden = false;
            me.target = panel;
            placeSub();
            enterPane(panel);
        }
        try {
            const d = await api('GET', `/api/system/file?p=${encodeURIComponent(rel)}`);
            if (gone || sub !== me)
                return;
            me.target.innerHTML = readerHtml({ name, path: rel, html: md(d.text), when: `edited ${fmtDay(d.modified)}` }, ICONS.close);
        }
        catch {
            if (gone || sub !== me)
                return;
            me.target.innerHTML = readerHtml({ name, path: rel, gone: true }, ICONS.close);
        }
    }
    let indexFilter = 'all', indexDrawn = '';
    const indexKey = () => $('[data-chat-index]', el);
    const indexItems = () => (data?.items || []).filter((x) => x.kind === 'them' && x.text);
    function paintIndex() {
        if (sub?.child !== 'index' || !sub.target)
            return;
        const entries = indexEntries(indexItems(), (x) => chipify(chatMarkdown(withoutNext(x.ask ? withoutAsk(x.text) : x.text), `${id}:${x.id || x.at}`), chipOptions(x, data.person)));
        const html = indexHtml(entries, { filter: indexFilter, closeIcon: ICONS.close, earlier: !!data?.earlier });
        if (html === indexDrawn)
            return;
        indexDrawn = html;
        sub.target.innerHTML = html;
    }
    function openIndex() {
        if (sub?.child === 'index')
            return void closeSubagent();
        closeSubagent(true);
        const me = { child: 'index' };
        sub = me;
        indexDrawn = '';
        if (phone) {
            const s = openSheet({ title: '', detents: [0.6, 0.94], html: '', onClose: () => { if (sub === me)
                    sub = null; indexKey()?.setAttribute('aria-expanded', 'false'); } });
            Object.assign(me, { target: s.body, close: s.close });
            s.body.classList.add('ca-subsheet');
        }
        else {
            const panel = $('[data-sub]', el), prof = $('[data-prof]', el);
            if (!prof.hidden)
                prof.hidden = true;
            panel.dataset.reading = '';
            panel.dataset.index = '';
            panel.hidden = false;
            me.target = panel;
            placeSub();
            enterPane(panel);
        }
        indexKey()?.setAttribute('aria-expanded', 'true');
        paintIndex();
    }
    function landOn(node) {
        for (let fold = node.parentElement?.closest('details'); fold; fold = fold.parentElement?.closest('details'))
            fold.open = true;
        if (phone)
            closeSubagent();
        follow.pinned = false;
        const box = log.getBoundingClientRect(), r = node.getBoundingClientRect();
        glideTo(log, Math.max(0, log.scrollTop + r.top - box.top - Math.max(0, (log.clientHeight - r.height) / 2)));
        node.removeAttribute('data-flash');
        void node.offsetWidth;
        node.setAttribute('data-flash', '');
    }
    async function findBack(find) {
        let node = find();
        for (let tries = 0; !node && data?.earlier && tries < 6 && !gone; tries++) {
            limit += olderBy(tries);
            sig = '';
            if (!await load({ prepend: true }))
                await loading;
            node = find();
        }
        return gone ? null : node;
    }
    const endOfTurn = () => [...log.querySelectorAll('.k-turn-end:not([data-proposal])')].pop() || [...log.querySelectorAll('[data-m]')].pop();
    function jumpToEnd() {
        const node = endOfTurn();
        if (node)
            landOn(node);
    }
    async function jumpToAsk() {
        const ask = currentAsk(askLive.get(id)), words = ask?.blocked?.question;
        const card = await (ask ? findBack(() => { const all = [...log.querySelectorAll('[data-ask]')]; return all.find((n) => n.dataset.askId === ask.id) || (words ? all.findLast((n) => n.textContent.includes(words)) : null); }) : null);
        if (gone)
            return;
        if (!card)
            return false;
        landOn(card);
        card.querySelector('button,textarea')?.focus({ preventScroll: true });
        return true;
    }
    async function answerNeed() {
        if (await jumpToAsk())
            return;
        const asked = currentAsk(askLive.get(id)), p = data?.person, need = needOf(p);
        answering = { title: need?.title || asked?.blocked?.question || waitWords(p?.wait?.on) || 'Your answer', id: need?.id || asked?.id || '', questionId: need?.questionId || asked?.blocked?.questionId || '' };
        paintAnswering();
        follow.toBottom();
        ta.focus({ preventScroll: true });
    }
    async function setAskAside(row, undo = null) {
        const need = data?.person?.need;
        if (!need?.questionId)
            return;
        const key = `${need.id}:${need.questionId}`, back = () => { asideNow.delete(key); drawPending(); loadPeople(); };
        if (undo)
            asideNow.delete(key);
        else {
            await foldRow(row);
            asideNow.add(key);
        }
        drawPending();
        loadPeople();
        try {
            const r = await api('POST', `/api/inbox/${need.id}/act`, { action: undo ? 'reopen' : 'set-aside', questionId: need.questionId, actionId: crypto.randomUUID(), ...(undo?.revision ? { revision: undo.revision } : {}) });
            if (r?.outcome === 'changed') {
                asideNow.delete(key);
                toast('This ask changed.');
                sig = '';
                await load();
                drawPending();
                return;
            }
            if (r?.outcome === 'answered' || r?.outcome === 'gone') {
                toast(r.outcome === 'answered' ? 'You already answered this.' : 'This no longer needs you.');
                loadPeople();
                return;
            }
            if (r?.undo)
                toast('Set aside. Nothing was approved.', { label: 'Undo', run: () => setAskAside(null, r.undo) });
        }
        catch (err) {
            if (!undo)
                back();
            toast(err.status === 409 ? err.message : undo ? 'That could not be undone. Try again.' : 'That could not be set aside, so it is back in your list.', { tone: 'bad' });
        }
    }
    function paintAnswering() {
        const box = $('[data-answering]', el);
        box.hidden = !answering;
        box.innerHTML = answering ? `<span>Answering: ${esc(clip(answering.title, 48))}</span><button type="button" class="ca-answering-x" data-answering-x aria-label="Stop answering">${ICONS.close}</button>` : '';
    }
    function jumpToQueue() {
        follow.toBottom();
        const node = $('[data-queue]', el);
        node.removeAttribute('data-flash');
        void node.offsetWidth;
        node.setAttribute('data-flash', '');
    }
    async function jumpToMoment(itemId) {
        const item = data?.items?.find((x) => (x.id || x.at) === itemId);
        if (/^mail/.test(item?.kind || '')) {
            const mail = await findBack(() => log.querySelector(`[data-mail="${CSS.escape(itemId)}"]`));
            if (gone)
                return;
            if (mail) {
                mail.open = true;
                return void landOn(mail);
            }
        }
        const when = Date.parse(data?.items?.find((x) => x.id === itemId)?.at) || 0;
        const at = Math.max(shown.findIndex((x) => x.id === itemId), shown.findLastIndex((x) => (Date.parse(x.at) || 0) <= when));
        let node = null;
        for (let i = at; i >= 0 && !node; i--)
            node = log.querySelector(`[data-m="${i}"]`);
        node ||= log.querySelector('[data-m]');
        if (!node)
            return void toast('That moment is further up the chat.');
        landOn(node);
    }
    onPane('click', async (e) => {
        if (e.target.closest('[data-chat-index]'))
            return void openIndex();
        const shelf = e.target.closest('[data-index-filter]');
        if (shelf) {
            indexFilter = shelf.dataset.indexFilter;
            return void paintIndex();
        }
        const moment = e.target.closest('[data-index-jump]');
        if (moment)
            return void jumpToMoment(moment.dataset.indexJump);
        if (e.target.closest('[data-index-earlier]') && data?.earlier) {
            limit += olderBy(1);
            sig = '';
            await load({ prepend: true });
            return void paintIndex();
        }
        const read = e.target.closest('[data-read]');
        if (read)
            return void openReader(read.dataset.read);
        if (e.target.closest('[data-wait-chip]'))
            return void forYouOpen(true);
        const mail = e.target.closest('[data-mail-chip]');
        if (!mail)
            return;
        const row = [...log.querySelectorAll('details[data-mail]')].find(d => d.dataset.mail === mail.dataset.mailChip);
        if (!row)
            return void toast('That mail is further up the chat.');
        row.open = true;
        row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
    function openSubagent(child) {
        if (!child || sub?.child === child)
            return;
        closeSubagent(true);
        const me = { child };
        sub = me;
        const skeleton = `<div class="k-subchat">${CHAT_SKEL}</div>`;
        if (phone) {
            const s = openSheet({ title: '', detents: [0.94], html: skeleton, onClose: () => { if (sub === me) {
                    clearTimeout(me.timer);
                    sub = null;
                } } });
            Object.assign(me, { target: s.body, close: s.close });
            s.body.classList.add('ca-subsheet');
        }
        else {
            const panel = $('[data-sub]', el), prof = $('[data-prof]', el);
            if (!prof.hidden)
                prof.hidden = true;
            delete panel.dataset.reading;
            delete panel.dataset.index;
            panel.innerHTML = skeleton;
            panel.hidden = false;
            me.target = panel;
            placeSub();
            enterPane(panel);
        }
        drawSubagent(me);
    }
    onPane('click', (e) => {
        if (e.target.closest('[data-subchat-close], [data-subscrim]'))
            return closeSubagent();
        if (e.target.closest('[data-subchat-pop]') && sub) {
            localStorage.setItem(POP_KEY, popped() ? 'side' : 'pop');
            placeSub();
            enterPane(sub.target);
            clearTimeout(sub.timer);
            return void drawSubagent(sub);
        }
        const row = e.target.closest('[data-subagent]');
        if (row && !row.closest('.ph-sheet-body'))
            openSubagent(row.dataset.subagent);
    });
    document.addEventListener('click', function subSheetClose(e) {
        if (gone)
            return document.removeEventListener('click', subSheetClose);
        if (phone && sub && e.target.closest('.ca-subsheet [data-subchat-close]'))
            closeSubagent();
    });
    const onSubKey = (e) => { if (e.key === 'Escape' && sub && !phone && !e.defaultPrevented) {
        e.preventDefault();
        closeSubagent();
    } };
    document.addEventListener('keydown', onSubKey);
    let closeProfile = null, profileTarget = null;
    let schedules = null, schedulesError = false, schedulesAt = 0, schedulesPending = null;
    function paintScheduleHeader() {
        const n = schedulesError ? 0 : schedules?.items?.length || 0, who = $('[data-who]', el);
        $('[data-schedule-mark]', el).hidden = !n;
        $('[data-schedule-count]', el).textContent = String(n);
        who.setAttribute('aria-label', `Open ${data?.person?.name || known?.name || 'agent'}’s agent panel${n ? `, ${n} ${n === 1 ? 'schedule' : 'schedules'}` : ''}`);
    }
    function paintSchedules() {
        paintScheduleHeader();
        const box = profileTarget?.isConnected && profileTarget.querySelector('[data-cp-schedules]');
        if (box)
            box._viewHTML = undefined;
        if (box)
            stableHTML(box, schedulesHtml(schedules, { error: schedulesError }));
    }
    async function loadSchedules(force = false) {
        if (schedulesPending)
            return schedulesPending;
        if (!force && Date.now() - schedulesAt < 30000)
            return;
        schedulesAt = Date.now();
        schedulesPending = (async () => {
            try {
                const reading = await api('GET', `/api/company/people/${id}/schedules`, undefined, { fresh: true });
                if (!Array.isArray(reading?.items))
                    throw Error('Schedules unavailable');
                if (!gone) {
                    schedules = reading;
                    schedulesError = false;
                }
            }
            catch {
                if (!gone && !schedules)
                    schedulesError = true;
            }
            finally {
                if (!gone)
                    paintSchedules();
                schedulesPending = null;
            }
        })();
        return schedulesPending;
    }
    function paintNow() { const box = profileTarget?.isConnected && profileTarget.querySelector('[data-cp-now]'); if (box) {
        box._viewHTML = undefined;
        stableHTML(box, nowCardHtml(schedulerState(), id));
    } }
    let profileM = null, profileLoading = null, profileRun = 0, profileRetry = 0, aboutOpen = false;
    const profileAt = new Map();
    const profileModule = () => profileM ? Promise.resolve(profileM) : (profileLoading ||= import('./company-profile.js').then(m => profileM = m, e => { profileLoading = null; throw e; }));
    const panelPerson = () => profileSeen.get(id)?.person || known || data?.person || null;
    const panelOpts = (extra = {}) => ({ pinnedChat: data?.pinnedChat, pinReady: !!data && !pinChatBusy, nowTicket: personFocus(schedulerState(), id)?.ticket?.id, schedules, schedulesError, aboutOpen, ...extra });
    const paintProfile = (target, html) => { stableHTML(target, html); paintNow(); };
    const BLANK_THUMB = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    const PANEL_DOWN = '<div class="ap"><div class="ap-note" role="alert"><p>This panel didn’t load.</p><small>Company couldn’t be reached just now.</small><button class="k-btn soft" type="button" data-ap-retry>Try again</button></div></div>';
    const profileFor = async (target) => {
        profileTarget = target;
        bindPanel(target);
        clearTimeout(profileRetry);
        const run = ++profileRun;
        let m = profileM;
        if (!m) {
            try {
                m = await profileModule();
            }
            catch {
                if (!gone && run === profileRun && target.isConnected)
                    stableHTML(target, PANEL_DOWN);
                return;
            }
        }
        if (gone || run !== profileRun || !target.isConnected)
            return;
        const seen = profileSeen.get(id), who = panelPerson();
        if (!target.querySelector('.ap'))
            paintProfile(target, seen ? m.profileHtml(companyTaps.project(`/api/company/people/${id}`, seen), deskOf(seen.person), panelOpts()) : m.profileSkel(who, who ? deskOf(who) : '', panelOpts()));
        try {
            const d = await m.loadProfile(id);
            if (gone || run !== profileRun || !target.isConnected)
                return;
            profileSeen.set(id, d);
            profileAt.set(id, Date.now());
            paintProfile(target, m.profileHtml(companyTaps.project(`/api/company/people/${id}`, d), deskOf(d.person), panelOpts()));
        }
        catch {
            if (gone || run !== profileRun || !target.isConnected)
                return;
            const last = profileSeen.get(id), p = panelPerson();
            paintProfile(target, last ? m.profileHtml(companyTaps.project(`/api/company/people/${id}`, last), deskOf(last.person), panelOpts({ stale: { at: profileAt.get(id) } })) : m.profileFailHtml(p, p ? deskOf(p) : '', panelOpts()));
            profileRetry = setTimeout(() => { if (!gone && target.isConnected && !target.closest('[hidden]') && profileTarget === target)
                profileFor(target); }, 20000);
        }
    };
    function bindPanel(target) {
        if (target.dataset.panelBound)
            return;
        target.dataset.panelBound = '1';
        target.addEventListener('toggle', (e) => { const f = e.target.closest?.('[data-ap-fold]'); if (f && profileM)
            profileM.rememberFold(f.dataset.apFold, f.open); }, true);
        target.addEventListener('error', (e) => { if (e.target.tagName === 'IMG' && e.target.classList.contains('ap-thumb'))
            e.target.src = BLANK_THUMB; }, true);
        target.addEventListener('click', async (e) => {
            if (e.target.closest('[data-ap-retry]'))
                return void profileFor(target);
            if (e.target.closest('[data-cp-schedules-retry]'))
                return void loadSchedules(true);
            if (e.target.closest('[data-cp-pinchat]'))
                return toggleChatPin();
            const face = e.target.closest('[data-cp-face]');
            if (face) {
                aboutOpen = face.getAttribute('aria-expanded') !== 'true';
                face.setAttribute('aria-expanded', String(aboutOpen));
                target.querySelector(`#${CSS.escape(face.getAttribute('aria-controls'))}`)?.toggleAttribute('hidden', !aboutOpen);
                return;
            }
            const fileBtn = e.target.closest('[data-cp-file]'), renameBtn = e.target.closest('[data-cp-rename]');
            if (fileBtn || renameBtn) {
                const who = profileSeen.get(id)?.person || { id, name: id }, first = who.name.split(' ')[0];
                let dispose = null, closed = false;
                const title = fileBtn ? `${first}’s files` : `Rename ${first}`, onClose = () => { closed = true; dispose?.(); (fileBtn || renameBtn).isConnected && (fileBtn || renameBtn).focus({ preventScroll: true }); };
                const loading = '<p class="k-muted" role="status">Opening…</p>';
                const s = phone ? openSheet({ title, detents: [fileBtn ? 0.94 : 0.6], html: loading, onClose }) : desktopSheet(title, loading, { onClose });
                try {
                    const { mountFiles, mountRename } = await import('./company-staff-files.js');
                    if (gone || closed || !s.body.isConnected)
                        return;
                    if (fileBtn) {
                        s.body.closest('dialog')?.classList.add('wide');
                        dispose = mountFiles(s.body, { id, key: fileBtn.dataset.cpFile });
                    }
                    else
                        mountRename(s.body, { id, name: who.name, roleSummary: who.roleSummary || '', close: s.close, onDone: (u) => { toast(`Saved. ${u.name} keeps the same chats, mail and work.`); profileFor(target); } });
                }
                catch {
                    if (!closed && s.body.isConnected)
                        s.body.innerHTML = '<p class="k-muted" role="alert">This editor could not load. Close it and try again.</p>';
                }
                return;
            }
            const b = e.target.closest('[data-lift-hold]');
            if (!b)
                return;
            try {
                const sent = companyTap(`/api/company/people/${encodeURIComponent(b.dataset.liftHold)}/lift-hold`, {}, { kind: 'hold', id: b.dataset.liftHold });
                b.closest('[data-ap-hold]')?.remove();
                await sent;
                profileFor(target);
            }
            catch (err) {
                profileFor(target);
                if (!err.companyTapRefusal)
                    toast(err.status === 403 ? 'Only Kaush can lift a hold.' : err.message);
            }
        });
    }
    const stopAccount = phone ? wireAccount($('.ca-head', el)) : null;
    $('[data-apps]', el)?.addEventListener('click', (e) => openAppDrawer(e.currentTarget));
    for (const type of ['pointerenter', 'focus', 'touchstart'])
        $('[data-who]', el).addEventListener(type, () => { profileModule().catch(() => { }); }, { passive: true, once: true });
    const closePanel = (panel) => { if (panel.contains(document.activeElement))
        $('[data-who]', el).focus({ preventScroll: true }); panel.hidden = true; clearTimeout(profileRetry); };
    $('[data-who]', el).addEventListener('click', async () => {
        if (phone) {
            if (closeProfile)
                return;
            await profileModule().catch(() => { });
            if (gone || closeProfile)
                return;
            const s = openSheet({ title: '', detents: [0.7, 0.94], html: '', onClose: () => { closeProfile = null; clearTimeout(profileRetry); $('[data-who]', el)?.setAttribute('aria-expanded', 'false'); if (!gone)
                    $('[data-who]', el)?.focus({ preventScroll: true }); } });
            closeProfile = s.close;
            s.body.id = `agent-panel-${id}`;
            s.el.setAttribute('aria-label', `${data?.person?.name || known?.name || 'Agent'}’s agent panel`);
            $('[data-who]', el).setAttribute('aria-expanded', 'true');
            s.body.addEventListener('click', (e) => {
                if (e.target.closest('[data-jump]'))
                    return void s.close();
                if (e.target.closest('[data-chat-index]')) {
                    e.stopPropagation();
                    s.close();
                    openIndex();
                }
            });
            profileFor(s.body);
        }
        else {
            const panel = $('[data-prof]', el);
            if (!panel.hidden)
                return void closePanel(panel);
            closeSubagent(true);
            await profileModule().catch(() => { });
            if (gone || !panel.hidden)
                return;
            profileFor(panel);
            panel.hidden = false;
        }
        void loadSchedules();
    });
    const onProfileKey = e => { const panel = $('[data-prof]', el); if (e.key === 'Escape' && !e.defaultPrevented && !phone && panel && !panel.hidden) {
        e.preventDefault();
        closePanel(panel);
        $('[data-who]', el).focus({ preventScroll: true });
    } };
    document.addEventListener('keydown', onProfileKey);
    const back = $('.ca-back', el);
    back?.addEventListener('click', (e) => {
        e.preventDefault();
        goBack(BASE);
    });
    if (chatSeen.has(id)) {
        data = chatWithPerson(chatSeen.get(id), sharedPerson());
        askLive.set(id, data.asks || []);
        render();
    }
    load();
    void loadSchedules();
    const offs = [onCompanyTaps(event => { if (event.acknowledged || event.refused) {
            sig = '';
            load();
        } }), onPeople(followPeople), live.on('said', event => { if (gone || !data || event.id !== id)
            return; const next = chatSaid(data, event); if (next !== data) {
            data = next;
            chatSeen.set(id, data);
            render();
        } }), onScheduler(state => { const key = JSON.stringify([personState(state, id), personFocus(state, id)]); if (key !== headKey) {
            headKey = key;
            if (lastHead)
                head(...lastHead);
            else
                paintState();
        } paintNow(); refreshTurnEnds(log, Date.now(), workHoldOf(id)); }), live.on('people', load), live.on('company', event => {
            if (event?.type === 'chat-received' && event.threadId === data?.person.threadId)
                outbox.receive(event);
            load();
        }), live.on('open', load), onRoute(() => {
            if (data && ['#answer', '#proposal'].includes(globalThis.companyDemoLocation.hash) && globalThis.companyDemoLocation.pathname === `${BASE}/${id}`)
                load();
        })];
    const timer = liveRefresh(() => { if (document.visibilityState === 'visible') {
        refreshTurnEnds(log, Date.now(), workHoldOf(id));
        load();
        void loadSchedules();
    } }, `/api/company/people/${id}/`);
    return () => {
        gone = true;
        paneOff.abort();
        offAsks();
        stopArtifacts();
        clearTimeout(replyTimer);
        clearTimeout(historyTimer);
        clearTimeout(lateTimer);
        cancelOpen();
        cancelPosition();
        stopView();
        stopDraft();
        stopRecall();
        follow.off();
        steady.off();
        flight.off();
        Object.assign(saved, { text: ta.value, pinned: follow.pinned, scroll: log.scrollTop, limit, selection: [ta.selectionStart, ta.selectionEnd] });
        outbox.stop();
        queueControl.dispose();
        savedDetail?.close();
        questionControl.dispose();
        planControl.dispose();
        stopEarlier();
        modelControl.unmount();
        stopAccount?.();
        closeProfile?.();
        closeSubagent();
        document.removeEventListener('keydown', onSubKey);
        document.removeEventListener('keydown', onProfileKey);
        timer?.();
        footRo.disconnect();
        panelObserver.disconnect();
        offs.forEach((o) => o());
    };
}
export { mountPhoneChats } from './company-list.js';
export function mountPhoneChat(el, [id]) {
    css();
    const offKb = keyboardFit();
    const off = id.toUpperCase() === 'JANE' ? (listState.person = 'JANE', mountWorkingJane(el, { phone: true, back: BASE })) : mountPersonChat(el, id.toUpperCase(), { phone: true });
    const offLive = wireLive();
    document.body.dataset.view = 'person';
    return () => {
        if (document.body.dataset.view === 'person')
            delete document.body.dataset.view;
        offLive();
        off();
        offKb();
    };
}
export function mountDesktopChat(root, [id]) { return mountPersonChat(root, id, { phone: false }); }
export function mountDesktop(root, params, context = null) { return mountDesktopFrame(root, params, context, (pane, id) => mountPersonChat(pane, id, { phone: false })); }
export { withinCompany } from './company-desktop.js';
