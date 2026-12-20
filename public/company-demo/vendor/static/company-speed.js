import { liveRefresh } from './live.js';
import { api } from './api.js';
import { live } from './live.js';
import { esc, ICONS, sheet } from './ui.js';
import { stableHTML } from './stable-html.js';
import { setSeats } from './seats.js';
import { planText } from './provider-plan.js';
import { settingsDraft } from './settings-draft.js';
import { priorityOrder } from './company-priorities.js';
import { settingRowHtml, wireSettingsParts } from './settings-parts.js';
const SPEED = ['crew', 'priorities', 'easeWorkDuringGames', 'gameMode', 'claudeCap', 'codexCap', 'claudeCutoffUsd', 'codexCutoffPct'];
const onOff = (v) => (v === false ? 'Off' : 'On');
const SAY = { crew: ['Crew', (v) => `${v} at once`], priorities: ['Priorities', (v) => (v?.length ? v.slice(0, 3).join(', ') + (v.length > 3 ? '…' : '') : 'Newest asks first')],
    easeWorkDuringGames: ['Ease work during games', onOff], gameMode: ['Game mode', (v) => (v === true ? 'On' : 'Off')], claudeCap: ['Claude limit', onOff], codexCap: ['ChatGPT limit', onOff],
    claudeCutoffUsd: ['Claude cutoff', (v) => (v == null ? 'default share' : `$${v}`)], codexCutoffPct: ['ChatGPT cutoff', (v) => (v == null ? '100%' : `${v}%`)] };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const money = (v, unit) => (v == null ? '–' : `${unit === '$' ? '$' : ''}${Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 })}${unit === '$' ? '' : '%'}`);
