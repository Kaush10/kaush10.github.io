import { api } from './api.js';
import { esc, ICONS, toast } from './ui.js';
import { navigate } from './router.js';
import { cornerPanel } from './corner-panel.js';
import { appFor } from './app-catalog.js';
import { loadPeople, cache } from './session-activity.js';
import { pickSpot, holdEnabled, setHold } from './flag-this.js';
import { APPLE_PHOTO_ACCEPT, isPhotoFile } from './photo-types.js';
const AREAS = [['', 'Let the company pick'], ['jane', 'Jane'], ['kaushos', 'App'], ['zzz-automation', 'Games'], ['pc-upkeep', 'PC'], ['company', 'Company']];
const KINDS = [['', 'Let them judge'], ['fix', 'A fix'], ['feature', 'A feature'], ['chore', 'A chore'], ['hard', 'A big job']];
const WHEN = [['', 'In line'], ['next', 'Do next']];
const KIND_WORD = { fix: 'a fix', feature: 'a feature', chore: 'a chore', hard: 'a big job' };
const MAX_IMAGES = 6;
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const PLUS = svg('<path d="M12 5v14M5 12h14"/>');
const TARGET = svg('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>');
const PHOTO = svg('<rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m20.5 15.5-4.5-4.5-8 8"/>');
const MODES = [['ask', 'Ask for something'], ['bug', 'Report a bug']];
const fresh = () => ({ mode: 'ask', text: '', picks: { project: '', owner: '', kind: '', next: '' }, shots: [], spot: null });
let draft = null, panel = null;
export const newTicketOpen = () => !!panel;
export const closeNewTicket = () => panel?.close();
export const plusTrigger = () => [...document.querySelectorAll('.os-cluster [data-new-ticket]')].find((b) => b.isConnected && b.getClientRects().length) || null;
const builders = () => [['', 'Its area’s owner'], ...(cache.people || []).filter((p) => p.status === 'active' && p.threadId && p.id !== 'JANE').map((p) => [p.id, p.name])];
const LISTS = { project: ['Area', () => AREAS], owner: ['Who builds it', builders], kind: ['Kind', () => KINDS], next: ['When', () => WHEN] };
const shown = (name) => (LISTS[name][1]().find(([v]) => v === draft.picks[name]) || LISTS[name][1]()[0])[1];
const chipsHtml = (name) => LISTS[name][1]().map(([v, label]) => `<button type="button" class="k-filter" role="radio" data-pick="${name}" data-value="${esc(v)}" aria-checked="${v === draft.picks[name]}"><span class="k-chip${v === draft.picks[name] ? ' picked' : ''}">${esc(label)}</span></button>`).join('');
const rowHtml = (name) => `<div class="k-new-pick" data-row="${name}"><button type="button" class="k-new-row" data-open="${name}" aria-expanded="false"><span>${esc(LISTS[name][0])}</span><b data-shown>${esc(shown(name))}</b>${ICONS.chevron}</button><div class="k-filters k-new-chips" role="radiogroup" aria-label="${esc(LISTS[name][0])}" hidden>${chipsHtml(name)}</div></div>`;
function shell() {
    const where = appFor(globalThis.companyDemoLocation.pathname).name;
    return `<div class="k-panel-head"><span class="k-new-head"><span class="k-appicon sm k-new-icon" aria-hidden="true" data-new-icon>${PLUS}</span><span><b data-new-title>New ticket</b><small data-new-sub>On ${esc(where)}</small></span></span><button class="k-icon-btn k-panel-phone-close" type="button" data-new-close aria-label="Close">${ICONS.close}</button></div>
  <div class="k-seg well deep k-new-mode" role="radiogroup" aria-label="What is this?">${MODES.map(([v, l]) => `<button type="button" role="radio" data-mode="${v}">${esc(l)}</button>`).join('')}</div>
  <form class="k-new" novalidate>
    <div class="k-well k-new-well">
      <textarea class="k-input" name="ask" rows="4" maxlength="4000" aria-label="Your words" aria-describedby="k-new-route"></textarea>
      <div class="k-new-shots" data-shots hidden></div>
      <div class="k-new-drop" aria-hidden="true">${PHOTO}<b data-drop-say>Drop screenshots to add</b></div>
      <div class="k-new-spot" data-spot hidden><span class="k-new-spot-img"><img alt="The spot you pointed at" data-spot-img hidden><span class="k-muted" data-spot-note>Capturing the spot…</span></span><span class="k-new-spot-text"><b>The spot</b><small data-spot-what></small><button type="button" class="k-btn sm glass" data-point>${TARGET}<span>Point again</span></button></span></div>
      <div class="k-new-bar"><button type="button" class="k-icon-btn" data-mic aria-label="Say it" aria-pressed="false" hidden>${ICONS.mic}</button><button type="button" class="k-icon-btn" data-attach aria-label="Add a screenshot">${PHOTO}</button><button type="button" class="k-icon-btn" data-point data-point-icon aria-label="Point at a spot on screen">${TARGET}</button><span class="k-new-gap" data-status role="status"></span><button class="k-btn glass lit k-new-send" type="submit" data-send>Add ticket</button></div>
    </div>
    <input type="file" accept="image/png,image/jpeg,image/gif,image/webp,${APPLE_PHOTO_ACCEPT}" multiple hidden data-file>
    <button type="button" class="k-new-door" data-point data-point-door hidden><span class="k-appicon sm" aria-hidden="true">${TARGET}</span><span><b>Point at what looks wrong</b><small>This panel steps aside; tap the spot and it comes back with a picture of it.</small></span>${ICONS.chevron}</button>
    <p class="k-new-route" id="k-new-route" data-route aria-live="polite">${ICONS.compass}<span></span></p>
    <p class="k-notice bad" role="alert" data-error hidden></p>
    <div class="k-new-details" data-details><div class="k-launch-label"><span>Details</span></div>${Object.keys(LISTS).map(rowHtml).join('')}</div>
    <label class="k-new-row k-new-hold" data-hold hidden><span><b>Hold anywhere to report</b><small>This device only. Press and hold any spot to open this with it picked.</small></span><span class="k-switch"><input type="checkbox" data-hold-input aria-label="Hold anywhere to report"><i></i></span></label>
  </form>`;
}
export function openNewTicket({ trigger = plusTrigger(), ask = '', project = '', owner = '', mode = '', spot = null } = {}) {
    if (!trigger)
        return null;
    draft ||= fresh();
    if (ask)
        draft.text = ask;
    if (project)
        draft.picks.project = project;
    if (owner)
        draft.picks.owner = owner;
    if (spot) {
        draft.spot = spot;
        draft.mode = 'bug';
    }
    else if (mode)
        draft.mode = mode;
    panel?.destroy();
    let recognition = null, seq = 0, timer = null, sending = false;
    const p = cornerPanel(trigger, { label: 'New ticket or bug report', className: 'k-new-panel', width: '420px', keyboardTarget: '.k-new-well', html: shell(), onClose: () => { recognition?.stop(); save(); clearTimeout(timer); if (panel === p)
            panel = null; } });
    panel = p;
    const el = p.el;
    el.dataset.flagUi = '';
    const form = el.querySelector('form'), text = form.elements.ask, send = form.querySelector('[data-send]'), error = form.querySelector('[data-error]'), status = form.querySelector('[data-status]');
    text.value = draft.text;
    const save = () => { if (draft)
        draft.text = text.value; };
    const fail = (message) => { error.textContent = message; error.hidden = !message; };
    const routeLine = async () => {
        const out = form.querySelector('[data-route] span');
        if (draft.mode === 'bug') {
            out.innerHTML = 'Goes to <b>whoever owns this screen</b> as a fix, with the picture and what moved just before.';
            return;
        }
        const n = ++seq, ask = text.value.trim(), k = draft.picks;
        if (!ask && !k.project && !k.owner) {
            out.textContent = 'Say what you need and this shows where it goes.';
            return;
        }
        try {
            const r = await api('GET', `/api/company/work/route?${new URLSearchParams({ ask, project: k.project, owner: k.owner, kind: k.kind })}`);
            if (n !== seq || panel !== p)
                return;
            const who = r.owner ? `<b>${esc(r.owner.name)}</b> (${esc(r.ownerWhy)})` : 'the company';
            const kindWhy = /^mentions /.test(r.kindWhy || '') ? `, since it ${r.kindWhy}` : /^a /.test(r.kindWhy || '') ? `, since it’s ${r.kindWhy}` : '';
            const first = k.next ? ' It goes first in their line.' : '';
            if (r.picked === false && !r.owner?.id) {
                out.innerHTML = `<b>Jane</b> picks who builds it, from what each agent is good at. It reads as ${esc(KIND_WORD[r.kind] || r.kind)}${esc(kindWhy)}.${first}`;
                return;
            }
            out.innerHTML = `Goes to ${who} in <b>${esc(r.area)}</b>${r.why ? ` (${esc(r.why)})` : ''} as ${esc(KIND_WORD[r.kind] || r.kind)}${esc(kindWhy)}${r.model ? `, on ${esc(r.model)} at ${esc(r.effort)} effort` : ''}.${first}`;
        }
        catch {
            if (n === seq)
                out.textContent = 'Where it goes shows once you add it.';
        }
    };
    const later = () => { clearTimeout(timer); timer = setTimeout(routeLine, 350); };
    const room = () => draft.mode === 'bug' ? MAX_IMAGES - 1 : MAX_IMAGES;
    const drawShots = () => {
        const box = form.querySelector('[data-shots]');
        box.hidden = !draft.shots.length;
        box.innerHTML = draft.shots.map((x, i) => `<span class="k-new-shot"><img src="${esc(x.url)}" alt="${esc(x.name)}"><button type="button" class="k-icon-btn" data-hit44 data-unshot="${i}" aria-label="Remove ${esc(x.name)}">${ICONS.close}</button></span>`).join('');
        form.querySelector('[data-attach]').hidden = draft.shots.length >= room();
    };
    const drawSpot = () => {
        const s = draft.spot, box = form.querySelector('[data-spot]'), bug = draft.mode === 'bug';
        box.hidden = !bug || !s;
        form.querySelector('[data-point-door]').hidden = !bug || !!s;
        form.querySelector('[data-point-icon]').hidden = bug;
        if (s) {
            const img = box.querySelector('[data-spot-img]'), note = box.querySelector('[data-spot-note]');
            if (s.shot) {
                img.src = s.shot.url;
                img.hidden = false;
                note.hidden = true;
            }
            else {
                img.hidden = true;
                note.hidden = false;
                note.textContent = s.error || 'Capturing the spot…';
            }
            box.querySelector('[data-spot-what]').textContent = `${appFor(s.report.route.split(/[?#]/)[0]).name}${s.seen ? ` · “${s.seen}”` : ''}`;
        }
        send.disabled = bug && !s?.shot;
    };
    const paint = () => {
        const bug = draft.mode === 'bug';
        el.querySelector('[data-new-title]').textContent = bug ? 'Report a bug' : 'New ticket';
        el.querySelector('[data-new-icon]').innerHTML = bug ? TARGET : PLUS;
        for (const b of el.querySelectorAll('[data-mode]')) {
            const on = String(b.dataset.mode === draft.mode);
            b.setAttribute('aria-checked', on);
            b.setAttribute('aria-pressed', on);
        }
        text.placeholder = bug ? 'What looks wrong? A few words, if you like.' : 'What should the company do? A fix, a feature, an idea. Your words become the ticket.';
        form.querySelector('[data-details]').hidden = bug;
        form.querySelector('[data-hold]').hidden = !bug;
        form.querySelector('[data-hold-input]').checked = holdEnabled();
        send.textContent = bug ? 'Send report' : 'Add ticket';
        drawShots();
        drawSpot();
        routeLine();
    };
    const watchSpot = (s) => {
        if (!s || s.watching)
            return;
        s.watching = true;
        s.captured.then((shot) => { s.shot = shot; }).catch((e) => { s.error = `${e.message} Point again to retry.`; }).finally(() => { if (panel === p && draft?.spot === s)
            drawSpot(); });
    };
    watchSpot(draft.spot);
    const point = async () => {
        save();
        const back = trigger;
        p.close();
        const s = await pickSpot();
        if (s) {
            draft.spot = s;
            draft.mode = 'bug';
        }
        openNewTicket({ trigger: back.isConnected && back.getClientRects().length ? back : plusTrigger() });
    };
    const addFiles = async (files) => {
        for (const f of [...files].filter(isPhotoFile).slice(0, Math.max(0, room() - draft.shots.length))) {
            if (f.size > 10 * 1024 * 1024) {
                toast('Screenshots can be up to 10 MB.');
                continue;
            }
            const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(f); });
            try {
                const saved = await api('POST', '/api/request-images', { name: f.name || 'screenshot.png', data });
                draft.shots.push({ id: saved.id, name: saved.name || f.name || 'screenshot', url: saved.url });
                if (panel === p)
                    drawShots();
            }
            catch (e) {
                toast(e.message, { tone: 'bad' });
            }
        }
    };
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    const mic = form.querySelector('[data-mic]');
    mic.hidden = !Speech;
    const listen = () => {
        if (recognition) {
            recognition.stop();
            return;
        }
        recognition = new Speech();
        recognition.lang = navigator.language || 'en-US';
        recognition.interimResults = false;
        recognition.onresult = (e) => { text.value = [text.value, e.results[0][0].transcript].filter(Boolean).join(' ').slice(0, 4000); save(); later(); };
        recognition.onend = () => { recognition = null; mic.setAttribute('aria-pressed', 'false'); status.textContent = ''; };
        recognition.onerror = () => fail('Couldn’t hear that. You can type instead.');
        try {
            recognition.start();
            mic.setAttribute('aria-pressed', 'true');
            status.textContent = 'Listening…';
        }
        catch {
            recognition = null;
            fail('Couldn’t start the microphone. You can type instead.');
        }
    };
    el.addEventListener('click', (e) => {
        if (e.target.closest('[data-new-close]'))
            return p.close();
        const m = e.target.closest('[data-mode]');
        if (m) {
            save();
            draft.mode = m.dataset.mode;
            fail('');
            return paint();
        }
        if (e.target.closest('[data-point]'))
            return point();
        if (e.target.closest('[data-mic]'))
            return listen();
        if (e.target.closest('[data-attach]'))
            return form.querySelector('[data-file]').click();
        const un = e.target.closest('[data-unshot]');
        if (un) {
            const [x] = draft.shots.splice(Number(un.dataset.unshot), 1);
            URL.revokeObjectURL(x.url);
            return drawShots();
        }
        const open = e.target.closest('[data-open]');
        if (open) {
            for (const row of form.querySelectorAll('[data-row]')) {
                const on = row.dataset.row === open.dataset.open && open.getAttribute('aria-expanded') !== 'true';
                row.querySelector('[data-open]').setAttribute('aria-expanded', String(on));
                row.querySelector('.k-new-chips').hidden = !on;
            }
            return;
        }
        const b = e.target.closest('[data-pick]');
        if (b) {
            const name = b.dataset.pick, row = b.closest('[data-row]');
            draft.picks[name] = b.dataset.value;
            for (const x of row.querySelectorAll('[data-pick]')) {
                x.setAttribute('aria-checked', String(x === b));
                x.querySelector('.k-chip').classList.toggle('picked', x === b);
            }
            row.querySelector('[data-shown]').textContent = shown(name);
            row.querySelector('[data-open]').setAttribute('aria-expanded', 'false');
            row.querySelector('.k-new-chips').hidden = true;
            row.querySelector('[data-open]').focus({ preventScroll: true });
            routeLine();
        }
    });
    form.querySelector('[data-hold-input]').addEventListener('change', (e) => { setHold(e.target.checked); toast(e.target.checked ? 'Hold to report is on for this device' : 'Hold to report is off for this device'); });
    form.querySelector('[data-file]').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
    text.addEventListener('input', () => { save(); later(); });
    text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        form.requestSubmit();
    } });
    text.addEventListener('paste', (e) => { const files = [...(e.clipboardData?.files || [])]; if (files.length) {
        e.preventDefault();
        addFiles(files);
    } });
    let depth = 0;
    const files = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    const unlight = () => { depth = 0; form.classList.remove('k-dropping'); };
    form.addEventListener('dragenter', (e) => { if (!files(e))
        return; depth++; const full = draft.shots.length >= room(); form.querySelector('[data-drop-say]').textContent = full ? `${room() === MAX_IMAGES ? 'Six' : 'Five'} screenshots is the most` : 'Drop screenshots to add'; form.classList.toggle('k-drop-full', full); form.classList.add('k-dropping'); });
    form.addEventListener('dragover', (e) => { if (!files(e))
        return; e.preventDefault(); e.dataTransfer.dropEffect = draft.shots.length >= room() ? 'none' : 'copy'; });
    form.addEventListener('dragleave', (e) => { if (files(e) && --depth <= 0)
        unlight(); });
    form.addEventListener('drop', (e) => { if (!files(e))
        return; e.preventDefault(); unlight(); addFiles(e.dataTransfer.files); });
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (sending)
            return;
        recognition?.stop();
        const words = text.value.trim(), bug = draft.mode === 'bug';
        if (!bug && !words) {
            text.focus();
            return fail('Say what you need first.');
        }
        if (bug && !draft.spot?.shot)
            return fail(draft.spot ? 'The picture of the spot is still coming. Try again in a moment.' : 'Point at what looks wrong first.');
        sending = true;
        send.disabled = true;
        send.textContent = bug ? 'Sending…' : 'Adding…';
        fail('');
        try {
            if (bug) {
                const s = draft.spot;
                const r = await api('POST', '/api/visual-flags', { ...s.report, note: words, screenshot: { data: s.shot.data, crop: s.shot.crop }, imageIds: draft.shots.map((x) => x.id) });
                draft.shots.forEach((x) => URL.revokeObjectURL(x.url));
                draft = null;
                p.close();
                toast(`Sent to ${r.owner}. It’s a ticket now.`, r.href ? { label: 'Open', run: () => navigate(r.href) } : undefined);
            }
            else {
                const k = draft.picks;
                const r = await api('POST', '/api/company/work', { ask: words, project: k.project || null, owner: k.owner || null, kind: k.kind || null, next: !!k.next, imageIds: draft.shots.map((x) => x.id) });
                draft.shots.forEach((x) => URL.revokeObjectURL(x.url));
                draft = null;
                p.close();
                toast(r.intakeMessage || 'Added. It’s in Work now.', { label: 'Open', run: () => navigate(r.intakeHref || `/apps/company/work/${r.id}`) });
            }
        }
        catch (err) {
            sending = false;
            send.disabled = false;
            send.textContent = 'Try again';
            fail(err.status === 403 ? 'Only Kaush can add tickets from here.' : err.message);
        }
    });
    paint();
    if (!cache.people)
        loadPeople().then(() => { if (panel !== p)
            return; const row = form.querySelector('[data-row="owner"]'); row.querySelector('.k-new-chips').innerHTML = chipsHtml('owner'); row.querySelector('[data-shown]').textContent = shown('owner'); }).catch(() => { });
    requestAnimationFrame(() => { if (panel === p && draft.mode === 'ask')
        text.focus({ preventScroll: true }); });
    return p;
}
