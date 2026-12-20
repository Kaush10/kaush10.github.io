import { liveRefresh } from './live.js';
import { COMPANY_SETTINGS_ROOMS } from './screen-registry.js';
import { api } from './api.js';
import { esc, sheet, toast, ICONS } from './ui.js';
import { settingsDraft } from './settings-draft.js';
import { mark } from './providers.js';
import { mountCompanySpeed } from './company-speed.js';
import { stableHTML } from './stable-html.js';
import { settingsLoading } from './company-settings-loading.js';
import { glassSidebar } from './glass-sidebar.js';
import { syncFrameMarks } from './frame-marks.js';
import { connectionTools } from './company-connections-tools.js';
import { settingsSectionsHtml, settingsGroupHtml, settingTileHtml, settingIcon, settingRingHtml, settingsSearchHtml, mountSettingsSearch, mountSettingsHeader } from './settings-parts.js';
import { mountSettingsContent } from './settings-content.js';
const labels = { speed: 'Speed', connections: 'Connections', models: 'Models', compaction: 'Memory', storage: 'Storage', github: 'GitHub' };
const roomIcons = { speed: 'speed', models: 'models', compaction: 'memory', storage: 'cube', connections: 'link', github: 'git' };
const roomTones = { speed: '--k-claude', models: '--k-settings-models', compaction: '--k-settings-cyan', storage: '--k-settings-cyan', connections: '--k-settings-connections', github: '--k-settings-github' };
const time = at => at ? new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'No recorded check';
const MARK = { codex: 'codex', claudeAgent: 'claude', antigravity: 'gemini' };
const healthShort = { passed: 'Check passed', rejected: 'Sign-in rejected', stale: 'Check out of date', unknown: 'Not verified' };
const healthLabel = { passed: 'Provider check passed', rejected: 'Authentication rejected', stale: 'Check is out of date', unknown: 'Not verified' };
const row = (name, text, detail) => `<li><span class="k-ledger-label">${esc(name)}${detail ? `<small>${esc(detail)}</small>` : ''}</span><span class="k-ledger-value">${esc(text)}</span></li>`;
function connection(p) {
    const states = { running: 'Work in progress', completed: 'Turn completed', error: 'Turn failed', failed: 'Turn failed', interrupted: 'Turn interrupted', unknown: 'Result unknown' };
    const tone = { passed: 'ok', rejected: 'bad' }[p.health.state] || 'idle';
    return `<div class="k-row wrap"><details class="k-fold cc-provider k-row-main" data-keep="card:${esc(p.id)}"><summary><h3>${mark(MARK[p.id] || 'claude')}${esc(p.name)}</h3><span class="k-signal cc-health ${tone}">${esc(healthShort[p.health.state] || 'Not verified')}</span></summary><ul class="k-ledger">
    ${row('Configured', p.configured === null ? 'Unknown' : p.configured ? 'Enabled in T3' : 'Disabled in T3', '')}
    ${row('Provider health', healthLabel[p.health.state], `${p.health.source} · ${time(p.health.at)}${p.health.fresh ? ' · recent' : ' · not a fresh verification'}`)}
    ${row('Latest worker result', p.latestResult ? `${p.latestResult.person} · ${states[p.latestResult.state]}` : 'No current worker result recorded', p.latestResult ? `${time(p.latestResult.at)} · ${p.latestResult.source}` : 'Worker results are separate from provider checks')}
    </ul><details class="k-fold" data-keep="more:${esc(p.id)}"><summary>Success, failure & recovery details</summary><ul class="k-ledger dense">
    ${p.latestSuccess ? row('Last successful turn', `${p.latestSuccess.person} completed a turn`, `${time(p.latestSuccess.at)} · proves that recorded turn only`) : row('Successful company turns', 'None recorded', '')}
    ${p.latestFailure ? row('Latest failure', p.latestFailure.label, time(p.latestFailure.at)) : row('Current worker failures', 'None recorded', '')}
    ${p.recovery.map(r => row(r.person, r.state === 'exhausted' ? 'Recovery exhausted' : r.state.replaceAll('-', ' '), `${r.attempts} attempts in the last hour · ${time(r.at)}`)).join('') || row('Recovery attempts', 'None recorded', '')}</ul></details></details></div>`;
}
const SECTIONS = COMPANY_SETTINGS_ROOMS;
const values = { models: 'Role defaults', compaction: 'Not read', connections: 'Not checked', github: 'Not checked' }, states = { connections: 'off', github: 'off' };
const connectionState = providers => providers.some(p => p.health.state === 'rejected') ? 'warn' : providers.length && providers.every(p => p.health.state === 'passed') ? 'ok' : 'off';
const githubState = data => data.attempt?.state === 'failed' ? 'warn' : data.account?.state === 'signed-in' ? 'ok' : 'off';
const connectionsValue = providers => {
    if (!providers.length)
        return 'Not checked';
    const rejected = providers.filter(p => p.health.state === 'rejected').length, passed = providers.filter(p => p.health.state === 'passed').length;
    return rejected ? `${rejected} rejected` : passed === providers.length ? 'All passed' : `${passed} of ${providers.length} passed`;
};
function saveBar(bar, draft) {
    let armed = 0;
    const draw = () => {
        const n = draft.size, failed = draft.entries().filter(e => e.error).length;
        bar.hidden = !n;
        if (!n)
            return;
        bar.innerHTML = `<button type="button" class="k-savebar-count" data-review aria-haspopup="dialog">${failed ? `${failed} ${failed === 1 ? 'change' : 'changes'} didn’t save` : `${n} ${n === 1 ? 'change' : 'changes'}`}</button>
      <span class="k-savebar-acts"><button type="button" class="k-btn ghost" data-discard${draft.saving ? ' disabled' : ''}>${armed ? 'Discard all?' : 'Discard'}</button><button type="button" class="k-btn primary" data-save${draft.saving ? ' disabled' : ''}>${draft.saving ? 'Saving…' : failed ? 'Retry' : 'Save'}</button></span>`;
        bar.classList.toggle('bad', !!failed);
    };
    let review = null;
    const list = () => `<ul class="k-savebar-list">${draft.entries().map(e => `<li><div><b>${esc(e.label)}</b><p>${esc(e.fromText ?? '')} → ${esc(e.toText ?? '')}</p>${e.error ? `<p class="bad">${esc(e.error)}</p>` : ''}</div><button type="button" class="k-btn ghost" data-undo="${esc(e.id)}"${draft.saving ? ' disabled' : ''}>Undo</button></li>`).join('')}</ul>`;
    const click = async (e) => {
        if (e.target.closest('[data-review]')) {
            review = sheet('Changes', `<div data-review-list>${list()}</div>`, { onClose: () => { review = null; } });
            review.el.addEventListener('click', ev => { const u = ev.target.closest('[data-undo]'); if (u)
                draft.remove(u.dataset.undo); });
            return;
        }
        if (e.target.closest('[data-discard]')) {
            if (!armed) {
                armed = setTimeout(() => { armed = 0; draw(); }, 3000);
                draw();
                return;
            }
            clearTimeout(armed);
            armed = 0;
            draft.clear();
            return;
        }
        if (e.target.closest('[data-save]')) {
            const { failed } = await draft.save();
            if (!failed)
                toast('Settings saved');
        }
    };
    bar.addEventListener('click', click);
    const off = draft.on(() => { draw(); if (review) {
        if (!draft.size)
            review.close();
        else
            review.el.querySelector('[data-review-list]').innerHTML = list();
    } });
    draw();
    return () => { off(); clearTimeout(armed); bar.removeEventListener('click', click); review?.close(); };
}
let controlsView = null;
export function mountCompanyControls(root, [room = null] = [], { embedded = false } = {}) {
    if (!labels[room])
        room = null;
    controlsView ||= createControlsView(embedded);
    return controlsView.mount(root, room);
}
function createControlsView(embedded = false) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/company-demo/vendor/static/company-controls.css';
    document.head.append(link);
    const page = document.createElement('div');
    page.className = embedded ? 'cc-page k-settings-embedded' : 'cc-page k-settings-viewport';
    page.setAttribute('aria-busy', 'true');
    page.style.visibility = 'hidden';
    page.innerHTML = `${embedded ? '' : '<h1 class="k-sr-only">Settings</h1>'}
    <div ${embedded ? 'data-settings-company-body' : 'class="cc-layout k-settings-layout"'}>${embedded ? '' : '<div class="cc-navigation" data-navigation></div>'}<main class="cc-rooms${embedded ? '' : ' k-settings-pane'}" data-rooms>
    ${embedded ? '' : `<a class="k-back cc-index-link" href="/apps/company/settings" data-link>${ICONS.back}<span>Settings</span></a>`}
    ${SECTIONS.map(([id, name]) => `<section class="cc-section k-settings" id="settings-${id}" data-section="${id}" ${embedded ? `aria-label="${name}"` : `aria-labelledby="settings-${id}-title"`} hidden>${embedded ? '' : `<header class="k-settings-hero">${settingTileHtml(roomIcons[id], roomTones[id])}<div><h1 id="settings-${id}-title" tabindex="-1">${name}</h1><p>Company</p></div></header>`}${id === 'speed' ? '' : '<p class="k-muted" data-status></p>'}<div data-body>${['speed', 'connections', 'github'].includes(id) ? '' : settingsLoading(id)}</div></section>`).join('')}
    </main></div><div class="k-savebar" role="region" aria-label="Unsaved settings" data-savebar hidden></div>`;
    let closed = false, lease = 0, active = null, sidebar = null, phone = null, pane = null, stopSearch = () => { };
    const positions = new Map(), cleanups = [];
    cleanups.push(mountSettingsContent(page.querySelector('[data-rooms]')));
    const part = id => page.querySelector(`[data-section="${id}"]`);
    const scrollingPane = () => page.querySelector(active ? '[data-rooms]' : '[data-navigation]');
    const remember = () => { if (page.isConnected && pane)
        positions.set(active || 'index', pane.scrollTop); };
    const drawNavigation = () => {
        if (embedded)
            return;
        const host = page.querySelector('[data-navigation]');
        if (phone !== document.body.classList.contains('ph')) {
            stopSearch();
            sidebar?.destroy();
            phone = document.body.classList.contains('ph');
            host.innerHTML = `<aside class="${phone ? 'k-settings' : 'k-settings-sections'}">${phone ? '<h2 class="k-h2">Settings</h2>' : `<a class="k-settings-sections-head" href="/apps/company" data-link aria-label="Back to Company">${settingIcon('back')}<span>Settings</span></a>${settingsSearchHtml('Company')}`}<nav class="${phone ? '' : 'k-settings-list'}" aria-label="Company Settings rooms"></nav></aside>`;
            syncFrameMarks();
            const list = host.querySelector('nav');
            sidebar = glassSidebar(list, { item: phone ? 'a[data-room]' : 'li[data-settings-section]', itemKey: a => a.dataset.room || a.dataset.settingsSection, row: 'a[data-room]', parts: ['.k-setting-label', '.k-setting-value'], lens: !phone, compact: !phone });
            const entries = SECTIONS.map(([id, label]) => ({ id, label, href: `/apps/company/settings/${id}`, icon: roomIcons[id], tone: roomTones[id], value: values[id] || '', state: phone ? null : states[id] }));
            sidebar.change(() => {
                list.innerHTML = (phone ? settingsGroupHtml({ rows: entries }) : settingsSectionsHtml(entries)).replaceAll('<a ', '<a data-link ');
                for (const row of list.querySelectorAll('a')) {
                    const id = row.dataset.settingsSectionId || row.dataset.setting;
                    row.dataset.room = id;
                    row.querySelector('.k-setting-label').insertAdjacentHTML('beforeend', `<span class="cc-dot" data-room-changed="${id}" aria-label="Unsaved changes" hidden></span>`);
                    row.querySelector('.k-setting-value').dataset.roomValue = id;
                }
            }, { glide: false });
            stopSearch = mountSettingsSearch(host.querySelector('input[type=search]'), list, sidebar);
        }
        for (const a of host.querySelectorAll('a[data-room]')) {
            if (a.dataset.room === active)
                a.setAttribute('aria-current', 'page');
            else
                a.removeAttribute('aria-current');
            a.querySelector('[data-room-changed]').hidden = !settingsDraft.entries().some(e => e.group === (a.dataset.room === 'compaction' ? 'compaction' : a.dataset.room));
        }
        sidebar.select(active);
    };
    let rest = false;
    const laid = () => [link, document.querySelector('link[data-company-speed]')].filter(Boolean)
        .map(l => l.sheet ? 0 : new Promise(r => { l.addEventListener('load', r, { once: true }); l.addEventListener('error', r, { once: true }); }));
    const appear = () => Promise.all(laid()).then(() => requestAnimationFrame(() => {
        if (closed)
            return;
        page.removeAttribute('aria-busy');
        page.style.removeProperty('visibility');
        sidebar?.refresh();
    }));
    const startRest = () => {
        if (rest || closed)
            return;
        rest = true;
        for (const [id, file, fn] of [['models', './company-model-controls.js', 'mountModels'], ['compaction', './company-compaction.js', 'mountCompaction']]) {
            const s = part(id), status = s.querySelector('[data-status]');
            const body = s.querySelector('[data-body]');
            body.setAttribute('aria-busy', 'true');
            import(file).then(m => { if (!closed)
                cleanups.push(m[fn](body, status, { onValue: text => setValue(id, text) })); }).catch(() => { if (!closed) {
                body.replaceChildren();
                body.removeAttribute('aria-busy');
                status.textContent = `${id === 'models' ? 'Model choices' : 'Memory settings'} could not be loaded.`;
            } });
        }
    };
    const setValue = (id, text, state) => {
        if (closed || values[id] === text && states[id] === state)
            return;
        values[id] = text;
        states[id] = state;
        const slot = page.querySelector(`[data-room-value="${id}"]`);
        if (slot) {
            slot.innerHTML = state && !phone ? settingRingHtml(state) : `<span>${esc(text)}</span>`;
            if (state && !phone)
                slot.setAttribute('data-tip', text);
            else
                slot.removeAttribute('data-tip');
            sidebar?.refresh();
        }
    };
    cleanups.push(mountCompanySpeed(part('speed').querySelector('[data-body]'), { onReady: startRest, onValue: text => setValue('speed', text) }));
    api('GET', '/api/company/controls').then(data => setValue('connections', connectionsValue(data.providers), connectionState(data.providers))).catch(() => { });
    api('GET', '/api/company/github').then(data => setValue('github', data.account?.state === 'signed-in' ? 'Signed in' : 'Not connected', githubState(data))).catch(() => setValue('github', 'Not checked', 'off'));
    const later = setTimeout(startRest, 6000);
    cleanups.push(() => clearTimeout(later));
    const conn = part('connections');
    let stopConnections = null;
    let stopGitHub = null;
    let stopStorage = null;
    const openConnections = () => { if (active === 'connections' && !stopConnections)
        stopConnections = mountConnections(conn.querySelector('[data-body]'), conn.querySelector('[data-status]'), () => closed || active !== 'connections', (text, state) => setValue('connections', text, state)); };
    cleanups.push(saveBar(page.querySelector('[data-savebar]'), settingsDraft), settingsDraft.on(drawNavigation));
    appear();
    const view = {
        mount(root, room) {
            remember();
            const mine = ++lease;
            const stopHeader = !embedded && document.body.classList.contains('ph') ? mountSettingsHeader('Corp', { icon: 'apps', tone: '--k-claude' }) : () => { };
            if (page.parentNode !== root)
                root.replaceChildren(page);
            active = room || (document.body.classList.contains('ph') ? null : 'speed');
            for (const section of page.querySelectorAll('[data-section]'))
                section.hidden = section.dataset.section !== active;
            page.querySelector('[data-rooms]').hidden = !active;
            page.dataset.room = active || 'index';
            drawNavigation();
            pane = scrollingPane();
            if (active === 'models' || active === 'compaction' || settingsDraft.size)
                startRest();
            stopConnections?.();
            stopConnections = null;
            openConnections();
            stopGitHub?.();
            stopGitHub = null;
            stopStorage?.();
            stopStorage = null;
            if (active === 'storage') {
                const section = part('storage');
                import('./company-storage.js').then(({ mountCompanyStorage }) => {
                    if (!closed && mine === lease)
                        stopStorage = mountCompanyStorage(section.querySelector('[data-body]'), section.querySelector('[data-status]'), { onValue: text => setValue('storage', text) });
                }).catch(() => { if (!closed && mine === lease)
                    section.querySelector('[data-status]').textContent = 'Storage could not be loaded. Open this room again to retry.'; });
            }
            if (active === 'github') {
                const section = part('github'), status = section.querySelector('[data-status]');
                status.textContent = 'Loading GitHub…';
                import('./company-github.js').then(({ mountCompanyGitHub }) => {
                    if (!closed && mine === lease)
                        stopGitHub = mountCompanyGitHub(section.querySelector('[data-body]'), status, { onValue: data => setValue('github', data.account?.state === 'signed-in' ? 'Signed in' : 'Not connected', githubState(data)) });
                }).catch(() => { if (!closed && mine === lease)
                    status.textContent = 'GitHub could not be loaded. Open this room again to retry.'; });
            }
            requestAnimationFrame(() => { if (!embedded && !closed && mine === lease && pane)
                pane.scrollTop = positions.get(active || 'index') || 0; });
            return () => {
                stopHeader();
                if (mine !== lease)
                    return;
                remember();
                queueMicrotask(() => {
                    if (mine !== lease || closed)
                        return;
                    closed = true;
                    for (const c of cleanups)
                        c?.();
                    stopConnections?.();
                    stopGitHub?.();
                    stopStorage?.();
                    stopSearch();
                    sidebar?.destroy();
                    link.remove();
                    if (controlsView === view)
                        controlsView = null;
                });
            };
        },
    };
    return view;
}
const skelLedger = (label, sub, value) => `<li><span class="k-ledger-label"><i class="k-skel-t" style="--w:${label}"></i><small><i class="k-skel-t" style="--w:${sub}"></i></small></span><span class="k-ledger-value"><i class="k-skel-t" style="--w:${value}"></i></span></li>`;
const skelProvider = name => `<div class="k-row wrap"><details class="k-fold cc-provider k-row-main"><summary><h3><span class="k-provider"><i class="k-skel-c"></i></span><i class="k-skel-t" style="--w:${name}"></i></h3><span class="k-signal cc-health"><i class="k-skel-t" style="--w:6.5em"></i></span></summary></details></div>`;
const CONNECTIONS_SKEL = `<div class="cc-skel" data-loading aria-hidden="true" inert><section class="cc-google"><div class="k-card k-glass">
  <div class="k-card-head"><span class="k-icon-tile"></span><div><h2 class="k-card-title"><i class="k-skel-t" style="--w:3.6em"></i></h2><p class="k-card-sub"><i class="k-skel-t" style="--w:8em"></i></p></div><span class="k-signal"><i class="k-skel-t" style="--w:4.5em"></i></span></div>
  <ul class="k-ledger">${skelLedger('3em', '11em', '5em')}${skelLedger('4em', '12em', '5em')}</ul><p class="k-card-foot"><i class="k-skel-t" style="--w:17em"></i> <i class="k-skel-t" style="--w:9em"></i></p><div class="cc-google-actions"><span class="k-btn ghost">Refresh status</span></div></div></section>
  <section class="k-group"><div class="k-group-head"><h2 class="k-eyebrow">Models</h2></div><div class="k-card k-glass"><div class="k-list">${skelProvider('4.4em')}${skelProvider('3.6em')}${skelProvider('3.8em')}</div></div></section></div>`;