const tone = (provider) => (/chatgpt|codex/i.test(provider) ? 'codex' : /gemini|antigravity/i.test(provider) ? 'gemini' : 'claude');
const resets = (at) => (at ? `resets ${new Date(at).toLocaleDateString('en-US', { weekday: 'short' })}` : '');
function coverLine(x) {
    if (!x || !(x.queued || x.left))
        return '';
    if (!x.left)
        return 'Nothing left this week.';
    const queue = x.queued ? `${x.covered === x.queued ? 'Covers' : `Covers ${x.covered} of`} the ${plural(x.queued, 'open ticket')} (about $${x.queueCost})` : 'No open tickets';
    return `${queue}, room for about ${x.roomForMore} more.`;
}
function meter(p, forecast, settings) {
    if (p.unit === 'status')
        return `<li class="k-setting-row stack" data-key="budget-gemini"><div class="k-setting-line"><span class="k-setting-label">${esc(p.name)}<small>${esc(p.quotaHit ? 'Provider usage limit reached' : 'Google quota not reported')}</small></span></div><p class="cs-fine">${esc(p.quotaHit ? `Provider reset: ${new Date(p.resetsAt).toLocaleString()}. Work resumes automatically.` : 'Work continues until Antigravity reports a limit.')}</p></li>`;
    const key = tone(p.name), controlled = ['claude', 'codex'].includes(key);
    const capOff = key === 'claude' ? settings.claudeCap === false : key === 'codex' && settings.codexCap === false;
    if (tone(p.name) === 'claude' && settings.claudeBudget)
        p = { ...p, used: settings.claudeBudget.spent, budget: settings.claudeBudget.cap };
    if (key === 'codex')
        p = { ...p, budget: settings.chatgptReset?.stopAt ?? 100 };
    const total = Math.max(p.used || 0, p.budget || 0, p.reserveFrom || 0);
    const pct = (v) => (total ? Math.max(0, Math.min(100, (v / total) * 100)) : 0);
    const full = p.used != null && p.budget != null && p.used >= p.budget;
    const tick = !capOff && Number.isFinite(p.budget) ? `<b style="--k-setting-cutoff:${pct(p.budget)}%" aria-label="Company cutoff ${esc(money(p.budget, p.unit))}"></b>` : '';
    const amount = p.unit === '$' ? `${money(p.used, '$')} used` : `${money(p.used, '%')} used`;
    const limit = controlled ? `<button class="k-btn ghost cs-cutoff" type="button" data-edit-cutoff="${key}" aria-label="Edit ${esc(p.name)} cutoff"${settings.canSave !== true || settings.saving ? ' disabled' : ''}><span>Cutoff <span class="k-num">${esc(money(p.budget, p.unit))}</span></span>${ICONS.pencil}</button>` : `<span class="cs-fine">stops at ${esc(money(p.budget, p.unit))}</span>`;
    const control = controlled ? `<label class="k-switch-label" data-${key}-control${key === 'claude' ? ' data-cap-control' : ''}><span class="k-switch"><input type="checkbox" role="switch" data-${key}-cap aria-label="${esc(p.name)} company limit" aria-describedby="${key}-cap-note"${capOff ? '' : ' checked'}${settings.canSave !== true || settings.saving ? ' disabled' : ''}><i aria-hidden="true"></i></span></label>` : '';
    const cover = capOff ? '' : coverLine(forecast?.[tone(p.name) === 'codex' ? 'chatgpt' : 'claude']);
    return `<li class="k-setting-row stack" data-key="budget-${key}">
    <div class="k-setting-line"><span class="k-setting-label">${esc(p.name)}<small>${esc([amount, resets(p.resetsAt)].filter(Boolean).join(' · '))}</small></span>${control}</div>
    <div class="k-setting-bar${full && !capOff ? ' over' : ''}" style="--k-setting-progress:${pct(p.used)}%;--k-setting-tone:var(${key === 'codex' ? '--k-settings-green' : '--k-' + key})" role="img" aria-label="${esc(`${p.name}: ${amount} this week`)}"><i></i>${tick}</div>
    <div class="k-setting-line">${limit}<span class="k-faint">${esc(capOff ? key === 'claude' ? 'share limit off' : 'limit off' : p.state === 'in reserve' ? 'in reserve: urgent only' : p.state)}</span></div>
    <details class="k-fold cs-fine"><summary>Plan and safeguards</summary><p>${esc(planText(p.subscription))}</p><p>${esc([!capOff && p.reserveFrom != null ? `reserve from ${money(p.reserveFrom, p.unit)}` : '', cover].filter(Boolean).join(' · '))}</p></details>
    ${controlled ? `<p class="cs-fine" id="${key}-cap-note" data-${key}-note></p>` : ''}</li>`;
}
const bar = (w) => `<i class="k-skel-t" style="--w:${w}"></i>`;
const loadingMeter = (controlled) => `<li class="cs-provider" aria-hidden="true">
    <div class="cs-provider-top${controlled ? ' cs-skel-tap' : ''}"><span class="cs-provider-name">${bar('4.5em')}</span><span class="cs-amount">${bar('5em')}</span></div>
    <p class="cs-fine cs-plan">${bar('35%')}</p>
    <div class="cs-provider-top cs-cutoff-row">${controlled ? `<span class="k-btn ghost cs-cutoff">${bar('6em')}</span>` : `<span class="cs-fine">${bar('6em')}</span>`}<span class="k-skel-pill" style="--w:3.5em"></span></div>
    <div class="cs-meter"></div>
    <p class="cs-fine">${bar('60%')}</p>${controlled ? `<p class="cs-fine">${bar('45%')}</p>` : ''}</li>`;
