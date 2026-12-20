import { api } from './api.js';
import { esc, sheet, toast } from './ui.js';
import { stableHTML } from './stable-html.js';
function serverRow(r, canManage, busy) {
    const action = (id, label) => `<button class="k-btn ${id === 'remove' ? 'ghost' : 'glass'} tap" data-mcp-action="${id}" data-name="${esc(r.name)}" data-group="${r.group}"${!canManage || busy || id === 'check' && !r.enabled ? ' disabled' : ''}>${label}</button>`;
    const proof = r.at ? new Date(r.at).toLocaleString() : 'Not checked';
    const state = { off: 'Off', configured: 'Configured', connected: 'Connection checked', failing: 'Check failed' }[r.state] || 'Not checked';
    return `<div class="k-row wrap cc-mcp-row" data-key="${esc(r.id)}" data-mcp-row="${esc(r.id)}"><details class="k-fold k-row-main" data-keep="mcp:${esc(r.id)}"><summary><span class="k-row-main"><span class="k-row-title">${esc(r.name)}</span><span class="k-row-sub">${r.group === 'jane' ? 'Jane' : 'Builders'} · ${state}</span></span></summary><p class="k-muted">${esc(proof)}</p>${r.tools?.length ? `<ul class="k-ledger dense">${r.tools.map(name => { const call = r.calls?.find(c => c.tool === name); return `<li><span class="k-ledger-label">${esc(name)}</span><span class="k-ledger-value">${call ? call.ok ? 'Call passed' : 'Call failed' : 'Call not checked'}</span></li>`; }).join('')}</ul>` : '<p class="k-muted">No checked tool list.</p>'}</details>${action(r.enabled ? 'disable' : 'enable', r.enabled ? 'Turn off' : 'Turn on')}${action('check', 'Check')}${action('remove', 'Remove')}</div>`;
}
export function mountCompanyMcp(root, { onReady = () => { }, changed = () => { } } = {}) {
    let state = null, closed = false, busy = false, loading = false, readVersion = 0, dialog = null, notice = '', focusReturn = null;
    const draw = () => {
        if (closed)
            return;
        const kept = new Map([...root.querySelectorAll('details[data-keep]')].map(el => [el.dataset.keep, el.open]));
        const rows = state ? state.servers.map(r => serverRow(r, state.canManage, busy || loading)).join('') || '<p class="k-empty">No scoped MCP servers.</p>' : loading ? '<div class="k-row" aria-hidden="true" inert><span class="k-row-main"><i class="k-skel-t" style="--w:9em"></i><i class="k-skel-t" style="--w:13em"></i></span></div>' : '<p class="k-muted">Server list unavailable.</p>';
        stableHTML(root, `<section class="k-group" aria-label="MCP servers" aria-busy="${loading}"><div class="k-group-head"><h2 class="k-eyebrow">MCP servers</h2><button class="k-btn glass tap" data-mcp-add${!state?.canManage || busy || loading ? ' disabled' : ''}>Add server</button></div><div class="k-card k-glass"><div class="k-list">${rows}</div></div><p class="k-muted">Changes apply on the next tool launch. Each tool keeps its own dated call proof.</p><p class="k-muted" role="status" data-mcp-status>${esc(loading ? 'Reading MCP servers…' : notice)}</p><button class="k-btn ghost tap" data-mcp-reload${busy || loading ? ' disabled' : ''}>Reload servers</button></section>`);
        for (const el of root.querySelectorAll('details[data-keep]'))
            if (kept.has(el.dataset.keep))
                el.open = kept.get(el.dataset.keep);
        restoreFocus();
    };
    const message = text => { notice = text; const node = root.querySelector('[data-mcp-status]'); if (node)
        node.textContent = text; };
    const load = async ({ keepNotice = false } = {}) => {
        const current = ++readVersion;
        loading = true;
        draw();
        try {
            const next = await api('GET', '/api/company/mcp', undefined, { fresh: true });
            if (closed || current !== readVersion)
                return;
            state = next;
            if (!keepNotice)
                notice = state.canManage ? '' : 'Open your own live Connections room to manage servers.';
        }
        catch {
            if (!closed && current === readVersion)
                notice = 'The server list could not load. Reload to retry.';
        }
        finally {
            if (!closed && current === readVersion) {
                loading = false;
                draw();
                onReady();
            }
        }
    };
    const restoreFocus = () => {
        if (closed || !focusReturn)
            return;
        const { action, name, group } = focusReturn;
        const button = (action ? [...root.querySelectorAll('[data-mcp-action]')].find(el => el.dataset.mcpAction === action && el.dataset.name === name && el.dataset.group === group) : null) || root.querySelector('[data-mcp-add]');
        if (button && !button.disabled) {
            focusReturn = null;
            button.focus({ preventScroll: true });
        }
        else if (!busy && !loading)
            focusReturn = null;
    };
    const returnFocus = (action, name, group) => { focusReturn = { action, name, group }; queueMicrotask(restoreFocus); };
    function add() {
        dialog = sheet('Add MCP server', `<form data-mcp-form class="cc-google-form cc-mcp-form"><label>Server name<input class="k-input" name="name" required pattern="[a-z][a-z0-9_-]{0,47}" maxlength="48" autocomplete="off"></label><label>Use with<select class="k-input" name="group"><option value="builders">Builders</option><option value="jane">Jane</option></select></label><label>Connection<select class="k-input" name="transport"><option value="stdio">Command</option><option value="http">Server URL</option></select></label><div data-stdio class="cc-mcp-fields"><label>Executable<input class="k-input" name="command" autocomplete="off" placeholder="node, or an executable path"></label><label>Arguments — one per line<textarea class="k-input" name="args" rows="3" spellcheck="false"></textarea></label></div><label data-http hidden>Server URL<input class="k-input" name="url" type="url" autocomplete="off" placeholder="https://example.com/mcp"></label><details class="k-fold"><summary>Private token, if required</summary><div class="cc-mcp-fields"><label>Token<input class="k-input" name="secret" type="password" autocomplete="new-password"></label><label data-env>Token environment variable<input class="k-input" name="secretEnv" placeholder="API_KEY" autocomplete="off"></label><p class="k-muted">Saved privately on this Windows account. Never returned to this screen.</p></div></details><p class="k-muted" role="status" data-form-status></p><button class="k-btn primary tap" type="submit">Add server</button></form>`, { onClose: () => { dialog = null; returnFocus(); } });
        const form = dialog.el.querySelector('form'), status = form.querySelector('[data-form-status]');
        form.elements.transport.addEventListener('change', () => {
            const http = form.elements.transport.value === 'http';
            form.querySelector('[data-stdio]').hidden = http;
            form.querySelector('[data-http]').hidden = !http;
            form.querySelector('[data-env]').hidden = http;
        });
        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (busy)
                return;
            const body = Object.fromEntries(new FormData(form));
            body.args = body.args ? body.args.split(/\r?\n/) : [];
            body.revision = state.revision;
            busy = true;
            const submit = form.querySelector('[type=submit]');
            submit.disabled = true;
            status.textContent = 'Saving server…';
            form.elements.secret.value = '';
            try {
                const next = await api('POST', '/api/company/mcp/add', body);
                if (closed)
                    return;
                state = { ...next, canManage: true };
                dialog?.close();
                draw();
                changed();
                toast('MCP server added');
            }
            catch (error) {
                status.textContent = error.message || 'The server could not save. Your setup remains here.';
                await load({ keepNotice: true });
            }
            finally {
                busy = false;
                submit.disabled = false;
                draw();
            }
        });
    }
    async function change(button) {
        const body = { name: button.dataset.name, group: button.dataset.group, action: button.dataset.mcpAction, revision: state.revision };
        const save = async () => {
            busy = true;
            draw();
            try {
                const next = await api('POST', body.action === 'check' ? '/api/company/mcp/check' : '/api/company/mcp/change', body);
                if (closed)
                    return;
                state = { ...next, canManage: true };
                notice = '';
                dialog?.close();
                changed();
            }
            catch (error) {
                if (!closed) {
                    message(error.message || 'The change could not save. Reload before retrying.');
                    if (error.status === 409)
                        await load({ keepNotice: true });
                }
            }
            finally {
                busy = false;
                draw();
            }
        };
        if (body.action === 'remove') {
            dialog = sheet('Remove MCP server', `<p>Remove ${esc(body.name)} from ${body.group === 'jane' ? 'Jane' : 'Builders'}?</p><button class="k-btn danger tap" data-confirm-remove>Remove server</button>`, { onClose: () => { dialog = null; returnFocus('remove', body.name, body.group); } });
            dialog.el.querySelector('[data-confirm-remove]').addEventListener('click', () => { if (!busy)
                save(); });
        }
        else
            await save();
    }
    const click = event => {
        if (busy)
            return;
        const button = event.target.closest('button');
        if (!button || !root.contains(button))
            return;
        if (button.matches('[data-mcp-add]'))
            add();
        else if (button.matches('[data-mcp-reload]'))
            load();
        else if (button.matches('[data-mcp-action]'))
            change(button);
    };
    root.addEventListener('click', click);
    load();
    return () => { closed = true; readVersion++; dialog?.close(); root.removeEventListener('click', click); };
}
