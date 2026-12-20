import { api } from './api.js';
import { brainShort, effortName, modelName } from './company.js';
import { esc, ICONS, providerMark } from './ui.js';
import { openSheet } from './phone/sheet.js';
import { leave } from './motion.js';
import { thumbRail, thumbRailHtml } from './thumb-rail.js';
export function modelHeader(model = {}) {
    const shown = model.choice || model.brain;
    const label = shown ? brainShort(shown) : 'No model set';
    const ran = model.differs && model.brain ? `Last turn ran ${brainShort(model.brain)}` : '';
    return { label, ran, note: ran || (model.confirmed && model.brain ? 'Confirmed by the last turn' : ''),
        source: model.source === 'codex' ? 'from Codex’s own record of the turn' : model.source === 'claude' ? 'from Claude’s own record of the turn' : model.source === 't3-turn' ? 'from the turn’s request in T3' : 'nothing recorded for a turn yet' };
}
const LEVELS = { minimal: 1, low: 1, medium: 2, high: 3, xhigh: 4, max: 4 };
export const effortBars = (effort) => `<span class="k-effort" aria-hidden="true">${[1, 2, 3, 4].map((n) => `<i${n <= (LEVELS[effort] || 0) ? ' class="on"' : ''}></i>`).join('')}</span>`;
const cap = (t) => effortName(String(t || ''));
const LINE = [[/opus/, 'Careful, deep work: design and the hardest builds'], [/sonnet/, 'Fast and sharp for everyday work'], [/haiku/, 'Fastest, for simple checks'],
    [/fable/, 'Slowest and deepest: hours-long research'], [/sol/, 'Builds and fixes'], [/astra/, 'Open-ended diagnosis'], [/luna/, 'Chores and upkeep']];
