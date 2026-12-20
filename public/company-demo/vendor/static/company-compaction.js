import { liveRefresh } from './live.js';
import { api } from './api.js';
import { esc, avatar } from './ui.js';
import { settingsDraft } from './settings-draft.js';
import { settingsLoading } from './company-settings-loading.js';
import { modelName } from './company.js';
const shownName = m => { const n = modelName(m.id); return n !== m.id ? n : m.name; };
import { stableHTML } from './stable-html.js';
const selected = new Map();
const count = n => new Intl.NumberFormat().format(n);
const short = n => n >= 1e6 ? `${+(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${+(n / 1e3).toFixed(1)}k` : count(n);
const key = (provider, model) => `${provider}:${model}`;
export function mountCompaction(root, status, { request = api, draft: settings = settingsDraft, onReady = () => { }, onValue = () => { } } = {}) {
    const revisions = new Map(), redraws = new Set(), names = new Map(), employeeLists = new WeakMap();
    const draftId = (provider, model) => `compaction.${key(provider, model)}`;
    const tokensText = v => (v == null ? 'provider default' : `${short(Number(v))} tokens`);
    let gone = false, version = 0, saves = 0, checking = false, canSave = false;
    root.setAttribute('aria-busy', 'true');
    root.innerHTML = settingsLoading('compaction');
    const editor = document.createElement('div');
    editor.innerHTML = '<div data-providers></div>';
    const providers = editor.querySelector('[data-providers]');
    let shown = false, readied = false;
    const show = () => { if (!shown) {
        root.replaceChildren(...editor.childNodes);
        shown = true;
    } };
    function section(provider, canSave) {
        const block = document.createElement('section');
        block.className = 'k-group cc-memory';
        const head = `<div class="k-group-head"><span class="k-eyebrow">${esc(provider.name)}</span></div>`, id = `cc-memory-${esc(provider.provider)}`;
        if (provider.error) {
            block.innerHTML = `${head}<p role="status">${esc(provider.error)}</p>`;
            return block;
        }
        block.innerHTML = `${head}<form class="cc-compaction-form">
      <fieldset class="cc-compaction-fields"><ul class="k-ledger"><li data-model-label><label class="k-ledger-label" for="${id}-model">Model</label><select class="k-input" id="${id}-model" name="model">${provider.models.map(m => `<option value="${esc(m.id)}">${esc(shownName(m))}</option>`).join('')}</select></li>
      <li class="k-ledger-range"><label class="k-ledger-label" for="${id}-range">Summarize after</label><output class="k-num" data-threshold></output>
      <input class="k-range" id="${id}-range" type="range" name="range" step="1" aria-label="Summarize after, in tokens"></li></ul>
      ${provider.provider === 'claudeAgent' ? '<p class="k-group-foot">Applies to all Claude chats</p>' : ''}
      <details class="k-fold"><summary>Exact value, limits and timing</summary><label>Exact token count<input class="k-input" type="number" inputmode="numeric" name="tokens" step="1" required></label><p class="k-muted" data-saved></p><p class="k-muted" data-limit></p><p class="k-muted">${esc(provider.timing)}</p></details>
      </fieldset><p role="status" data-result></p></form>
      <div data-employees${provider.provider === 'claudeAgent' ? ' class="cc-employees-loading"' : ''}></div>`;
        const form = block.querySelector('form'), fields = form.querySelector('fieldset');
        const result = form.querySelector('[data-result]'), model = form.elements.model;
        model.value = selected.get(provider.provider) || (provider.models.some(m => m.id === 'gpt-6.1-sol') ? 'gpt-6.1-sol' : provider.models[0].id);
        if (!model.value)
            model.value = provider.models[0].id;
        if (provider.models.length === 1 || provider.provider === 'claudeAgent')
            form.querySelector('[data-model-label]').hidden = true;
        const current = () => provider.models.find(m => m.id === model.value);
        function draw() {
            const row = current(), value = settings.value(draftId(provider.provider, row.id), row.tokens ?? row.min);
            for (const name of ['tokens', 'range']) {
                const input = form.elements[name];
                input.min = row.min;
                input.max = row.max;
                input.value = value;
                input.setAttribute('aria-label', `Summarize ${row.name} after this many tokens`);
            }
            form.querySelector('[data-saved]').textContent = row.tokens == null ? 'Saved: provider default.' : `Saved: ${count(row.tokens)} tokens.`;
            form.querySelector('[data-limit]').textContent = provider.provider === 'codex'
                ? `Available: ${count(row.max)} tokens${row.percent < 100 ? ` after Codex’s ${100 - row.percent}% reserve` : ''}. Local context ceiling: ${count(row.windowMax)}${row.modelMax ? `; model context: ${count(row.modelMax)}` : ''}.`
                : `Shared across Claude chats. Available range: ${count(row.min)}–${count(row.max)} tokens.`;
            form.elements.range.setAttribute('aria-valuetext', `${count(Number(value))} tokens`);
            form.querySelector('[data-threshold]').textContent = `${short(Number(value))} tokens`;
            if (provider.provider === 'claudeAgent')
                onValue(short(Number(value)));
        }
        function draft(event) {
            const value = event.target.value, row = current();
            form.elements[event.target.name === 'range' ? 'tokens' : 'range'].value = value;
            form.elements.range.setAttribute('aria-valuetext', `${count(Number(value))} tokens`);
            form.querySelector('[data-threshold]').textContent = value ? `${short(Number(value))} tokens` : 'Choose a token count';
            if (!canSave || !form.elements.tokens.checkValidity())
                return;
            settings.set(draftId(provider.provider, row.id), { group: 'compaction', label: `${row.name} memory`, from: row.tokens ?? null, to: Number(value),
                fromText: tokensText(row.tokens), toText: tokensText(value), data: { provider: provider.provider, model: row.id } });
            result.textContent = settings.has(draftId(provider.provider, row.id)) ? 'Saves with Settings.' : '';
        }
        form.elements.tokens.addEventListener('input', draft);
        form.elements.range.addEventListener('input', draft);
        model.addEventListener('change', () => { selected.set(provider.provider, model.value); result.textContent = ''; draw(); });
        form.addEventListener('submit', event => event.preventDefault());
        revisions.set(provider.provider, provider.revision);
        names.set(provider.provider, provider.name);
        redraws.add(draw);
        block.dataset.provider = provider.provider;
        fields.disabled = !canSave;
        draw();
        drawEmployees(block.querySelector('[data-employees]'), provider, canSave);
        return block;
    }
    function drawEmployees(container, provider, canSave) {
        const employees = provider.employees || [];
        const open = container.querySelector('details')?.open;
        const focused = container.contains(document.activeElement) ? document.activeElement : null;
        stableHTML(container, employees.length ? `<details class="k-fold"${open ? ' open' : ''}><summary>Using this setting · ${employees.length} ${employees.length === 1 ? 'agent' : 'agents'}</summary><ul class="k-list">${employees.map(e => `<li class="k-row wrap" data-key="${esc(e.id)}">${avatar({ id: e.id, name: e.name }, { size: 'sm' })}<div class="k-row-main"><div class="k-row-title">${esc(e.name)}</div><div class="k-row-sub">${esc(e.label)}${e.tokens == null ? '' : ` · ${short(e.tokens)} tokens`}</div>${e.state === 'applied' ? `<div class="k-row-sub">${esc(e.evidence || '')}</div>` : `<div class="k-row-sub">${esc(e.reason || 'Ready to pause and resume this conversation.')}</div>`}</div>${canSave && e.state !== 'applied' ? `<button type="button" class="k-btn ghost" data-apply="${esc(e.id)}" aria-label="Apply compaction now for ${esc(e.name)}" ${e.canApply ? '' : 'disabled'}>Apply now</button>` : ''}</li>`).join('')}</ul><p role="status" data-apply-result data-k-own></p></details>` : provider.applicationError ? `<p role="status">${esc(provider.applicationError)}</p>` : '');
        if (provider.provider === 'claudeAgent' && !employees.length && !provider.applicationError)
            stableHTML(container, '<p class="k-muted cc-employee-status" role="status">Reading who uses this setting…</p>');
        if (!employeeLists.has(container))
            container.addEventListener('click', async (event) => {
                const button = event.target.closest('[data-apply]');
                if (!button || !container.contains(button) || button.disabled || gone || saves)
                    return;
                const result = container.querySelector('[data-apply-result]');
                saves++;
                version++;
                refresh.disabled = true;
                button.disabled = true;
                result.textContent = 'Pausing and resuming…';
                try {
                    const response = await request('POST', '/api/company/controls/compaction/apply', { employeeId: button.dataset.apply, tokens: employeeLists.get(container).find(e => e.id === button.dataset.apply)?.tokens });
                    if (!gone)
                        result.textContent = response.message;
                }
                catch (error) {
                    if (!gone)
                        result.textContent = error.message;
                }
                finally {
                    saves--;
                    if (!gone) {
                        refresh.disabled = saves > 0;
                        button.disabled = false;
                    }
                }
            });
        employeeLists.set(container, employees);
        if (focused?.isConnected && document.activeElement !== focused)
            focused.focus({ preventScroll: true });
    }
    async function load() {
        if (saves)
            return;
        const seq = ++version;
        try {
            const data = await request('GET', '/api/company/controls/compaction');
            if (gone || seq !== version)
                return;
            canSave = data.canSave;
            redraws.clear();
            providers.replaceChildren(...data.providers.map(p => section(p, data.canSave)));
            show();
            status.textContent = data.canSave ? '' : 'View only · Kaush can change settings.';
            refreshEmployees();
        }
        catch (error) {
            if (!gone && seq === version) {
                show();
                status.textContent = error.message;
            }
        }
        finally {
            if (!gone && seq === version) {
                root.removeAttribute('aria-busy');
                if (!readied) {
                    readied = true;
                    onReady();
                }
            }
        }
    }
    const refresh = document.createElement('button');
    refresh.className = 'k-btn ghost';
    refresh.type = 'button';
    refresh.textContent = 'Read latest saved values';
    refresh.addEventListener('click', load);
    const actions = document.createElement('div');
    actions.className = 'k-actions';
    actions.append(refresh);
    editor.append(actions);
    async function refreshEmployees() {
        if (gone || saves || checking || document.hidden)
            return;
        checking = true;
        const seq = version;
        try {
            const data = await request('GET', '/api/company/controls/compaction/employees');
            if (gone || saves || seq !== version)
                return;
            const block = [...providers.children].find(b => b.dataset.provider === 'claudeAgent');
            if (block) {
                const container = block.querySelector('[data-employees]');
                drawEmployees(container, { ...data, provider: 'claudeAgent' }, canSave);
                if (!data.employees?.length && !data.applicationError)
                    stableHTML(container, '<p class="k-muted cc-employee-status" role="status">Nobody uses this setting yet.</p>');
            }
        }
        catch {
            const container = providers.querySelector('[data-employees]');
            if (!gone && container && !container.querySelector('details'))
                stableHTML(container, '<p class="k-notice stale cc-employee-status" role="status"><span>Couldn’t check who uses this setting. Read latest values to try again.</span></p>');
        }
        finally {
            checking = false;
        }
    }
    const timer = liveRefresh(refreshEmployees, '/api/company/controls/compaction/employees');
    const stopSaver = settings.saver('compaction', async (entries) => {
        const errors = [];
        for (const e of entries) {
            try {
                const saved = await request('POST', '/api/company/controls/compaction', { provider: e.data.provider, model: e.data.model, tokens: e.to, revision: revisions.get(e.data.provider) });
                revisions.set(e.data.provider, saved.provider?.revision ?? revisions.get(e.data.provider));
            }
            catch (error) {
                errors.push({ id: e.id, error: error.status === 409 ? 'Changed elsewhere first. Check it and save again.' : error.message });
            }
        }
        await load();
        return errors;
    });
    const stopDraft = settings.on(() => { if (!gone)
        for (const draw of redraws)
            draw(); });
    load();
    return () => { gone = true; timer?.(); stopSaver(); stopDraft(); };
}
