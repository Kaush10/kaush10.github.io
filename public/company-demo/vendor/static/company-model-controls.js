import { api } from './api.js';
import { esc } from './ui.js';
import { settingsDraft } from './settings-draft.js';
import { settingsLoading, modelsIntro } from './company-settings-loading.js';
import { effortName, modelName as idName } from './company.js';
let formMemory = null;
export function mountModels(root, status, { draft = settingsDraft, onReady = () => { } } = {}) {
    let gone = false, data = null, version = 0, readied = false;
    root.setAttribute('aria-busy', 'true');
    root.innerHTML = settingsLoading('models');
    const loading = root.firstElementChild;
    const favorites = document.createElement('details'), selection = document.createElement('section');
    root.append(selection, favorites);
    selection.hidden = favorites.hidden = true;
    favorites.className = 'k-fold';
    favorites.innerHTML = '<summary>Favorite models</summary><div data-favorites></div>';
    const favoriteBody = favorites.querySelector('[data-favorites]');
    const pickRow = (name, label) => `<li><label class="k-ledger-label" for="cc-model-${name}">${label}</label><select class="k-input" id="cc-model-${name}" name="${name}"></select></li>`;
    selection.className = 'k-group';
    selection.innerHTML = `<div class="k-group-head"><span class="k-eyebrow">Next work</span></div><form class="cc-model-form"><ul class="k-ledger">${pickRow('target', 'Apply to')}${pickRow('provider', 'Provider')}${pickRow('model', 'Model')}${pickRow('effort', 'Effort')}<li data-optin hidden><label class="k-ledger-label" for="cc-model-optin">Use Claude backup for this choice</label><span class="k-switch"><input type="checkbox" id="cc-model-optin" name="optInClaude" role="switch"><i aria-hidden="true"></i></span></li></ul><p class="k-group-foot" data-current></p><p class="k-group-foot">${modelsIntro}</p></form>`;
    const form = selection.querySelector('form'), current = selection.querySelector('[data-current]');
    const selectedTarget = () => data?.workers.find(w => `thread:${w.id}` === form.elements.target.value) || data?.roles.find(r => `default:${r.id}` === form.elements.target.value);
    const starred = (p, m) => draft.value(`models.fav:${p}:${m}`, data.settings.favorites.includes(`${p}:${m}`));
    const modelName = (instanceId, id) => { const n = idName(id); return n !== id ? n : data.providers.find(p => p.id === instanceId)?.catalog.find(m => m.id === id)?.name || id; };
    const say = (c) => c ? [modelName(c.instanceId, c.model), effortName(c.effort)].filter(Boolean).join(' · ') : 'nothing chosen';
    function models(reset = false) {
        const p = data.providers.find(p => p.id === form.elements.provider.value), selected = form.elements.model.value;
        const items = [...(p?.catalog || [])].sort((a, b) => Number(starred(p.id, b.id)) - Number(starred(p.id, a.id)));
        form.elements.model.innerHTML = items.map(m => `<option value="${esc(m.id)}">${starred(p.id, m.id) ? '★ ' : ''}${esc(modelName(p.id, m.id))}</option>`).join('');
        if (!reset && items.some(m => m.id === selected))
            form.elements.model.value = selected;
        efforts();
        form.querySelector('[data-optin]').hidden = p?.id !== 'claudeAgent';
    }
    function efforts() {
        const p = data.providers.find(p => p.id === form.elements.provider.value), m = p?.catalog.find(m => m.id === form.elements.model.value), prior = form.elements.effort.value;
        form.elements.effort.innerHTML = (m?.efforts || []).map(e => `<option value="${esc(e.id)}">${esc(effortName(e.id))}</option>`).join('') || '<option value="">No effort setting</option>';
        if (m?.efforts.some(e => e.id === prior))
            form.elements.effort.value = prior;
    }
    const draftId = () => `models.${form.elements.target.value}`;
    function line() {
        const t = selectedTarget(), saved = t?.pending || t?.saved || t?.current, mine = draft.has(draftId()) ? draft.entries().find(e => e.id === draftId()) : null;
        const now = t?.running && t.current, differs = now && saved && (now.model !== saved.model || (now.effort || null) !== (saved.effort || null));
        current.textContent = mine ? '' : !saved ? 'Nothing chosen yet.' : differs ? `${say(now)} until their next turn.` : '';
    }
    function target() {
        const t = selectedTarget(), saved = t?.pending || t?.saved || t?.current, mine = draft.entries().find(e => e.id === draftId())?.data.body, choice = mine || saved;
        form.elements.provider.innerHTML = data.providers.filter(p => !form.elements.target.value.startsWith('thread:') || p.id === t?.instanceId).map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
        if (choice)
            form.elements.provider.value = choice.instanceId;
        models(true);
        if (choice) {
            form.elements.model.value = choice.model;
            efforts();
            form.elements.effort.value = choice.effort || '';
        }
        form.elements.optInClaude.checked = !!mine?.optInClaude;
        line();
    }
    function pick() {
        if (!data?.canSave)
            return;
        const t = selectedTarget(), saved = t?.pending || t?.saved || t?.current, [action, id] = form.elements.target.value.split(':');
        const body = { action, ...(action === 'thread' ? { staffId: id } : { role: id }), instanceId: form.elements.provider.value, model: form.elements.model.value, effort: form.elements.effort.value || null, optInClaude: form.elements.optInClaude.checked };
        const from = saved ? { instanceId: saved.instanceId, model: saved.model, effort: saved.effort || null, optInClaude: false } : null, to = { instanceId: body.instanceId, model: body.model, effort: body.effort, optInClaude: body.optInClaude };
        draft.set(draftId(), { group: 'models', label: `${t?.name || id} model`, from, to, fromText: say(saved), toText: say(body), data: { body } });
    }
    function drawFavorites() {
        const focused = favorites.contains(document.activeElement) ? { model: document.activeElement.dataset.star, provider: document.activeElement.dataset.provider } : null;
        favorites.querySelector('summary').textContent = `Favorite models · ${data.providers.reduce((n, p) => n + p.catalog.filter(m => starred(p.id, m.id)).length, 0)} starred`;
        favoriteBody.innerHTML = `<p class="k-group-foot">Favorites are shortcuts. A reported catalog does not prove model access.</p>${data.providers.map(p => `<section class="k-group"><div class="k-group-head"><span class="k-eyebrow">${esc(p.name)}</span></div><ul class="k-ledger">${[...p.catalog].sort((a, b) => Number(starred(p.id, b.id)) - Number(starred(p.id, a.id))).map(m => `<li><span class="k-ledger-label">${esc(m.name)}${draft.has(`models.fav:${p.id}:${m.id}`) ? ' <i class="cc-dot" aria-label="changed"></i>' : ''}</span><button class="k-btn ghost" type="button" style="min-width:44px;min-height:44px" data-star="${esc(m.id)}" data-provider="${p.id}" aria-label="Favorite ${esc(m.name)}" aria-pressed="${starred(p.id, m.id)}" ${data.canSave ? '' : 'disabled'}>${starred(p.id, m.id) ? '★' : '☆'}</button></li>`).join('')}</ul></section>`).join('')}`;
        if (focused)
            favorites.querySelector(`[data-star="${focused.model}"][data-provider="${focused.provider}"]`)?.focus({ preventScroll: true });
    }
    async function load(initial = false) {
        const seq = ++version;
        try {
            const next = await api('GET', '/api/company/controls/models');
            if (gone || seq !== version)
                return;
            data = next;
            drawFavorites();
            if (initial) {
                form.elements.target.innerHTML = `<optgroup label="Role defaults">${data.roles.map(r => `<option value="default:${r.id}">${esc(r.name)}</option>`).join('')}</optgroup><optgroup label="Existing colleagues">${data.workers.map(w => `<option value="thread:${w.id}">${esc(w.name)}</option>`).join('')}</optgroup>`;
                if (formMemory)
                    form.elements.target.value = formMemory;
                target();
            }
            else
                line();
            for (const el of form.elements)
                el.disabled = !data.canSave && el.name !== 'target';
            status.textContent = data.canSave ? '' : 'View only · Kaush can change settings.';
        }
        catch (error) {
            if (!gone)
                status.textContent = error.message;
        }
        finally {
            if (!gone && seq === version) {
                loading.remove();
                selection.hidden = false;
                form.hidden = !data;
                favorites.hidden = !data;
                root.removeAttribute('aria-busy');
                if (!readied) {
                    readied = true;
                    onReady();
                }
            }
        }
    }
    const stopSaver = draft.saver('models', async (entries) => {
        const errors = [];
        for (const e of entries) {
            try {
                await api('POST', '/api/company/controls/models', { ...e.data.body, revision: data.settings.revision });
            }
            catch (error) {
                errors.push({ id: e.id, error: error.status === 409 ? 'Changed elsewhere first. Check it and save again.' : error.message });
            }
            await load();
        }
        return errors;
    });
    const stopDraft = draft.on(() => { if (!gone && data) {
        drawFavorites();
        line();
    } });
    favorites.addEventListener('click', e => {
        const b = e.target.closest('[data-star]');
        if (!b || b.disabled || !data)
            return;
        const p = b.dataset.provider, m = b.dataset.star, saved = data.settings.favorites.includes(`${p}:${m}`), to = !starred(p, m);
        draft.set(`models.fav:${p}:${m}`, { group: 'models', label: `${modelName(p, m)} favorite`, from: saved, to, fromText: saved ? 'starred' : 'not starred', toText: to ? 'starred' : 'not starred', data: { body: { action: 'favorite', instanceId: p, model: m, starred: to } } });
    });
    form.elements.target.addEventListener('change', target);
    form.elements.provider.addEventListener('change', () => { models(true); pick(); });
    form.elements.model.addEventListener('change', () => { efforts(); pick(); });
    form.elements.effort.addEventListener('change', pick);
    form.elements.optInClaude.addEventListener('change', pick);
    form.addEventListener('submit', e => e.preventDefault());
    const refresh = document.createElement('button');
    refresh.className = 'k-btn ghost';
    refresh.type = 'button';
    refresh.textContent = 'Read latest saved choices';
    refresh.addEventListener('click', () => load(!data));
    const actions = document.createElement('div');
    actions.className = 'k-actions';
    actions.append(refresh);
    selection.append(actions);
    load(true);
    return () => { formMemory = form.elements.target.value; gone = true; stopSaver(); stopDraft(); };
}