export const modelLine = (id) => LINE.find(([re]) => re.test(id || ''))?.[1] || '';
const EFFORT_SAY = { minimal: ['Quickest answers', '≈ ¼ the time'], low: ['Fast answers, little reasoning', '≈ ⅓ the time'], medium: ['Thinks before acting', '≈ ½ the time'], high: ['The usual depth for real work', 'Usual time'], xhigh: ['Checks its own work harder', '≈ 2× the time'], max: ['Everything it has, for the hardest calls', '≈ 4× the time'] };
const groupOf = (id) => /^claude/i.test(id) ? 'Claude' : /^gpt/i.test(id) ? 'ChatGPT' : /^gemini/i.test(id) ? 'Antigravity' : 'Other';
const chipLabel = b => b?.instanceId === 'antigravity' || /^gemini-/i.test(b?.model || '') ? brainShort(b) : modelName(b?.model);
export function modelChoices({ id, request = api }) {
    let data = null, worker = null, catalog = null, version = 0, saving = false, status = '', saved = false;
    const current = () => worker?.pending || worker?.current || null;
    const canPick = () => !!data?.canSave && !!worker && !!catalog?.configured && worker.status !== 'retired';
    const why = () => (!data ? '' : !worker ? 'This chat has no model to change.' : worker.status === 'retired' ? 'Retired: there is no next turn.'
        : !catalog?.configured ? 'This brain is switched off in Company settings.' : !data.canSave ? 'Only Kaush can change this.' : '');
    const state = () => ({ ready: !!data, canPick: canPick() && !saving, saving, models: catalog?.catalog || [], current: current(), status: status || why(), saved });
    async function load() {
        const v = ++version;
        const next = await request('GET', '/api/company/controls/models');
        if (v !== version)
            return state();
        data = next;
        worker = data.workers.find((w) => w.id === id) || null;
        catalog = data.providers.find((p) => p.id === worker?.instanceId) || null;
        return state();
    }
    const effortFor = (m, want = current()?.effort) => (!m?.efforts?.length ? null : m.efforts.some((e) => e.id === want) ? want : m.efforts.some((e) => e.id === 'high') ? 'high' : m.efforts[0].id);
    async function choose({ model = current()?.model, effort } = {}, retried = false) {
        if (saving || !canPick())
            return state();
        const m = catalog.catalog.find((x) => x.id === model);
        if (!m)
            return state();
        const pick = { model, effort: effort !== undefined && m.efforts.some((e) => e.id === effort) ? effort : effortFor(m) };
        saving = true;
        status = '';
        saved = false;
        ++version;
        try {
            const result = await request('POST', '/api/company/controls/models', { action: 'thread', revision: data.settings.revision, staffId: id, instanceId: worker.instanceId,
                model: pick.model, effort: pick.effort, optInClaude: worker.instanceId === 'claudeAgent' });
            data.settings = result.settings;
            worker.pending = result.settings.threads[worker.threadId] || { instanceId: worker.instanceId, ...pick };
            saved = true;
        }
        catch (error) {
            if (error.status === 409 && !retried) {
                saving = false;
                await load();
                return choose(pick, true);
            }
            status = `${String(error.message || 'That didn’t save').replace(/[.!]?$/, '.')} Nothing changed.`;
        }
        finally {
            saving = false;
        }
        return state();
    }
    return { load, choose, state, effortFor };
}
export function mountEmployeeModel(root, { id, person, observed, chip = false, changed = () => { }, request = api } = {}) {
    root.innerHTML = chip
        ? `<button class="k-chatbox-chip" type="button" data-hit44 data-model-open aria-haspopup="menu" aria-expanded="false"><span data-model-mark></span><span data-model-label>${person?.brain?.model ? esc(chipLabel(person.brain)) : '<i class="k-skel-pill" style="--w:5.5em" aria-hidden="true"></i>'}</span></button><button class="k-chatbox-chip" type="button" data-hit44 data-model-effort aria-haspopup="dialog" aria-expanded="false" hidden></button><span hidden data-model-note></span>`
        : `<button class="k-btn ghost ca-model-btn" type="button" data-model-open aria-haspopup="menu" aria-expanded="false"><span data-model-label>Turn model not recorded</span>${ICONS.chevron}</button>` + '<span class="k-faint" data-model-note></span>';
    const button = root.querySelector('[data-model-open]'), label = root.querySelector('[data-model-label]'), note = root.querySelector('[data-model-note]');
    const effortChip = root.querySelector('[data-model-effort]'), mark = root.querySelector('[data-model-mark]');
    let gone = false, menu = null, latest = observed || {}, employee = person || {};
    const first = () => String(employee.name || 'this agent').split(' ')[0];
    function update(model, nextPerson) {
        latest = model || {};
        employee = nextPerson || employee;
        const view = modelHeader(latest);
        if (chip) {
            const b = latest.choice || latest.brain || employee.brain;
            label.textContent = b?.model ? chipLabel(b) : employee.brain?.model ? chipLabel(employee.brain) : 'Model';
            note.hidden = !view.ran;
            note.textContent = view.ran;
            note.className = view.ran ? 'k-chatbox-note past' : '';
            mark.innerHTML = b?.model ? providerMark(b.model) : '';
            button.classList.toggle('live', latest.state === 'running');
            effortChip.hidden = !b?.effort;
            effortChip.innerHTML = b?.effort ? `${effortBars(b.effort)}<span>${esc(cap(b.effort))}</span>` : '';
            effortChip.setAttribute('aria-label', `Effort ${cap(b?.effort)}. Change it`);
        }
        else {
            label.textContent = view.label;
            note.textContent = view.note;
        }
        button.setAttribute('aria-label', `${view.label}. Change ${employee.name || 'their'} model`);
    }
    const ranLine = () => { const ran = modelHeader(latest).ran; return ran ? `<p class="em-foot">${esc(ran)}. ${esc(first())}’s next turn uses the model above.</p>` : ''; };
    function html(s, more = false) {
        const cur = s.current;
        const families = new Set(), main = [], older = [];
        for (const m of s.models) {
            const f = (m.id.match(/opus|sonnet|haiku|fable|sol|astra|luna/) || [m.id])[0];
            if (!families.has(f)) {
                families.add(f);
                main.push([m, modelLine(m.id)]);
            }
            else
                (m.id === cur?.model ? main : older).push([m, 'Older version']);
        }
        const item = ([m, line]) => `<button type="button" class="em-row" role="menuitemradio" aria-checked="${cur?.model === m.id}" data-pick-model="${esc(m.id)}"${s.canPick ? '' : ' disabled'}><span class="em-tile">${providerMark(m.id)}</span><span><b>${esc(modelName(m.id) || m.name)}</b>${line ? `<small>${esc(line)}</small>` : ''}</span><span class="em-check">${ICONS.check}</span></button>`;
        const shown = more ? [...main, ...older] : main, groups = [...new Set(shown.map(([m]) => groupOf(m.id)))];
        const models = groups.map((g) => `<p class="em-label">${g}</p>${shown.filter(([m]) => groupOf(m.id) === g).map(item).join('')}`).join('') + (older.length && !more ? `<button type="button" class="em-row em-more" data-more aria-expanded="false"><span class="em-tile">${ICONS.chevron}</span><span><b>More models</b><small>${older.length} older versions</small></span></button>` : '');
        const foot = s.status || (s.saving ? 'Saving…' : s.saved ? `Saved. ${first()} uses it from their next turn.` : `Applies from ${first()}’s next turn`);
        const week = weekMeter(cur?.model);
        return `${s.ready ? models || '<p class="em-foot">The model list isn’t available right now.</p>' : '<p class="em-label" role="status">Reading the models…</p>'}${ranLine()}<p class="em-foot"><span role="status">${esc(foot)}</span>${week}</p>`;
    }
    function effortHtml(s) {
        const levels = s.models.find((m) => m.id === s.current?.model)?.efforts || [];
        if (!s.ready || !levels.length)
            return `<p class="em-label" role="status">${s.ready ? 'This model has one effort level.' : 'Reading the levels…'}</p>`;
        const at = Math.max(0, levels.findIndex((e) => e.id === s.current?.effort)), [note, time] = EFFORT_SAY[levels[at].id] || ['', ''];
        return `<p class="em-label">Effort</p>${thumbRailHtml(levels.length, at, 'Effort')}<div class="em-say"><b data-effort-name>${esc(cap(levels[at].id))}</b><small data-effort-time>${esc(time)}</small><p data-effort-note>${esc(note)}</p></div><p class="em-foot" role="status">${esc(s.status || (s.saving ? 'Saving…' : `Applies from ${first()}’s next turn`))}</p>`;
    }
    let week = null;
    const weekMeter = (model) => { const name = groupOf(model || ''), used = name === 'Claude' ? week?.claude?.weekly : name === 'ChatGPT' ? week?.codex?.weekly : null; return Number.isFinite(used) ? `<span class="em-week"><i style="--w:${Math.round(used)}%"></i><small>${name} week ${Math.round(used)}%</small></span>` : ''; };
    function open(kind = 'model') {
        if (menu) {
            const same = menu.kind === kind;
            close();
            if (same)
                return;
        }
        if (gone)
            return;
        const choices = modelChoices({ id, request });
        const phone = document.body.classList.contains('ph');
        const box = document.createElement('div');
        box.className = kind === 'effort' ? 'em-pop em-effort' : 'em-pop';
        box.setAttribute('role', kind === 'effort' ? 'group' : 'menu');
        box.setAttribute('aria-label', `${employee.name ? `${employee.name}’s ` : ''}${kind === 'effort' ? 'effort' : 'model'}`);
        let sheet = null;
        if (phone)
            sheet = openSheet({ title: kind === 'effort' ? 'Effort' : employee.name ? `${employee.name}’s model` : 'Model', el: box, detents: [0.62, 0.92], onClose: () => { menu = null; done(); } });
        else
            document.body.append(box);
        const anchor = kind === 'effort' ? effortChip : button;
        menu = { box, sheet, choices, kind, anchor };
        anchor.setAttribute('aria-expanded', 'true');
        let dropRail = () => { };
        const draw = (focus) => {
            if (!menu || menu.box !== box)
                return;
            const s = choices.state();
            dropRail();
            dropRail = () => { };
            box.innerHTML = kind === 'effort' ? effortHtml(s) : html(s, menu.more);
            if (!phone)
                place(box, anchor);
            const rail = box.querySelector('.k-thumbrail');
            if (rail) {
                const levels = s.models.find((m) => m.id === s.current?.model)?.efforts || [];
                const say = (i) => { const [note, time] = EFFORT_SAY[levels[i].id] || ['', '']; box.querySelector('[data-effort-name]').textContent = cap(levels[i].id); box.querySelector('[data-effort-time]').textContent = time; box.querySelector('[data-effort-note]').textContent = note; effortChip.innerHTML = `${effortBars(levels[i].id)}<span>${esc(cap(levels[i].id))}</span>`; };
                dropRail = thumbRail(rail, { onMove: say, onPick: async (i) => { if (levels[i].id === s.current?.effort)
                        return; await choices.choose({ effort: levels[i].id }); draw(); if (choices.state().saved)
                        changed(); } });
                rail.focus({ preventScroll: true });
                return;
            }
            (focus && box.querySelector(focus) || box.querySelector('[aria-checked="true"]') || box.querySelector('.em-row'))?.focus({ preventScroll: true });
        };
        box.addEventListener('click', async (e) => {
            if (e.target.closest('[data-more]')) {
                menu.more = true;
                return draw('[data-more-first]');
            }
            const m = e.target.closest('[data-pick-model]');
            if (!m)
                return;
            const pick = { model: m.dataset.pickModel };
            const before = choices.state().current;
            if (before?.model === pick.model)
                return close();
            const going = choices.choose(pick);
            draw(`[data-pick-model="${CSS.escape(pick.model)}"]`);
            const s = await going;
            draw(`[data-pick-model="${CSS.escape(pick.model)}"]`);
            if (s.saved) {
                changed();
                setTimeout(close, 240);
            }
        });
        box.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                return close();
            }
            if (!['ArrowDown', 'ArrowUp'].includes(e.key))
                return;
            const items = [...box.querySelectorAll('.em-row:not([disabled])')];
            if (!items.length)
                return;
            const at = items.indexOf(document.activeElement);
            e.preventDefault();
            items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
        });
        draw();
        if (kind === 'model')
            api('GET', '/api/usage/limits').then((l) => { week = l; if (menu?.box === box)
                draw(); }, () => { });
        choices.load().then(() => draw(), (error) => { if (menu?.box === box)
            box.innerHTML = `<p class="em-foot" role="alert">${esc(error.message || 'The models couldn’t load.')}</p>`; });
        if (!phone)
            setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
    }
    function place(box, anchor = button) {
        const r = anchor.getBoundingClientRect();
        box.style.left = `${Math.max(12, Math.min(r.left, innerWidth - box.offsetWidth - 12))}px`;
        box.style.bottom = `${innerHeight - r.top + 8}px`;
    }
    function outside(e) { if (menu && !menu.box.contains(e.target) && !root.contains(e.target))
        close(); }
    function done(anchor = button) {
        document.removeEventListener('pointerdown', outside, true);
        button.setAttribute('aria-expanded', 'false');
        effortChip?.setAttribute('aria-expanded', 'false');
        if (!gone && root.isConnected)
            anchor?.focus({ preventScroll: true });
    }
    function close() {
        const m = menu;
        if (!m)
            return;
        menu = null;
        if (m.sheet)
            m.sheet.close();
        else {
            leave(m.box, { y: '6px', scale: 0.96 });
            done(m.anchor);
        }
    }
    const openModel = () => open('model'), openEffort = () => open('effort');
    button.addEventListener('click', openModel);
    effortChip?.addEventListener('click', openEffort);
    update(latest, employee);
    return { update, unmount() { gone = true; close(); button.removeEventListener('click', openModel); effortChip?.removeEventListener('click', openEffort); } };
}