function mountConnections(body, status, closed, onValue = () => { }) {
    let version = 0, stopped = false, stopGoogle;
    status.innerHTML = '<i class="k-skel-t" style="--w:13em" aria-hidden="true"></i><span class="k-sr-only">Reading connection evidence</span>';
    let evidenceStatus = '';
    body.insertAdjacentHTML('beforebegin', CONNECTIONS_SKEL);
    const skel = body.previousElementSibling;
    body.setAttribute('aria-busy', 'true');
    body.style.visibility = 'hidden';
    body.hidden = true;
    const pending = new Set(['google', 'providers']);
    const ready = part => {
        if (stopped || closed())
            return;
        pending.delete(part);
        if (!pending.size) {
            status.textContent = evidenceStatus;
            skel.remove();
            body.hidden = false;
            body.removeAttribute('aria-busy');
            body.style.removeProperty('visibility');
        }
    };
    if (!body.querySelector('[data-google-connection]'))
        body.innerHTML = '<div data-google-connection></div><div data-provider-connections></div><div data-mcp-manager></div>';
    let stopMcp;
    const mcp = body.querySelector('[data-mcp-manager]');
    import('./company-mcp.js').then(({ mountCompanyMcp }) => { if (!stopped && !closed())
        stopMcp = mountCompanyMcp(mcp, { changed: load }); }).catch(() => { if (!stopped && !closed())
        mcp.textContent = 'MCP controls could not load. Open Connections again to retry.'; });
    const google = body.querySelector('[data-google-connection]');
    google.innerHTML = '<p class="k-muted" role="status">Loading Google…</p>';
    import('./company-google.js').then(({ mountCompanyGoogle }) => {
        if (!stopped && !closed())
            stopGoogle = mountCompanyGoogle(google, { onReady: () => ready('google') });
    }).catch(() => { if (!stopped && !closed()) {
        google.innerHTML = '<p class="k-muted" role="status">Google could not be loaded. Open Connections again to retry.</p>';
        ready('google');
    } });
    const providers = body.querySelector('[data-provider-connections]');
    async function load() {
        const current = ++version;
        try {
            const data = await api('GET', '/api/company/controls');
            if (closed() || current !== version)
                return;
            const kept = new Map([...providers.querySelectorAll('details[data-keep]')].map(n => [n.dataset.keep, n.open]));
            stableHTML(providers, `<section class="k-group"><div class="k-group-head"><h2 class="k-eyebrow">Models</h2></div><div class="k-card k-glass"><div class="k-list">${data.providers.map(connection).join('')}</div></div></section>${connectionTools(data.tools || [])}`);
            for (const n of providers.querySelectorAll('details[data-keep]'))
                if (kept.has(n.dataset.keep))
                    n.open = kept.get(n.dataset.keep);
            evidenceStatus = `Updated ${time(data.checkedAt)}`;
            onValue(connectionsValue(data.providers), connectionState(data.providers));
            if (!pending.size)
                status.textContent = evidenceStatus;
        }
        catch {
            if (!closed() && current === version) {
                evidenceStatus = 'Evidence could not be read. Existing work and settings are unchanged.';
                if (!pending.size)
                    status.textContent = evidenceStatus;
            }
        }
        finally {
            if (current === version)
                ready('providers');
        }
    }
    load();
    const timer = liveRefresh(load, '/api/company/controls');
    return () => { stopped = true; version++; timer?.(); stopGoogle?.(); stopMcp?.(); skel.remove(); };
}
