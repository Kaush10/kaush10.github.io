import { api } from './api.js';
import { syncFrameMarks } from './frame-marks.js';
import { avatar } from './person-avatar.js';
import { live, liveRefresh } from './live.js';
import { esc, fmtTime, fmtDay, ICONS } from './ui.js';
import { md } from './md.js';
import { textPreview } from './text-preview.js';
import { mailSubject, mailPreview } from './ticket-mail.js';
import { chatMessageId } from './chat-message-id.js';
import { autoLoad, listEnd } from './auto-load.js';
import { pickMenu } from './pick-menu.js';
import { loadPeople, cache as people } from './session-activity.js';
import { glassSidebar } from './glass-sidebar.js';
import { navigate, onRoute } from './router.js';
import { ensureInboxRowsCss, short } from './inbox-rows.js';
const STATE = { received: 'Received', accepted: 'On it', blocked: 'Blocked', done: 'Mail done' };
const TONE = { accepted: 'work live', done: 'ok', blocked: 'wait' };
const HOLD = { 'shared-gate': 'Waiting for company capacity', 'company-paused': 'Company paused', 'owner-working-can-read-inbox': 'Owner is already working', 'starting-owner': 'Starting delivery', 'owner-recovery': 'Delivery needs recovery', 'thread-service-unavailable': 'Chat service unavailable' };
const drafts = new Map();
const views = new Map();
const firstName = (n) => String(n || '').split(' ')[0];
const oneLine = textPreview;
export function mountCompanyMail(el, { personId, targetMail = null, head = null }) {
    ensureInboxRowsCss();
    const view = views.get(personId) || { query: '', limit: 12, scroll: 0 };
    views.set(personId, view);
    const path = `/apps/company/${encodeURIComponent(personId)}/mail`;
    let selected = new URL(globalThis.companyDemoLocation.href).searchParams.get('thread');
    const rememberList = () => { if (!selected && !/^#M\d+$/.test(globalThis.companyDemoLocation.hash))
        view.listEntry = history.state?.kaushosNavigation; };
    rememberList();
    const wide = matchMedia('(min-width: 1200px)');
    const root = document.createElement('section');
    root.className = 'ca-conversations cm-mail';
    root.innerHTML = `<aside class="k-side${head ? ' docked' : ''}" aria-label="Mail threads"><div class="k-side-pane"><div class="k-side-head"><div class="k-side-bar">
      <label class="k-search">${ICONS.search}<input type="search" data-search placeholder="Search mail" aria-label="Search mail"></label>
      <button type="button" class="k-key" data-compose-open aria-label="New mail" aria-expanded="false" aria-controls="ca-mail-compose">${ICONS.plus || ''}</button>
    </div><p class="k-faint" data-list-status role="status">Reading mail…</p></div><ul class="k-list k-side-list" data-rows></ul>${listEnd('data-earlier hidden', 'Earlier mail')}</div></aside>
    <section class="cm-mail-pane" aria-label="Mail reader"><a class="k-btn ghost cm-mail-back" href="${path}" data-link data-mail-back>${ICONS.back}<span>All mail</span></a>
    <form class="cw-reply ca-mail-compose" id="ca-mail-compose" data-compose hidden>
      <h2 class="k-h2">New mail</h2>
      <textarea class="k-input" rows="3" name="text" placeholder="What would you like this colleague to do?" aria-label="Message" required></textarea>
      <label class="ca-mail-cc"><span>CC</span><input class="k-input bare" name="cc" placeholder="Names, separated by commas · they follow quietly" aria-label="CC"></label>
      <div class="cw-reply-bar"><button type="button" class="k-btn ghost" data-compose-close>Cancel</button><span class="cw-reply-gap"></span><button class="k-btn glass" type="submit">${ICONS.send}<span>Send mail</span></button></div>
    </form>
    <p class="k-muted" data-status role="status" aria-live="polite"></p><div class="cm-mail-reader" data-reader></div></section>`;
    if (head)
        root.querySelector('.k-side-head').prepend(head);
    el.append(root);
    let closed = false, saving = false, convs = null, letters = [], loadVersion = 0;
    const draft = drafts.get(personId) || { text: '', cc: '', event: null, replies: new Map() };
    draft.replyVersions ||= new Map();
    drafts.set(personId, draft);
    const nodes = new Map(), listNodes = new Map(), actionEvents = new Map();
    const status = root.querySelector('[data-status]'), list = root.querySelector('[data-rows]'), form = root.querySelector('[data-compose]');
    const reader = root.querySelector('[data-reader]'), pane = root.querySelector('.cm-mail-pane');
    const rest = (text) => { if (reader.querySelector('.cm-mail-rest p')?.textContent !== text)
        reader.innerHTML = `<div class="k-empty cm-mail-rest" role="status"><div class="k-hairline lg" data-figure="drawer" data-label="Mail"></div><p>${esc(text)}</p></div>`; reader.classList.add('cm-mail-idle'); };
    const sidebar = () => glassSidebar(list, { item: 'li[data-mail-key]', itemKey: n => n.dataset.mailKey, row: 'a.k-side-row', parts: ['.k-row-main'], lens: wide.matches });
    let side = sidebar(), firstDraw = true;
    const dock = () => { root.querySelector(':scope > .k-side').classList.toggle('ca-dock', wide.matches); syncFrameMarks(); };
    dock();
    const resize = () => { dock(); side.destroy(); side = sidebar(); side.select(selected); };
    wide.addEventListener('change', resize);
    const search = root.querySelector('[data-search]'), opener = root.querySelector('[data-compose-open]');
    search.value = view.query;
    form.elements.text.value = draft.text;
    form.elements.cc.value = draft.cc;
    const hasDraft = () => !!(form.elements.text.value || form.elements.cc.value);
    const showCompose = (on) => { draft.open = on; form.hidden = !on; reader.hidden = on; root.dataset.reading = String(on || !!selected); opener.setAttribute('aria-expanded', String(on)); opener.setAttribute('aria-label', hasDraft() ? 'Resume mail draft' : 'New mail'); if (on)
        form.elements.text.focus(); };
    showCompose(!!draft.open);
    const saveDraft = () => { draft.text = form.elements.text.value; draft.cc = form.elements.cc.value; opener.setAttribute('aria-label', hasDraft() ? 'Resume mail draft' : 'New mail'); };
    form.addEventListener('input', () => { draft.version = (draft.version || 0) + 1; saveDraft(); });
    opener.addEventListener('click', () => showCompose(form.hidden));
    root.querySelector('[data-compose-close]').addEventListener('click', () => showCompose(false));
    root.querySelector('[data-mail-back]').addEventListener('click', () => showCompose(false));
    const back = () => {
        if (!form.hidden) {
            showCompose(false);
            opener.focus();
            return true;
        }
        if (!selected)
            return false;
        const entry = view.listEntry, current = history.state?.kaushosNavigation;
        if (entry && current?.session === entry.session && current.depth > entry.depth)
            history.go(entry.depth - current.depth);
        else
            navigate(path, { replace: true });
        return true;
    };
    const escape = e => { if (e.key !== 'Escape' || e.defaultPrevented || root.querySelector('[role="menu"]'))
        return; if (!form.hidden || selected && !wide.matches) {
        e.preventDefault();
        back();
    } };
    root.addEventListener('keydown', escape);
    const announce = (text) => { if (!closed)
        status.textContent = text; };
    function threads() {
        const covered = new Set((convs || []).flatMap((c) => c.messages.map((m) => m.id)));
        const loose = letters.filter((i) => i.id ? !covered.has(i.id) : ![...String(i.text).matchAll(/\[(M\d+)\]/g)].every(([, id]) => covered.has(id)) || !/\[M\d+\]/.test(i.text));
        return [...(convs || []).map((c) => ({ key: c.id, at: c.updatedAt || c.at, c })), ...loose.map((i) => ({ key: i.key, at: i.at, letter: i }))]
            .sort((a, b) => String(b.at).localeCompare(String(a.at)));
    }
    const haystack = (t) => (t.c ? [t.c.topic, t.c.ownerName, t.c.waitingName, ...t.c.cc.map((p) => p.name), ...t.c.messages.flatMap((m) => [m.from, m.text])] : [t.letter.from, t.letter.to, t.letter.text]).join(' ').toLowerCase();
    const holding = (t, id) => (t.c ? t.c.messages.some((m) => m.id === id) : t.letter.key === id || String(t.letter.text).includes(`[${id}]`));
    function convRow(node, c) {
        const owner = c.work?.ownerName || c.waitingName || c.ownerName;
        const last = c.messages[c.messages.length - 1];
        const cc = c.cc.map(p => p.name).filter(name => name !== last?.from);
        const participants = last?.from === owner ? owner : `${last?.from || 'Company'} → ${owner}`;
        node.querySelector('[data-who]').textContent = participants + (cc.length ? ` · CC ${cc.join(', ')}` : '');
        node.querySelector('[data-when]').textContent = `${fmtDay(c.updatedAt || c.at)} · ${fmtTime(c.updatedAt || c.at)}`;
        const opening = oneLine(c.messages[0]?.text);
        const echo = !!opening && opening.startsWith(oneLine(c.topic).replace(/…$/, '').slice(0, 40)), topic = node.querySelector('[data-topic]');
        topic.textContent = c.topic || opening;
        topic.toggleAttribute('data-echo', echo);
        node.querySelector('[data-preview]').textContent = c.messages.length > 1 ? mailPreview(last?.text, c.topic).slice(0, 180) : '';
        const state = node.querySelector('[data-state]');
        const queued = c.delivery?.queued && c.work?.state !== 'done';
        state.textContent = TONE[c.work?.state] ? STATE[c.work.state] : '';
        state.className = `k-pill sm ${TONE[c.work?.state] || ''}`;
        state.hidden = !TONE[c.work?.state];
        node.querySelector('[data-delivery]').textContent = c.work?.state === 'blocked' ? c.work.blockedReason || 'Owner recorded a dependency' : queued ? `Queued · ${HOLD[c.delivery.hold] || 'saved for delivery'}` : c.work?.result || '';
        const key = JSON.stringify(c.messages.map((m) => [m.id, m.text]));
        const history = node.querySelector('[data-history]');
        if (history.dataset.version !== key) {
            history.innerHTML = c.messages.map((m) => `<li class="ca-msg" data-mail-key="${esc(m.id)}"><p class="ca-msg-head"><b>${m.sender ? avatar(m.sender, { size: 'sm' }) : ''}${esc(m.from)}</b><time>${esc(fmtDay(m.at))} · ${esc(fmtTime(m.at))}</time></p><div class="k-prose">${md(m.text)}</div></li>`).join('');
            history.dataset.version = key;
        }
        const reply = node.querySelector('[data-reply]');
        reply.querySelector('textarea').placeholder = `Reply to ${firstName(owner)}…`;
        reply.querySelector('[data-thread-more]').hidden = !marks(c).length;
    }
    function letterRow(node, i) {
        node.querySelector('[data-who]').textContent = i.kind === 'mail-out' ? `To ${i.to || 'Company'}` : `From ${i.from || 'Company'}`;
        node.querySelector('[data-when]').textContent = `${fmtDay(i.at)} · ${fmtTime(i.at)}`;
        const subject = mailSubject(i.text) || i.title || oneLine(i.text).slice(0, 120);
        node.querySelector('[data-topic]').textContent = subject;
        node.querySelector('[data-preview]').textContent = mailPreview(i.text, subject).slice(0, 180);
        const body = node.querySelector('[data-history]');
        if (body.dataset.version !== i.text) {
            body.innerHTML = `<li class="ca-msg"><div class="k-prose">${md(i.text)}</div></li>`;
            body.dataset.version = i.text;
        }
    }
    function row(t) {
        let node = nodes.get(t.key);
        if (!node) {
            node = document.createElement('article');
            node.className = 'ca-thread';
            node.dataset.thread = t.key;
            if (t.c)
                node.dataset.conversation = t.c.id;
            node.innerHTML = `<header class="k-reader-head"><p class="k-muted" data-who></p><h2 class="k-h2" data-topic></h2><p class="k-faint"><time data-when></time></p><span data-preview hidden></span>${t.c ? '<span data-state></span>' : ''}</header>
        <div class="ca-thread-body">${t.c ? '<p class="k-muted ca-thread-delivery" data-delivery></p>' : ''}<ol class="ca-msgs" data-history></ol>${t.c ? `<form class="cw-reply ca-reply" data-reply><textarea class="k-input" rows="2" maxlength="4000" aria-label="Reply"></textarea>
        <div class="cw-reply-bar"><button type="button" class="k-btn ghost" data-thread-more aria-haspopup="menu" aria-expanded="false">Mark${ICONS.chevronDown}</button><span class="cw-reply-gap"></span><button class="k-btn glass" type="submit">${ICONS.send}<span>Send</span></button></div></form>` : ''}</div>`;
            const area = node.querySelector('[data-reply] textarea');
            if (area) {
                area.value = draft.replies.get(t.key) || '';
                area.addEventListener('input', () => { draft.replies.set(t.key, area.value); draft.replyVersions.set(t.key, (draft.replyVersions.get(t.key) || 0) + 1); });
            }
            nodes.set(t.key, node);
        }
        if (t.c)
            convRow(node, t.c);
        else
            letterRow(node, t.letter);
        return node;
    }
    function listRow(t) {
        let item = listNodes.get(t.key);
        if (!item) {
            item = document.createElement('li');
            item.dataset.mailKey = t.key;
            item.innerHTML = `<a class="k-row inbox-row k-side-row" data-link><div class="k-row-main"><div class="inbox-top"><span class="inbox-from" data-sender></span><time class="inbox-time" data-time></time></div><div class="inbox-title" data-subject></div><div class="inbox-prev" data-excerpt></div></div></a>`;
            item.querySelector('a').addEventListener('click', () => showCompose(false));
            listNodes.set(t.key, item);
        }
        const a = item.querySelector('a'), last = t.c?.messages.at(-1);
        a.href = `${path}?thread=${encodeURIComponent(t.key)}`;
        if (selected === t.key)
            a.setAttribute('aria-current', 'true');
        else
            a.removeAttribute('aria-current');
        const subject = t.c?.topic || mailSubject(t.letter?.text) || t.letter?.title || oneLine(t.letter?.text).slice(0, 120);
        item.querySelector('[data-subject]').textContent = subject;
        item.querySelector('[data-sender]').textContent = last?.from || t.letter?.from || 'Company';
        if (last?.sender)
            item.querySelector('[data-sender]').insertAdjacentHTML('afterbegin', avatar(last.sender, { size: 'xs' }) + ' ');
        const time = item.querySelector('[data-time]');
        time.textContent = short(t.at);
        time.dateTime = t.at;
        time.dataset.tip = `${fmtDay(t.at)} · ${fmtTime(t.at)}`;
        const excerpt = item.querySelector('[data-excerpt]');
        excerpt.textContent = oneLine(mailPreview(last?.text || t.letter?.text, subject)).slice(0, 180);
        excerpt.hidden = !excerpt.textContent;
        return item;
    }
    function draw() {
        if (closed || convs === null)
            return;
        const q = view.query.trim().toLowerCase();
        const all = threads(), rows = q ? all.filter((t) => haystack(t).includes(q)) : all;
        if (selected)
            view.limit = Math.max(view.limit, rows.findIndex(t => t.key === selected) + 1);
        const shown = rows.slice(0, view.limit);
        side.change(() => list.replaceChildren(...shown.map(listRow)), { glide: !firstDraw && !q });
        if (firstDraw) {
            list.scrollTop = view.scroll || 0;
            firstDraw = false;
        }
        side.select(shown.some(t => t.key === selected) ? selected : null);
        const chosen = all.find(t => t.key === selected);
        if (chosen) {
            const node = row(chosen);
            if (reader.firstElementChild !== node) {
                reader.replaceChildren(node);
                pane.scrollTop = 0;
            }
        }
        else if (selected)
            reader.innerHTML = '<p class="k-muted" role="status">This mail thread is not available. Return to All mail to choose another.</p>';
        else
            rest('Pick a thread on the left to read it here.');
        reader.classList.toggle('cm-mail-idle', !selected);
        root.querySelector('[data-list-status]').textContent = rows.length ? `${rows.length} thread${rows.length === 1 ? '' : 's'}${q ? ' found' : ''}` : q ? 'No mail matches this search.' : 'No mail yet. Start one with New mail.';
        root.querySelector('[data-earlier]').hidden = rows.length <= view.limit;
    }
    async function load() {
        const version = ++loadVersion;
        try {
            const [next, chat] = await Promise.all([
                api('GET', `/api/company/conversations?person=${encodeURIComponent(personId)}`),
                letters.length || convs ? null : api('GET', `/api/company/people/${encodeURIComponent(personId)}/chat?all=1`).catch(() => null)
            ]);
            if (closed || version !== loadVersion)
                return;
            convs = next.conversations;
            if (firstDraw && wide.matches && !selected)
                selected = threads()[0]?.key;
            list.removeAttribute('aria-busy');
            if (chat)
                letters = chat.items.filter((i) => ['mail-in', 'mail-out'].includes(i.kind)).map((i, index) => ({ ...i, key: String(i.id || `${i.kind}:${i.at}:${index}`) }));
            if (targetMail)
                openTarget();
            draw();
            return true;
        }
        catch (error) {
            if (!closed && version === loadVersion) {
                list.removeAttribute('aria-busy');
                const who = (people.people || (error.status === 403 ? (await loadPeople().catch(() => ({}))).people : null) || []).find((p) => p.id === personId)?.name || personId;
                if (closed || version !== loadVersion)
                    return false;
                const why = error.status === 403 ? `Mail is private to Kaush and ${who}.` : error.message;
                root.querySelector('[data-list-status]').textContent = why;
                if (error.status === 403)
                    rest('Private mail');
                else
                    announce(why);
            }
            return false;
        }
    }
    function openTarget() {
        const id = targetMail;
        targetMail = null;
        const all = threads(), index = all.findIndex((t) => holding(t, id));
        if (index < 0)
            return;
        view.query = '';
        search.value = '';
        view.limit = Math.max(view.limit, index + 1);
        if (selected !== all[index].key) {
            navigate(`${path}?thread=${encodeURIComponent(all[index].key)}#${encodeURIComponent(id)}`, { replace: true });
            return;
        }
        requestAnimationFrame(() => {
            if (closed)
                return;
            const node = nodes.get(all[index].key), msg = [...node?.querySelectorAll('[data-mail-key]') || []].find((n) => n.dataset.mailKey === id);
            (msg || node)?.scrollIntoView({ block: 'start' });
            msg?.classList.add('found');
            node?.querySelector('h2')?.setAttribute('tabindex', '-1');
            node?.querySelector('h2')?.focus({ preventScroll: true });
        });
    }
    search.addEventListener('input', () => { view.query = search.value; view.limit = 12; draw(); });
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (saving)
            return;
        const text = form.elements.text.value.trim(), cc = form.elements.cc.value.split(',').map((v) => v.trim()).filter(Boolean);
        if (!text)
            return;
        const key = JSON.stringify([text, cc]);
        if (draft.event?.key !== key)
            draft.event = { key, id: chatMessageId() };
        const eventId = draft.event.id;
        saveDraft();
        const version = draft.version || 0;
        saving = true;
        form.querySelector('[type=submit]').disabled = true;
        try {
            await api('POST', '/api/company/conversations', { to: personId, text, cc, eventId });
            const unchanged = draft.event?.id === eventId && (draft.version || 0) === version;
            if (draft.event?.id === eventId) {
                draft.event = null;
                if (unchanged) {
                    draft.text = '';
                    draft.cc = '';
                }
            }
            if (closed)
                return;
            if (unchanged) {
                form.reset();
                showCompose(false);
            }
            announce('Saved. The owner will receive it through company delivery.');
            await load();
        }
        catch (error) {
            announce(error.message);
        }
        finally {
            saving = false;
            if (!closed)
                form.querySelector('[type=submit]').disabled = false;
        }
    });
    function marks(c) {
        const out = [];
        if (c.canAccept && c.work?.state !== 'accepted')
            out.push({ value: 'accept', label: 'On it' });
        if (c.canAccept)
            out.push({ value: 'block', label: 'Blocked', sub: 'The reply names what it waits on' }, { value: 'finish', label: 'Mail done', sub: 'The reply is the result' });
        if (c.canHandoff)
            out.push({ value: 'handoff', label: 'Hand off…', sub: 'Pick who takes it' });
        return out;
    }
    function clearReplyDraft(node, area, value, version) {
        const key = node.dataset.thread;
        if ((draft.replyVersions.get(key) || 0) !== version || area.value !== value || draft.replies.get(key) !== value)
            return;
        area.value = '';
        draft.replies.delete(key);
    }
    async function work(node, action, to = '') {
        const conv = node.dataset.conversation, area = node.querySelector('[data-reply] textarea'), value = area.value, note = value.trim(), version = draft.replyVersions.get(node.dataset.thread) || 0;
        const key = JSON.stringify([conv, action, note, to]);
        if (!actionEvents.has(key))
            actionEvents.set(key, chatMessageId());
        try {
            await api('POST', `/api/company/conversations/${encodeURIComponent(conv)}/work`, { action, note, to, eventId: actionEvents.get(key) });
            actionEvents.delete(key);
            if (note)
                clearReplyDraft(node, area, value, version);
            announce(action === 'handoff' ? 'Handed off.' : 'Mail state saved.');
            await load();
        }
        catch (error) {
            announce(error.message);
        }
    }
    reader.addEventListener('click', async (event) => {
        const more = event.target.closest('[data-thread-more]');
        if (!more)
            return;
        const node = more.closest('[data-conversation]'), c = convs.find((x) => x.id === node.dataset.conversation);
        if (!c)
            return;
        pickMenu(more, { label: 'Mark', sections: [{ items: marks(c) }], onPick: async (action) => {
                if (action !== 'handoff')
                    return work(node, action);
                const list = (people.people || (await loadPeople().catch(() => ({ people: [] }))).people || []).filter((p) => p.id !== 'JANE' && p.id !== (c.work?.owner || c.owner));
                requestAnimationFrame(() => pickMenu(more, { label: 'Hand off to', sections: [{ label: 'Hand off to', items: list.map((p) => ({ value: p.id, label: p.name, sub: p.role || '' })) }], onPick: (to) => work(node, 'handoff', to) }));
            } });
    });
    reader.addEventListener('submit', async (event) => {
        const reply = event.target.closest('[data-reply]');
        if (!reply)
            return;
        event.preventDefault();
        const node = reply.closest('[data-conversation]'), c = convs.find((x) => x.id === node.dataset.conversation);
        const area = reply.querySelector('textarea'), value = area.value, text = value.trim(), version = draft.replyVersions.get(node.dataset.thread) || 0;
        if (!c || !text)
            return;
        const key = JSON.stringify([c.id, 'reply', text]);
        if (!actionEvents.has(key))
            actionEvents.set(key, chatMessageId());
        const btn = reply.querySelector('[type=submit]');
        btn.disabled = true;
        try {
            await api('POST', '/api/company/conversations', { to: c.work?.owner || c.owner || personId, text, conversation: c.id, eventId: actionEvents.get(key) });
            actionEvents.delete(key);
            clearReplyDraft(node, area, value, version);
            announce(`Sent to ${firstName(c.work?.ownerName || c.ownerName)}. It reaches them as soon as they’re free.`);
            await load();
        }
        catch (error) {
            announce(error.message);
        }
        finally {
            if (!closed)
                btn.disabled = false;
        }
    });
    const stopMore = autoLoad(root, '[data-earlier]', () => { view.limit += 12; draw(); });
    const offRoute = onRoute(() => {
        if (globalThis.companyDemoLocation.pathname !== path)
            return;
        const next = new URL(globalThis.companyDemoLocation.href).searchParams.get('thread'), target = /^#M\d+$/.test(globalThis.companyDemoLocation.hash) ? globalThis.companyDemoLocation.hash.slice(1) : null;
        if (next === selected && !target)
            return;
        selected = next;
        rememberList();
        showCompose(false);
        if (target) {
            targetMail = target;
            if (convs !== null)
                openTarget();
        }
        draw();
    });
    const off = live.on('company', load), timer = liveRefresh(load, ['/api/company/conversations', `/api/company/people/${encodeURIComponent(personId)}/chat`]);
    list.setAttribute('aria-busy', 'true');
    load();
    return { back, destroy() { saveDraft(); view.scroll = list.scrollTop; closed = true; stopMore(); offRoute(); off(); timer?.(); wide.removeEventListener('change', resize); side.destroy(); root.remove(); } };
}
