import { api } from './api.js';
import { md } from './md.js';
import { HOW_VIEWS, rules, sections, team } from './operating-model.js';
import { avatar, esc } from './ui.js';
import { enterPane } from './motion.js';
import { stableHTML } from './stable-html.js';
import { howStyles, mountUpgrades } from './company-upgrades.js';
import { flowTies, routeFlow } from './flow-route.js';
import { pathName } from './plain-ids.js';
export const HOW = '/apps/company/how';
const DOC = 'projects/company/OPERATING-MODEL.md';
let modelDoc = null;
const KIND = { input: 'Input', jane: 'Jane', agent: 'Agent', code: 'Automatic', store: 'Record', output: 'Output', guard: 'Safeguard' };
let cached = null;
const MAIN = new Set(['kaush>jane', 'jane>ticket', 'ticket>router', 'router>owners', 'owners>checks', 'checks>release', 'release>package']);
const SPINE = new Set([...MAIN].flatMap((k) => k.split('>')));
const docHref = (d) => `/library/${d}`;
const card = (m, n) => {
    const byId = Object.fromEntries(m.nodes.map((x) => [x.id, x]));
    const link = (id, label) => `<button type="button" data-part="${esc(id)}"><span class="k-ledger-label">${esc(byId[id]?.label || id)}<small>${esc(label)}</small></span></button>`;
    const ins = m.edges.filter((e) => e.to === n.id), outs = m.edges.filter((e) => e.from === n.id);
    return `<button type="button" class="k-btn ghost" data-overview>Show whole flow</button>
    <p class="k-eyebrow">${esc(m.lanes.find((l) => l.id === n.lane)?.label || '')} · ${esc(KIND[n.kind] || n.kind)}</p>
    <h2 class="k-h2 hw-name">${esc(n.label)}</h2><p class="hw-what">${esc(n.what)}</p>
    ${ins.length ? `<h3 class="k-eyebrow">Gets from</h3><div class="k-ledger">${ins.map((e) => link(e.from, e.label)).join('')}</div>` : ''}
    ${outs.length ? `<h3 class="k-eyebrow">Sends to</h3><div class="k-ledger">${outs.map((e) => link(e.to, e.label)).join('')}</div>` : ''}
    ${n.docs?.length ? `<h3 class="k-eyebrow">Read more</h3><div class="k-ledger">${n.docs.map((d) => `<a href="${esc(docHref(d))}" data-link><span class="k-ledger-label">${esc(m.titles?.[d] || pathName(d))}</span></a>`).join('')}</div>` : ''}`;
};
function mountFlow(root) {
    let gone = false, sel = null, ro = null;
    const frame = `<div class="hw-flow"><div class="hw-body"><div class="hw-chart" data-chart><p class="k-muted" role="status">Reading the process…</p></div><aside class="hw-card k-reader" data-card aria-live="polite" aria-label="Selected process part"></aside></div></div>`;
    root.innerHTML = FLOW_OPENING;
    let chart = null, side = null;
    function draw(m) {
        chart.style.setProperty('--hw-cols', String(Math.max(1, ...m.lanes.filter((l) => m.nodes.some((n) => n.lane === l.id && SPINE.has(n.id))).map((l) => m.nodes.filter((n) => n.lane === l.id).length))));
        chart.innerHTML = `<svg class="hw-lines" aria-hidden="true"><defs>${['', 'main', 'on'].map((k) => `<marker id="hw-arrow${k && `-${k}`}" class="${k}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z"/></marker>`).join('')}</defs><g data-edges></g></svg>
      ${m.lanes.map((l) => `<section class="hw-lane${m.nodes.some((n) => n.lane === l.id && SPINE.has(n.id)) ? '' : ' hw-shelf'}"><h2 class="k-eyebrow hw-lane-name">${esc(l.label)}</h2><div class="hw-parts">${m.nodes.filter((n) => n.lane === l.id).map((n) => `<button type="button" class="k-btn outline hw-part" data-part="${esc(n.id)}" data-kind="${esc(n.kind)}" aria-pressed="false">${esc(n.label)}</button>`).join('')}</div></section>`).join('')}`;
        lines(m);
        ro?.disconnect();
        ro = new ResizeObserver(() => lines(m));
        ro.observe(chart);
        document.fonts?.ready.then(() => { if (!gone)
            lines(m); });
    }
    function lines(m) {
        const g = chart.querySelector('[data-edges]');
        if (!g)
            return;
        const box = chart.getBoundingClientRect();
        const rect = (r) => ({ x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height });
        chart.querySelector('svg').setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
        const parts = new Map([...chart.querySelectorAll('.hw-part')].map((n) => [n.dataset.part, rect(n.getBoundingClientRect())]));
        const names = [...chart.querySelectorAll('.hw-lane-name')].map((h) => { const r = document.createRange(); r.selectNodeContents(h); return rect(r.getBoundingClientRect()); });
        g.innerHTML = routeFlow({ parts, names, edges: m.edges, main: MAIN, ties: flowTies(m, MAIN), sel, width: box.width, compact: matchMedia('(max-width: 899px)').matches }).map(({ e, k, d, lab }) => `<path class="${k}" data-from="${esc(e.from)}" data-to="${esc(e.to)}" d="${d}" marker-end="url(#hw-arrow${k && `-${k}`})"/>${lab ? `<text x="${lab.x}" y="${lab.y + 4}">${esc(e.label)}</text>` : ''}`).join('');
    }
    function overview() {
        const id = sel;
        sel = null;
        for (const b of chart.querySelectorAll('.hw-part'))
            b.setAttribute('aria-pressed', 'false');
        chart.parentElement.classList.remove('picking');
        stableHTML(side, '');
        lines(cached);
        const part = chart.querySelector(`[data-part="${CSS.escape(id)}"]`);
        part?.focus({ preventScroll: true });
        part?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
    function pick(id) {
        const m = cached;
        const n = m?.nodes.find((x) => x.id === id);
        if (!n)
            return;
        if (sel === id) {
            overview();
            return;
        }
        sel = id;
        for (const b of chart.querySelectorAll('.hw-part'))
            b.setAttribute('aria-pressed', String(b.dataset.part === id));
        chart.parentElement.classList.add('picking');
        stableHTML(side, card(m, n));
        enterPane(side);
        lines(m);
        if (matchMedia('(max-width: 1199px)').matches)
            side.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
    const click = (e) => {
        if (e.target.closest('[data-overview]')) {
            overview();
            return;
        }
        const b = e.target.closest('[data-part]');
        if (b)
            pick(b.dataset.part);
    };
    root.addEventListener('click', click);
    (cached ? Promise.resolve(cached) : api('GET', '/api/company/map')).then((m) => {
        if (gone)
            return;
        cached = m;
        root.innerHTML = frame;
        chart = root.querySelector('[data-chart]');
        side = root.querySelector('[data-card]');
        draw(m);
    }, () => { if (!gone)
        root.innerHTML = '<p class="k-notice bad" role="alert"><span>The process map couldn’t load.</span></p>'; });
    return () => { gone = true; ro?.disconnect(); root.removeEventListener('click', click); };
}
function teamHtml(doc) {
    const people = team(doc.parts['The team']);
    const backend = Object.entries(doc.parts).find(([k]) => /^The company backend/.test(k))?.[1];
    return `<div class="k-ledger hw-team">${people.map((p) => `<a class="k-row wrap" href="/apps/company/${esc(p.id || '')}" data-link>${avatar(p)}
      <div class="k-row-main"><div class="k-row-title">${esc(p.name)}</div><div class="k-row-sub">${esc(p.does)}</div>${p.model ? `<div class="k-row-sub">Always on ${esc(p.model)}</div>` : ''}</div></a>`).join('')}</div>
    ${doc.parts['Who’s who'] || doc.parts["Who's who"] ? `<details class="k-fold"><summary>Who decides what</summary><div class="k-prose">${md(doc.parts["Who's who"] || doc.parts['Who’s who'])}</div></details>` : ''}
    ${backend ? `<details class="k-fold"><summary>How the agents run: hiring, models, memory, upkeep</summary><div class="k-prose">${md(backend)}</div></details>` : ''}`;
}
const forKaush = (text) => String(text || "").replace(/:?\s*`[^`\n]*\.(?:m?js|py|ps1|cmd)\b[^`\n]*`/g, "").replace(/`([^`\n]+)`/g, "$1");
function rulesHtml(doc) {
    const list = rules(doc.parts['The rules']);
    const why = doc.parts['What the data showed'];
    return `<ol class="k-ledger hw-rules">${list.map((r) => `<li><span class="k-pill sm plain" aria-hidden="true">${r.n}</span><div class="k-prose"><h3>${esc(r.title)}</h3>${md(forKaush(r.body))}</div></li>`).join('')}</ol>
    ${why ? `<details class="k-fold"><summary>Why these rules: what the data showed</summary><div class="k-prose">${md(why)}</div></details>` : ''}`;
}
const RULES_OPENING = `<ol class="k-ledger hw-rules" data-loading role="status" aria-label="Reading the rules">
  ${Array.from({ length: 6 }, () => `<li aria-hidden="true"><span class="hw-rule-n"><span class="k-skel-c"></span></span><div>
    <h3><span class="k-skel-t" style="--w:18em"></span></h3>
    <div class="k-prose"><p>${Array.from({ length: 3 }, () => '<span class="k-skel-t" style="--w:22em"></span>').join(' ')}</p></div>
  </div></li>`).join('')}</ol>`;
const TEAM_OPENING = `<ul class="k-list hw-team" data-loading role="status" aria-label="Reading the agents">${Array.from({ length: 10 }, () => `<li aria-hidden="true"><div class="k-row"><span class="k-skel-c"></span><div class="k-row-main"><div class="k-row-title"><i class="k-skel-t" style="--w:8em"></i></div><div class="k-row-sub"><i class="k-skel-t" style="--w:90%"></i></div><div class="k-row-sub"><i class="k-skel-t" style="--w:11em"></i></div></div></div></li>`).join('')}</ul>`;
const FLOW_OPENING = `<div class="hw-flow" data-loading role="status" aria-label="Reading the process">${Array.from({ length: 8 }, () => `<section class="hw-lane" aria-hidden="true"><h2 class="hw-lane-name"><i class="k-skel-t" style="--w:6em"></i></h2><span class="k-skel-card" style="--h:60px"></span></section>`).join('')}</div>`;
export function mountHow(root, [view = ''] = []) {
    let gone = false, stopFlow = null;
    const seg = HOW_VIEWS.map(([v, label]) => `<a href="${HOW}${v ? `/${v}` : ''}" data-link${v === (view || '') ? ' aria-current="page"' : ''}>${label}</a>`).join('');
    root.innerHTML = `<div class="hw${view === 'flow' ? ' hw-wide' : ''}"><h1 class="k-sr-only">How it works</h1>
    <nav class="k-subnav hw-views" aria-label="How the company works">${seg}</nav>
    <div class="hw-view" data-view>${view === 'rules' ? (modelDoc ? rulesHtml(modelDoc) : RULES_OPENING) : view === 'flow' ? FLOW_OPENING : modelDoc ? teamHtml(modelDoc) : TEAM_OPENING}</div>
    <p class="k-faint hw-source">From <a href="/library/${DOC}" data-link>the operating model</a>, the one page every agent reads. The CEO keeps it current.</p></div>`;
    const body = root.querySelector('[data-view]');
    if (view === 'upgrades') {
        root.querySelector('.hw-source')?.remove();
        const stop = mountUpgrades(body);
        return () => { gone = true; stop(); };
    }
    Promise.all([howStyles(), modelDoc ? Promise.resolve(modelDoc) : api('GET', `/api/library/file?p=${encodeURIComponent(DOC)}`).then((f) => (modelDoc = sections(f.text)))]).then(([, doc]) => {
        if (gone)
            return;
        if (view === 'flow')
            stopFlow = mountFlow(body);
        else
            body.innerHTML = view === 'rules' ? rulesHtml(doc) : teamHtml(doc);
    }, () => { if (!gone)
        body.innerHTML = `<p class="k-notice bad" role="alert"><span>The operating model couldn’t load.</span><a class="k-btn" href="/library/${DOC}" data-link>Open in the Library</a></p>`; });
    return () => { gone = true; stopFlow?.(); };
}
