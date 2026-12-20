import { api } from './api.js';
import { md } from './md.js';
import { $, ago, copyText, esc, ICONS, toast } from './ui.js';
import { companySubnav } from './subnav.js';
export const STATUS = { active: ['Active', 'ok'], paused: ['Paused', 'plain'], idea: ['Idea', 'plain'], done: ['Done', 'plain'] };
export const ROLE = {
    director: { name: 'Director', icon: 'compass', line: 'Runs the company: priorities, staffing, reports', short: 'Director' },
    architect: { name: 'Architect', icon: 'brain', line: 'System-level: structure, releases, reliability', short: 'Architect' },
    'company-auditor': { name: 'Company auditor', icon: 'eye', line: 'Audits and improves how the company works', short: 'Audit' },
    jane: { name: 'Jane', icon: null, line: 'Butler · operates the PC' },
    'lead-engineer': { name: 'Lead engineer', icon: 'compass', line: 'Owns a project’s plan, runs builders', short: 'Lead' },
    builder: { name: 'Builder', icon: 'hammer', line: 'Does one task, many at once' },
    'design-engineer': { name: 'Design engineer', icon: 'pen', line: 'Keeps it clean, expensive, in your taste', short: 'Design' },
    'design-auditor': { name: 'Design auditor', icon: 'eye', line: 'Audits the designer, grounded criticism, researches', short: 'Audit' },
    caretaker: { name: 'Caretaker', icon: 'wrench', line: 'Keeps a running system healthy', short: 'Caretaker' },
    diagnostician: { name: 'Diagnostician', icon: 'search', line: 'Finds the real cause of open-ended failures', short: 'Diagnostician' },
};
const ROLE_ORDER = ['director', 'architect', 'company-auditor', 'jane', 'lead-engineer', 'builder', 'diagnostician', 'design-engineer', 'design-auditor', 'caretaker'];
export const T3_STATUS = { running: ['Working', 'work live'], ready: ['Idle', 'plain'], stopped: ['Closed', 'plain'] };
const BRAINS = {
    'claude-opus-5-5': { name: 'Opus 5.5', maker: 'Claude', plan: 'Claude plan', for: 'Long, careful engineering and design work' },
    'claude-sonnet-5-5': { name: 'Sonnet 5.5', maker: 'Claude', plan: 'Claude plan', for: 'Fast and sharp: tools, the desktop, quick answers' },
    'claude-haiku-5-5': { name: 'Haiku 5.5', maker: 'Claude', plan: 'Claude plan', for: 'Fastest, lightest: simple checks' },
    'claude-fable-5-2': { name: 'Fable 5.2', maker: 'Claude', plan: 'Claude', for: 'Deepest, slowest: hours-long research and builds' },
    'claude-fable-5-1': { name: 'Fable 5.1', maker: 'Claude', plan: 'Claude', for: 'Deepest, slowest: hours-long research and builds' },
    'gpt-6.1-sol': { name: 'GPT-6.1 Sol', maker: 'ChatGPT', plan: 'ChatGPT', for: 'Main workhorse: lead and design High; builders and auditor Medium' },
    'gpt-6-astra': { name: 'GPT-6 Astra', maker: 'ChatGPT', plan: 'ChatGPT', for: 'Frontier reasoning: one whole build at a time, then design review' },
    'gpt-6-luna': { name: 'GPT-6 Luna', maker: 'ChatGPT', plan: 'ChatGPT', for: 'Low effort: bounded upkeep and inexpensive chores' },
};
export const brainName = (b) => (b ? BRAINS[b.model]?.name || b.model : '–');
const brainLine = (b) => (b ? `${BRAINS[b.model]?.maker || ''} ${brainName(b)}${b.effort ? ` · ${b.effort} effort` : ''}`.trim() : 'No brain set');
export const roleMap = (roles) => Object.fromEntries(roles.map((r) => [r.id, r]));
function brainsUsed(roles) {
    return Object.entries(BRAINS)
        .map(([id, info]) => ({ id, info, roles: roles.filter((r) => r.brain?.model === id).map((r) => ROLE[r.id]?.name || r.title) }))
        .filter((b) => b.roles.length || ['gpt-6-astra', 'gpt-6-luna', 'gpt-6.1-sol'].includes(b.id))
        .sort((a, b) => b.roles.length - a.roles.length);
}
export async function startAgent(body, label) {
    try {
        const r = await api('POST', '/api/agents/start', body);
        toast(`${label} started on ${BRAINS[r.model]?.name || r.model}. It's working in T3.`);
        return r;
    }
    catch (e) {
        if (!e.fallback && e.status !== 429)
            return toast(e.message, { tone: 'bad' });
        const s = await api('POST', '/api/agents/starter', body);
        copyText(s.prompt, `${e.message} Starter copied: paste it into a new T3 thread.`);
        return null;
    }
}
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const pill = ([label, cls]) => `<span class="k-pill ${cls}">${esc(label)}</span>`;
export const fail = (el, e) => (el.innerHTML = `<p class="err">${esc(e.message)}</p>`);
export const stripTitle = (text) => text.replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---\n/, '').replace(/^\s*# .*\n/, '');
export const tile = (icon) => `<span class="k-icon-tile">${ICONS[icon] || ICONS.agents}</span>`;
export function shell(root, title, back, inner, { subnav, backLabel } = {}) {
    if (root.hasAttribute('data-company-context')) {
        root.innerHTML = `<div class="k-view"><nav class="page-crumbs"><a class="k-back" href="${esc(back)}" data-link>${ICONS.back}<span>${esc(backLabel || 'Back')}</span></a></nav><header class="k-largetitle detail"><h1 class="page-title">${esc(subnav ? subnav.split('/').pop().replace(/^./, c => c.toUpperCase()) : title)}</h1></header><main class="page-body">${inner}</main></div>`;
        return () => { };
    }
    const head = subnav
        ? `<a class="k-back page-back" href="/" data-link>${ICONS.back}<span>Home</span></a><header class="k-largetitle"><h1>Company</h1></header>${companySubnav(subnav)}`
        : `<nav class="page-crumbs"><a class="k-back page-back" href="${esc(back)}" data-link>${ICONS.back}<span>${esc(backLabel || 'Back')}</span></a>${back === '/' ? '' : '<a class="k-back page-home" href="/" data-link>Home</a>'}</nav>
       <header class="k-largetitle detail"><h1 class="page-title">${esc(title)}</h1></header>`;
    root.innerHTML = `<div class="section-page k-view${subnav ? '' : ' push'}">${head}<main class="page-body">${inner}</main></div>`;
    return () => { };
}
export function mountSystem(root) {
    const off = shell(root, 'Memory', '/company/agents', '<p class="k-muted">Loading…</p>', { backLabel: 'Agents' });
    const body = $('.page-body', root);
    memory(body).catch((e) => fail(body, e));
    return off;
}
async function memory(el) {
    const { groups } = await api('GET', '/api/system/memory');
    const icon = { always: 'brain', guides: 'compass', notes: 'doc', docs: 'doc' };
    el.innerHTML = `<div class="k-statusline"><p>Everything your agents remember is a file. <span class="k-muted">The first group is read by every chat, Jane included; the rest when needed.</span></p>
      <a class="k-asof" href="/company/doc/roles/README.md" data-link>What goes where</a></div>
    <div class="k-masonry">${groups.map((g) => `<section class="k-group"><div class="k-group-head"><span class="k-eyebrow">${esc(g.title)}</span><span class="k-faint">${g.items.length}</span></div><ul class="k-list">${g.items.map((i) => `<li><a class="k-row sys-row" href="/company/doc/${esc(i.file)}" data-link>${tile(icon[g.id])}
      <div class="k-row-main"><div class="k-row-title">${esc(i.title)}</div><div class="k-row-sub">${esc(i.note ? `${i.note} · ` : '')}changed ${esc(ago(i.modified))}</div></div></a></li>`).join('')}</ul></section>`).join('')}</div>`;
}
export function rolesHtml(roles) {
    const R = roleMap(roles);
    return `<section class="k-group"><div class="k-group-head"><span class="k-eyebrow">Roles and their brains</span><a href="/company/doc/roles/README.md" data-link>How it works</a></div>
      <ul class="k-list">${ROLE_ORDER.filter((id) => R[id]).map((id) => `<li><a class="k-row sys-row" href="/company/doc/roles/${id}.md" data-link>
        ${id === 'jane' ? '<span class="k-tree-avatar"><span class="k-orb sm" data-state="idle"><i></i></span></span>' : tile(ROLE[id]?.icon)}
        <div class="k-row-main"><div class="k-row-title">${esc(ROLE[id]?.name || R[id].title)}</div><div class="k-row-sub">${esc(ROLE[id]?.line || R[id].summary)}</div></div>
        <span class="k-pill sm plain">${esc(brainName(R[id].brain))}</span></a></li>`).join('')}</ul></section>
    <section class="k-group"><div class="k-group-head"><span class="k-eyebrow">The brains</span></div>
      <ul class="k-list">${brainsUsed(roles).map(({ info, roles: rs }) => `<li class="k-row">${tile(info.maker === 'ChatGPT' ? 'compass' : 'brain')}
        <div class="k-row-main"><div class="k-row-title">${esc(info.maker)} ${esc(info.name)}</div><div class="k-row-sub">${esc(rs.length ? rs.join(', ') : info.for)}</div></div>
        ${rs.length ? pill(['In use', 'ok']) : pill([info.maker === 'ChatGPT' ? 'Not connected' : 'Available', 'plain'])}</li>`).join('')}</ul></section>`;
}
export function mountDoc(root, [file]) {
    const name = file.split('/').pop().replace(/\.md$/, '');
    const off = shell(root, name === 'README' ? file.split('/').slice(-2, -1)[0] || 'README' : name, '/company/memory', '<p class="k-muted">Loading…</p>', { backLabel: 'Memory' });
    const body = $('.page-body', root);
    api('GET', `/api/system/file?p=${encodeURIComponent(file)}`).then((d) => {
        const where = file;
        body.innerHTML = `<div class="k-cols"><article class="k-col k-measure">${md(d.text)}</article>
      <aside class="k-col doc-meta"><p class="k-faint fine"><code>${esc(where)}</code><br>Changed ${esc(ago(d.modified))}</p></aside></div>`;
    }).catch((e) => fail(body, e));
    return off;
}