const loadingAreas = ['30%', '22%', '38%', '26%', '34%'].map((w) => `<li aria-hidden="true"><span class="cs-prio-name">${bar(w)}</span></li>`).join('');
export function mountCompanySpeed(root, { draft = settingsDraft, onReady = () => { }, onValue = () => { } } = {}) {
    let readied = false;
    root.setAttribute('aria-busy', 'true');
    const styleReady = new Promise(resolve => {
        let css = document.querySelector('link[data-company-speed]');
        if (css?.sheet)
            return resolve();
        if (!css) {
            css = document.createElement('link');
            css.rel = 'stylesheet';
            css.href = '/company-demo/vendor/ds/company-speed.css';
            css.dataset.companySpeed = '';
            document.head.append(css);
        }
        css.addEventListener('load', resolve, { once: true });
    });
    const ready = () => { if (!readied) {
        readied = true;
        styleReady.then(() => { root.removeAttribute('aria-busy'); onReady(); });
    } };
    root.innerHTML = `<section class="company-speed" aria-label="Company speed">
    <p class="k-settings-group-foot" data-budget-permission hidden>View only · Kaush can change settings.</p>
    <div class="k-settings-group">
      <div class="k-settings-group-head"><h3 class="k-eyebrow">Crew</h3><span>Claude and ChatGPT together</span></div>
      <div class="k-settings-group-body"><div class="k-setting-seats"><div class="k-setting-line"><span class="k-setting-label">At once</span><span class="k-setting-number" data-crew-name>…</span></div><div class="k-seats" role="group" aria-label="Crew size" data-seats>${'<span class="k-seat" aria-hidden="true"></span>'.repeat(9)}</div>
      <details class="k-setting-working cs-now cs-wait" data-now><summary><span data-working-label>${bar('70%')}</span></summary><div class="cs-crew-detail"><p data-working-details></p><details class="cs-wait" data-line><summary class="cs-fine">${bar('8em')}</summary></details></div></details></div></div>
      <p class="k-settings-group-foot">Your own messages never wait.</p>
    </div>
    <div class="k-settings-group">
      <details class="cs-game-help"><summary class="k-settings-group-head"><h3 class="k-eyebrow">While you play</h3><span aria-label="About these settings">${ICONS.chevron || '⌄'}</span></summary><p class="k-settings-group-foot">Ease holds heavy jobs and unloads Jane’s local model. Agents keep working at low priority. Game mode pauses the company too; work picks up when the game closes.</p></details>
      <div class="k-settings-group-body">
      <label class="k-row wrap cs-game-row"><span class="k-row-main"><span class="k-row-title" id="game-easing-label">Ease work during games</span><span class="k-row-sub" id="game-easing-note" data-game-note><i class="k-skel-t" style="--w:14em"></i></span></span><span class="k-switch" data-game-control hidden><input type="checkbox" role="switch" data-game-easing aria-labelledby="game-easing-label" aria-describedby="game-easing-note" disabled><i aria-hidden="true"></i></span></label>
      <label class="k-row wrap cs-game-row"><span class="k-row-main"><span class="k-row-title" id="game-mode-label">Game mode</span><span class="k-row-sub" id="game-mode-note" data-game-mode-note><i class="k-skel-t" style="--w:12em"></i></span></span><span class="k-switch" data-game-mode-control hidden><input type="checkbox" role="switch" data-game-mode aria-labelledby="game-mode-label" aria-describedby="game-mode-note" disabled><i aria-hidden="true"></i></span></label>
    </div></div>
    <div class="k-settings-group">
      <div class="k-settings-group-head"><h3 class="k-eyebrow">Priorities</h3><span class="k-faint" data-prio-name>…</span></div>
      <div class="k-settings-group-body" data-prio><ol>${loadingAreas}</ol></div>
      <p class="k-settings-group-foot">When a plan has a day left this week, only your top area and new asks start.</p>
      <button type="button" class="k-btn ghost cs-prio-reset" data-prio-reset hidden>Newest asks first instead</button>
    </div>
    <div class="k-settings-group" aria-label="This week">
      <div class="k-settings-group-head"><h3 class="k-eyebrow">This week</h3></div>
      <ul class="k-settings-group-body" data-providers>${loadingMeter(true)}${loadingMeter(true)}${loadingMeter(false)}<li hidden><span data-cap-control hidden></span><p class="cs-fine" data-claude-note></p></li></ul>
      <p class="cs-fine" data-forecast-note>${bar('55%')}</p>
    </div>
    <p class="cs-fine cs-feedback" role="status" aria-live="polite"></p>
  </section>`;
    const q = (s) => root.querySelector(s);
    const seats = q('[data-seats]'), crewName = q('[data-crew-name]'), now = q('[data-now]'), line = q('[data-line]');
    const prio = q('[data-prio]'), prioName = q('[data-prio-name]'), prioReset = q('[data-prio-reset]');
    const providers = q('[data-providers]'), note = q('[data-forecast-note]');
    let cap = q('[data-claude-cap]'), capNote = q('[data-claude-note]'), editor = null;
    const feedback = q('[role=status]');
    let gone = false, saving = false, state = null, readVersion = 0, stopOrder = () => { };
    const view = (server) => {
        const v = { ...server };
        for (const k of SPEED)
            v[k] = draft.value(`speed.${k}`, server[k]);
        if (draft.has('speed.claudeCutoffUsd') && v.claudeCutoffUsd != null && server.claudeBudget)
            v.claudeBudget = { ...server.claudeBudget, cap: v.claudeCutoffUsd };
        if (draft.has('speed.codexCutoffPct'))
            v.chatgptReset = { ...server.chatgptReset, stopAt: v.codexCutoffPct ?? 100 };
        return v;
    };
    const render = (server) => {
        state = server;
        const s = view(server);
        crewName.classList.toggle('cc-changed', ['crew', 'easeWorkDuringGames', 'gameMode'].some((k) => draft.has(`speed.${k}`)));
        prioName.classList.toggle('cc-changed', draft.has('speed.priorities'));
        const gameEasing = q('[data-game-easing]');
        gameEasing.checked = s.easeWorkDuringGames !== false;
        gameEasing.disabled = s.canSave !== true || saving;
        q('[data-game-control]').hidden = false;
        q('[data-game-note]').textContent = 'Tests, releases, scans and builds wait; agents keep working.' + (gameEasing.checked ? '' : ' Off now: heavy jobs can run during games.');
        const gameMode = q('[data-game-mode]');
        gameMode.checked = s.gameMode === true;
        gameMode.disabled = s.canSave !== true || saving;
        q('[data-game-mode-control]').hidden = false;
        q('[data-game-mode-note]').textContent = 'The company pauses during games and picks up after.';
        const weeks = [...(s.providers || [])];
        for (const [name, unit] of [['Claude', '$'], ['ChatGPT', '%']])
            if (!weeks.some(p => p.name === name))
                weeks.push({ name, unit, used: null, budget: null, state: 'unknown' });
        stableHTML(providers, weeks.map(p => meter(p, s.forecast, { ...s, saving })).join(''));
        cap = q('[data-claude-cap]');
        capNote = q('[data-claude-note]');
        cap.checked = s.claudeCap !== false;
        cap.disabled = s.canSave !== true || saving;
        q('[data-cap-control]').hidden = false;
        cap.setAttribute('aria-busy', String(saving));
        const codexCap = q('[data-codex-cap]');
        codexCap.checked = s.codexCap !== false;
        codexCap.disabled = s.canSave !== true || saving;
        const budget = s.claudeBudget;
        const known = Number.isFinite(budget?.spent) && Number.isFinite(budget?.cap);
        const spend = known ? `${money(budget.spent, '$')} of ${money(budget.cap, '$')} this week` : "this week's spend is unavailable";
        const guards = 'your weekly and five-hour safeguards still stop it';
        capNote.textContent = cap.checked ? `Pauses at the company cutoff. ${s.claudeCutoffUsd == null ? `${budget?.share ?? 20}% share, calculated from usage.` : 'Custom API-value allowance.'}`
            : known && budget.spent > budget.cap ? `Off. Claude is ${money(budget.spent - budget.cap, '$')} over the share this week; ${guards}.`
                : `Off. Claude can go past the share (${spend}); ${guards}.`;
        q('[data-budget-permission]').hidden = s.canSave === true;
        q('[data-codex-note]').textContent = `${s.codexCap === false ? 'No company cutoff or reserve.' : `New work pauses at ${s.chatgptReset?.stopAt ?? 100}%.`} Free reset at ${s.chatgptReset?.at ?? 100}% when work waits.`;
        const working = s.working || [], waiting = s.waiting || [];
        crewName.textContent = String(s.crew);
        onValue(`${s.crew} at once`);
        setSeats(seats, { max: s.crewMax, n: s.crew, min: s.crewMin, disabled: saving || s.canSave !== true,
            people: working.map((w) => ({ ...w, ring: `var(--k-${tone(w.provider)})` })),
            label: (n, w) => `Crew of ${n}${w ? `, ${w.name} working here` : ''}` });
        const who = working.length ? `: ${working.map((w) => `${w.name} (${w.provider})`).join(', ')}` : '';
        const held = s.owners != null ? ` ${plural(s.owners, 'owner has', 'owners have')} open tickets.` : '';
        const stuck = (s.stuck || []).map(w => ` ${w.name} is stuck: ${w.why}.`).join('');
        q('[data-working-label]').textContent = `${working.length} working now${s.stuck?.length ? ` · ${s.stuck.length} stuck` : ''}`;
        q('[data-working-details]').textContent = (who ? who.slice(2) : 'No agent is working.') + held + stuck;
        const open = line.open;
        stableHTML(line, waiting.length ? `<summary class="cs-fine">${plural(waiting.length, 'waiting to start', 'waiting to start')}</summary><ol>${waiting.map((w) => `<li><span class="cs-wait-who"><strong>${esc(w.name)}</strong> <span class="k-muted">· ${esc(w.what)}${w.minutes ? ` · ${w.minutes} min` : ''}</span></span><span class="cs-wait-why">${esc(w.why)}</span></li>`).join('')}</ol>` : '<summary class="cs-fine">Nobody is waiting to start.</summary>');
        line.open = open && waiting.length > 0;
        const ranked = s.priorities || [];
        prioName.textContent = ranked.length ? `${ranked[0]} first` : 'Newest asks first';
        prio.classList.toggle('flat', !ranked.length);
        stopOrder();
        stableHTML(prio, settingRowHtml({ kind: 'order', id: 'priorities', label: 'Area priorities', options: priorityOrder(s) }));
        for (const button of prio.querySelectorAll('button'))
            button.disabled = saving || s.canSave !== true;
        stopOrder = wireSettingsParts(prio, { onChange: (_, priorities) => save({ priorities }) });
        prioReset.hidden = !ranked.length;
        note.textContent = s.forecast ? `Coverage comes from what tickets actually cost to ship${s.forecast.overheadShare != null ? `, with ${s.forecast.overheadShare}% overhead` : ''}.` : '';
    };
    const LAST = 'kos.speed.last';
    const keep = (s) => { try {
        localStorage.setItem(LAST, JSON.stringify(s));
    }
    catch { } };
    try {
        const last = JSON.parse(localStorage.getItem(LAST) || sessionStorage.getItem(LAST) || 'null');
        if (last?.areas)
            render({ ...last, canSave: false });
    }
    catch { }
    const load = () => {
        if (saving)
            return;
        const version = ++readVersion;
        return api('GET', '/api/company/speed').then((s) => { if (!gone && !saving && version === readVersion) {
            render(s);
            keep(s);
        } ready(); }, (e) => {
            ready();
            if (!gone && !state && version === readVersion) {
                capNote.textContent = 'Budget settings are unavailable. Try reopening Settings.';
                q('[data-game-note]').textContent = 'Settings are unavailable. Try reopening Settings.';
                stableHTML(providers, '<li class="cs-fine">Speed is unavailable right now.</li>');
                feedback.textContent = e.message;
            }
        });
    };
    const save = async (change) => {
        if (!state || state.canSave !== true)
            return false;
        for (const [k, to] of Object.entries(change)) {
            const [label, say] = SAY[k];
            draft.set(`speed.${k}`, { group: 'speed', label, from: state[k] ?? null, to, fromText: say(state[k]), toText: say(to), data: { key: k } });
        }
        return true;
    };
    const stopSaver = draft.saver('speed', async (entries) => {
        const next = await api('POST', '/api/company/speed', Object.fromEntries(entries.map((e) => [e.data.key, e.to])));
        if (!gone) {
            ++readVersion;
            render(next);
        }
        return [];
    });
    const stopDraft = draft.on(() => { if (!gone && state)
        render(state); });
    const editCutoff = (provider) => {
        if (!state || state.canSave !== true || editor)
            return;
        const claude = provider === 'claude', name = claude ? 'Claude' : 'ChatGPT';
        const current = claude ? view(state).claudeBudget?.cap : view(state).chatgptReset?.stopAt ?? 100;
        editor = sheet(`${name} cutoff`, `<form data-cutoff-form class="cs-cutoff-form"><label class="k-field"><span>${claude ? 'Company allowance · API-equivalent dollars' : 'Weekly usage · percent'}</span><input class="k-input k-num" name="cutoff" aria-label="${name} cutoff" type="number" min="0" max="${claude ? 1000000 : 100}" step="0.01" inputmode="decimal" value="${Number.isFinite(current) ? current : ''}" required></label><p class="cs-fine">${claude ? 'This is a company usage allowance, not a charge. Your weekly and five-hour safeguards still apply.' : 'The company pauses new work here while the limit is on. Free resets stay at 100%; provider limits still apply.'}</p><p class="cs-fine">This adds to your changes. Save in Settings to apply.</p><p class="cs-fine" role="status" data-cutoff-error></p><div class="cs-editor-actions"><button class="k-btn ghost" type="button" data-cutoff-cancel>Cancel</button><button class="k-btn primary" type="submit">Add to changes</button></div>${claude ? '<button class="k-btn ghost" type="button" data-cutoff-default>Use calculated 20% share</button>' : ''}</form>`, { onClose: () => { editor = null; if (!gone)
                q(`[data-edit-cutoff="${provider}"]`)?.focus(); } });
        const active = editor, form = active.body.querySelector('form'), input = form.elements.cutoff;
        const submit = async (value) => {
            form.querySelectorAll('button').forEach(b => { b.disabled = true; });
            input.disabled = true;
            const ok = await save({ [claude ? 'claudeCutoffUsd' : 'codexCutoffPct']: value });
            if (ok)
                active.close();
            else if (!gone && editor === active) {
                form.querySelectorAll('button').forEach(b => { b.disabled = false; });
                input.disabled = false;
                form.querySelector('[data-cutoff-error]').textContent = feedback.textContent;
            }
        };
        form.addEventListener('submit', e => { e.preventDefault(); if (!input.disabled && form.reportValidity())
            submit(Number(input.value)); });
        form.querySelector('[data-cutoff-cancel]').addEventListener('click', () => active.close());
        form.querySelector('[data-cutoff-default]')?.addEventListener('click', () => submit(null));
        input.focus();
        input.select();
    };
    const click = (e) => {
        const edit = e.target.closest('[data-edit-cutoff]');
        if (edit)
            return editCutoff(edit.dataset.editCutoff);
        const seat = e.target.closest('[data-seat]');
        if (seat && state && Number(seat.dataset.seat) !== view(state).crew && Number(seat.dataset.seat) >= (state?.crewMin ?? 1))
            return save({ crew: Number(seat.dataset.seat) });
        if (e.target.closest('[data-prio-reset]'))
            save({ priorities: [] });
    };
    root.addEventListener('click', click);
    const change = (event) => {
        const key = event.target.matches('[data-game-easing]') ? 'easeWorkDuringGames' : event.target.matches('[data-game-mode]') ? 'gameMode' : event.target.matches('[data-claude-cap]') ? 'claudeCap' : event.target.matches('[data-codex-cap]') ? 'codexCap' : null;
        if (!key)
            return;
        if (!state || state.canSave !== true) {
            event.target.checked = state ? (key === 'gameMode' ? view(state)[key] === true : view(state)[key] !== false) : key !== 'gameMode';
            return;
        }
        save({ [key]: event.target.checked });
    };
    root.addEventListener('change', change);
    const off = live.on('company', (event) => { if (!gone && !saving && event.type === 'speed' && event.areas) {
        ++readVersion;
        render({ ...event, canSave: state?.canSave === true });
    } });
    const timer = liveRefresh(() => { if (!document.hidden)
        load(); }, '/api/company/speed');
    load();
    return () => { gone = true; stopOrder(); stopSaver(); stopDraft(); editor?.close(); off(); timer?.(); root.removeEventListener('click', click); root.removeEventListener('change', change); };
}
