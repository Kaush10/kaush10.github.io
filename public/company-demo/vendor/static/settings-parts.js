import { esc, ICONS } from './ui.js';
import { pickMenu } from './pick-menu.js';
import { glassSidebar } from './glass-sidebar.js';
import { setSeats } from './seats.js';
import { claimRoomHeader } from './room-header.js';
const paths = { right: 'm9 5 7 7-7 7', up: 'm6 14 6-6 6 6', updown: 'm8 9 4-4 4 4m-8 6 4 4 4-4', play: 'm9 5 10 7-10 7Z', pause: 'M9 5v14M15 5v14', refresh: 'M20 8a8 8 0 1 0 0 8M20 3v5h-5', grip: 'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01', moon: 'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11', settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2' };
Object.assign(paths, { down: 'm6 10 6 6 6-6', trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 10v7m4-7v7' });
Object.assign(paths, { gauge: 'M4 17a9 9 0 1 1 16 0M12 13l5-6M7 17h10', link: 'm10 14 4-4M8 16l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 1 1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0', globe: 'M21 12H3M12 3a16 16 0 0 1 0 18 16 16 0 0 1 0-18M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0', power: 'M12 2v10M6 5a9 9 0 1 0 12 0', coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M15 8h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9m3-10v12' });
Object.assign(paths, { git: 'M6 5a2 2 0 1 0 0 4 2 2 0 1 0 0-4M6 15a2 2 0 1 0 0 4 2 2 0 1 0 0-4M18 5a2 2 0 1 0 0 4 2 2 0 1 0 0-4M6 9v6m12-6a8 8 0 0 1-8 8H8', cube: 'm12 3 9 5v9l-9 5-9-5V8zM3 8l9 5 9-5M12 13v9M7 5.5l10 5.5' });
paths.star = 'm12 3 2.8 5.7 6.3.9-4.6 4.4 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.6l6.2-.9Z';
const sectionGlyphs = {
    brain: '<path d="M9 4.5a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 3 2.5h.5V4.5zM15 4.5a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-3 2.5h-.5V4.5z"/>',
    voice: '<path d="M12 4v16M8 8v8M16 7v10M4 11v2M20 10v4"/>',
    style: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M12 3.5a8.5 8.5 0 0 0 0 17" fill="currentColor" stroke="none" opacity=".35"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>',
    mind: '<path d="M5 5h14v10H9l-4 4z"/><path d="M9 9h6M9 12h3"/>',
    chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2.5V6M15 2.5V6M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5"/>',
    coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.5 9.2c-.6-.8-1.5-1.2-2.5-1.2-1.4 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1 0-2-.4-2.5-1.2M12 6.5v11"/>',
    device: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 20h8M12 17v3"/>',
    os: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.7-.8 1.4-1.8-.4-1.2.4-2.2 1.6-2.2h1.5a4 4 0 0 0 4-4c0-5-3.8-9-8.5-9z"/><circle cx="8" cy="11" r="1"/><circle cx="11" cy="7.5" r="1"/><circle cx="15.5" cy="8.5" r="1"/>',
    speed: '<path d="M4 15a8 8 0 1 1 16 0"/><path d="m12 15 4-5"/>',
    models: '<path d="M12 3.5 20 8v8l-8 4.5L4 16V8z"/><path d="m4 8 8 4.5L20 8M12 12.5v8"/>',
    memory: '<path d="M4 7h16v10H4zM8 7v10M12 7v10M16 7v10"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    git: '<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="8" r="2.2"/><path d="M6 8.2v7.6M18 10.2c0 4-6 3-11 6"/>',
    broom: '<path d="M14 4 9 13M6 13h8l2 7H4z"/>',
    wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.2" r=".9" fill="currentColor"/>',
    bolt: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
    game: '<path d="M7 9h10a4 4 0 0 1 4 4l-.5 3a2.5 2.5 0 0 1-4.3 1.2L15 16H9l-1.2 1.2A2.5 2.5 0 0 1 3.5 16L3 13a4 4 0 0 1 4-4z"/><path d="M8 11.5v3M6.5 13h3"/>',
};
export const settingIcon = (name, extra = '') => {
    const svg = body => extra === 'k-setting-chevron' ? `<svg class="k-setting-icon k-setting-chevron" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>` : `<svg class="k-setting-icon" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
    if (sectionGlyphs[name])
        return svg(sectionGlyphs[name]);
    return ICONS[name] && extra !== 'k-setting-chevron' ? ICONS[name].replace('<svg', '<svg class="k-setting-icon" aria-hidden="true"') : svg(`<path d="${paths[name] || paths.settings}"/>`);
};
const label = r => `<span class="k-setting-label">${esc(r.label)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span>`;
const value = (v, state) => {
    const s = v && typeof v === 'object' ? v : { text: v };
    if (state)
        return `<span class="k-setting-value" data-tip="${esc(s.text ?? '')}">${settingRingHtml(state)}</span>`;
    return `<span class="k-setting-value"${s.label ? ` data-tip="${esc(s.label)}" aria-label="${esc(s.label)}"` : ''}>${s.html || ''}${s.icon ? settingIcon(s.icon) : ''}${s.meter ? `<span class="k-setting-bar" role="meter" aria-label="${esc(s.meter.label)}" aria-valuemin="0" aria-valuemax="${Number(s.meter.max)}" aria-valuenow="${Number(s.meter.n)}" style="--k-setting-progress:${pct(s.meter.n, s.meter.max)}%"><i></i></span>` : ''}<span>${esc(s.text ?? '')}</span></span>`;
};
const key = r => `data-setting="${esc(r.id || '')}"`;
const checked = v => v ? ' checked' : '';
const disabled = r => r.disabled ? ' disabled' : '';
const menuOptions = r => esc(JSON.stringify(r.sections || [{ items: (r.options || []).map(o => typeof o === 'string' ? { value: o, label: o } : o) }]));
const pct = (n, max) => Math.max(0, Math.min(100, Number(n) / Number(max) * 100 || 0));
const sw = (r) => `<span class="k-switch"><input type="checkbox" ${key(r)}${checked(r.value)}${disabled(r)} aria-label="${esc(r.label)}"><i></i></span>`;
export const settingRingHtml = (state = 'off') => `<svg class="k-setting-ring" data-state="${esc(state)}" viewBox="0 0 24 24" role="img" aria-label="${esc({ ok: 'Connected', warn: 'Needs attention', checking: 'Checking', off: 'Not connected' }[state] || 'Not connected')}"><circle class="track" cx="12" cy="12" r="9"/><circle class="progress" cx="12" cy="12" r="9" stroke-dasharray="56.55" stroke-dashoffset="${state === 'ok' ? 0 : state === 'checking' ? 38 : state === 'warn' ? 24.75 : 56.55}"/><path class="check" d="m8 12 2.5 2.5L16 9"/></svg>`;
export const settingTileHtml = (icon = 'settings', tone = '') => `<span class="${/^--k-[a-z0-9-]+$/.test(tone) ? 'k-setting-tile tint' : 'k-setting-tile'}"${/^--k-[a-z0-9-]+$/.test(tone) ? ` style="--k-setting-tone:var(${tone})"` : ''}>${settingIcon(icon)}</span>`;
export function settingChoiceGaugesHtml({ speed, memory, replySeconds, fastestSeconds } = {}) {
    if (Number.isFinite(replySeconds) && replySeconds > 0 && Number.isFinite(fastestSeconds))
        speed = Math.max(1, Math.round(5 * fastestSeconds / replySeconds));
    const known = Number.isFinite(speed), name = Number.isFinite(replySeconds) ? `Typical reply: ${replySeconds} seconds` : `Speed ${speed} of 5`;
    return `<span class="k-setting-gauges">${known ? `<span class="k-setting-gauge" role="img" aria-label="${esc(name)}">${settingIcon('gauge')}<span class="k-setting-pips">${Array.from({ length: 5 }, (_, i) => `<i${i < speed ? ' class="on"' : ''}></i>`).join('')}</span></span>` : ''}${Number.isFinite(memory) ? `<span>${memory} GB</span>` : ''}</span>`;
}
export function settingRowHtml(r) {
    const attrs = `${key(r)}${disabled(r)}`;
    switch (r.kind) {
        case 'switch': return `<label class="k-setting-row">${label(r)}${sw(r)}</label>`;
        case 'rail': return `<div class="k-setting-row stack">${r.label ? label(r) : ''}<div class="k-setting-rail" role="group" aria-label="${esc(r.label)}" ${key(r)}><span class="k-setting-rail-thumb" aria-hidden="true"></span>${r.options.map(o => { const v = typeof o === 'string' ? o : o.value; return `<button type="button" data-setting-option="${esc(v)}" aria-pressed="${v === r.value}"${disabled(r)}>${esc(typeof o === 'string' ? o : o.label)}</button>`; }).join('')}</div></div>`;
        case 'menu': return `<button type="button" class="k-setting-row" ${attrs} data-setting-menu data-value="${esc(r.value)}" aria-haspopup="menu" aria-expanded="false" data-setting-label="${esc(r.label)}" data-setting-options="${menuOptions(r)}">${label(r)}<span class="k-setting-value"><span data-setting-value>${esc(r.valueLabel ?? r.value)}</span>${settingIcon('updown')}</span></button>`;
        case 'slider': return `<div class="k-setting-row stack"><div class="k-setting-line"><label class="k-setting-label" for="setting-${esc(r.id)}">${esc(r.label)}</label><output class="k-setting-number" for="setting-${esc(r.id)}">${esc(r.value)}${r.unit ? ' ' + esc(r.unit) : ''}</output></div><div class="k-setting-slider"><input id="setting-${esc(r.id)}" type="range" ${attrs} min="${Number(r.min ?? 0)}" max="${Number(r.max ?? 100)}" step="${Number(r.step ?? 1)}" value="${Number(r.value)}" data-setting-unit="${esc(r.unit || '')}" style="--k-setting-progress:${pct(r.value - (r.min || 0), (r.max ?? 100) - (r.min || 0))}%"></div></div>`;
        case 'seats': return `<div class="k-setting-seats" ${key(r)} data-setting-seats data-setting-count="${Number(r.value)}" data-setting-max="${Number(r.max || 8)}" data-setting-people="${esc(JSON.stringify(r.people || []))}"><div class="k-setting-line">${label(r)}<output class="k-setting-number">${Number(r.value)}</output></div><div class="k-seats" role="group" aria-label="${esc(r.label)}"></div>${r.people?.some(Boolean) ? `<div class="k-setting-working">${r.people.filter(Boolean).length} working now</div>` : ''}</div>`;
        case 'budget': {
            const used = pct(r.used, r.total), cut = pct(r.cutoff, r.total), over = r.enabled && r.used > r.cutoff;
            return `<div class="k-setting-row stack" data-setting-budget data-used="${Number(r.used)}" data-cutoff="${Number(r.cutoff)}"><div class="k-setting-line">${label({ ...r, sub: r.sub || `${r.used} used` })}${sw({ ...r, value: r.enabled })}</div><div class="k-setting-meter"><div class="k-setting-bar${over ? ' over' : ''}" style="--k-setting-progress:${used}%;--k-setting-cutoff:${cut}%;--k-setting-tone:var(${/^--k-[a-z0-9-]+$/.test(r.tone) ? r.tone : '--k-text'})" role="meter" aria-label="${esc(r.label)} used" aria-valuemin="0" aria-valuemax="${Number(r.total)}" aria-valuenow="${Number(r.used)}"><i></i><b aria-label="Cutoff ${esc(r.cutoffLabel ?? r.cutoff)}"${r.enabled ? '' : ' hidden'}></b></div><div class="k-setting-meter-line"><span data-budget-label data-cutoff-label="${esc(r.cutoffLabel ?? r.cutoff)}">${r.enabled ? 'Cutoff ' + esc(r.cutoffLabel ?? r.cutoff) : 'No cutoff'}</span><span data-budget-over>${over ? 'Over, company work holds' : ''}</span></div></div></div>`;
        }
        case 'choices': return `<div class="k-setting-choices" role="group" aria-label="${esc(r.label)}" ${key(r)}>${r.options.map(o => `<button type="button" class="k-setting-choice" data-setting-option="${esc(o.value)}" aria-pressed="${o.value === r.value}"${disabled(r)}><span class="k-setting-radio" aria-hidden="true"></span><b>${esc(o.label || o.value)}</b>${settingChoiceGaugesHtml(o)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</button>`).join('')}</div>`;
        case 'order': return `<ol class="k-setting-order" aria-label="${esc(r.label)}" ${key(r)}>${r.options.map((o, i) => `<li data-setting-order-value="${esc(typeof o === 'string' ? o : o.value)}"><span class="k-setting-order-number">${i + 1}</span><span class="k-setting-label">${esc(typeof o === 'string' ? o : o.label)}</span><button type="button" class="k-icon-btn k-setting-up" data-setting-up aria-label="Move ${esc(typeof o === 'string' ? o : o.label)} up"${i ? '' : ' hidden'}>${settingIcon('up')}</button><button type="button" class="k-icon-btn k-setting-grip" data-setting-grip aria-label="Drag ${esc(typeof o === 'string' ? o : o.label)} to reorder">${settingIcon('grip')}</button></li>`).join('')}</ol>`;
        case 'status': return `<button type="button" class="k-setting-row" data-setting-action="${esc(r.id)}"${disabled(r)}>${label(r)}${settingRingHtml(r.state)}</button>`;
        case 'action': return `<button type="button" class="k-setting-row action has-tile" data-setting-action="${esc(r.id)}"${disabled(r)}>${settingTileHtml(r.icon || 'refresh')}${label(r)}</button>`;
        case 'danger': return `<button type="button" class="k-setting-row danger" data-setting-action="${esc(r.id)}"${disabled(r)}>${label(r)}</button>`;
        case 'play': return `<div class="k-setting-row" data-playing="${!!r.playing}">${label(r)}<span class="k-setting-wave" aria-hidden="true">${'<i></i>'.repeat(9)}</span><button type="button" class="k-setting-play" data-setting-action="${esc(r.id)}" aria-label="${r.playing ? 'Pause' : 'Play'} ${esc(r.label)}" aria-pressed="${!!r.playing}"${disabled(r)}>${settingIcon(r.playing ? 'pause' : 'play')}</button></div>`;
        case 'field': return `<label class="k-setting-row">${label(r)}<input class="k-setting-field" ${attrs} type="${r.type === 'number' ? 'number' : 'text'}" inputmode="${r.type === 'number' ? 'decimal' : 'text'}" value="${esc(r.value)}"${r.min != null ? ` min="${Number(r.min)}"` : ''}${r.step != null ? ` step="${Number(r.step)}"` : ''}></label>`;
        case 'span': {
            const a = pct(r.from, 24), b = pct(r.to, 24), segment = (left, right) => `<i style="--k-setting-span-start:${left}%;--k-setting-span-end:${right}%"></i>`;
            return `<div class="k-setting-row stack"><span class="k-setting-label">${settingIcon('moon')} ${esc(r.label)}</span><div class="k-setting-span" role="img" aria-label="${esc(r.label)} from ${esc(r.from)} to ${esc(r.to)} over 24 hours">${r.from > r.to ? segment(a, 0) + segment(0, 100 - b) : segment(a, 100 - b)}<span>12a</span><span>12p</span><span>12a</span></div></div>`;
        }
        case 'info': return `<div class="k-setting-row">${label(r)}${value(r.value)}</div>`;
        default: return `<a class="k-setting-row${r.icon ? ' has-tile' : ''}" href="${esc(r.href || '#')}" ${key(r)}>${r.icon ? settingTileHtml(r.icon, r.tone) : ''}${label(r)}${value(r.value || '')}${settingIcon('right', 'k-setting-chevron')}</a>`;
    }
}
export const settingsGroupHtml = ({ heading = '', side = '', foot = '', rows = [] }) => `<section class="k-settings-group grp">${heading ? `<h2 class="k-settings-group-head grp-head">${esc(heading)}${side ? `<span>${esc(side)}</span>` : ''}</h2>` : ''}<div class="k-settings-group-body grp-body">${rows.map(settingRowHtml).join('')}</div>${foot ? `<p class="k-settings-group-foot grp-foot">${esc(foot)}</p>` : ''}</section>`;
export const settingsPageHtml = ({ title, app = '', icon = 'settings', tone = '', groups = [], plain = false }) => `<div class="k-settings${plain ? ' k-settings-plain' : ''}"><header class="k-settings-hero">${plain ? '' : settingTileHtml(icon, tone)}<div><h1>${esc(title)}</h1>${app ? `<p>${esc(app)}</p>` : ''}</div></header>${groups.map(settingsGroupHtml).join('')}</div>`;
export function settingsSectionsHtml(sections, { grouped = false } = {}) {
    const row = s => `<li data-settings-section="${esc(s.id)}"><a class="k-settings-section" href="${esc(s.href || '#')}" data-settings-section-id="${esc(s.id)}">${settingTileHtml(s.icon, s.tone)}<span class="k-setting-label">${esc(s.label)}</span>${value(s.value || '', s.state)}${grouped ? settingIcon('right', 'k-setting-chevron') : ''}</a></li>`;
    if (!grouped)
        return `<ul>${sections.map(s => s.gap ? '<li class="gap" aria-hidden="true"></li>' : row(s)).join('')}</ul>`;
    const groups = [[]];
    for (const section of sections) {
        if (section.gap) {
            if (groups.at(-1).length)
                groups.push([]);
        }
        else
            groups.at(-1).push(section);
    }
    return `<div class="k-settings-section-groups">${groups.filter(group => group.length).map(group => `<ul class="k-settings-group-body">${group.map(row).join('')}</ul>`).join('')}</div>`;
}
export const settingsSearchHtml = app => `<label class="k-settings-search">${settingIcon('search')}<input type="search" placeholder="Search ${esc(app)} settings" aria-label="Search ${esc(app)} settings"></label>`;
export function mountSettingsSearch(input, list, sidebar) {
    if (!input)
        return () => { };
    const filter = () => {
        const query = input.value.trim().toLocaleLowerCase();
        for (const row of list.querySelectorAll('li[data-settings-section]:not(.k-lens-copy)'))
            row.hidden = !!query && !(row.querySelector('.k-setting-label')?.textContent || '').toLocaleLowerCase().includes(query);
        sidebar?.refresh();
    };
    input.addEventListener('input', filter);
    const stop = () => input.removeEventListener('input', filter);
    stop.refresh = filter;
    return stop;
}
export function mountSettingsHeader(app, { icon = 'settings', tone = '' } = {}) {
    const header = claimRoomHeader(globalThis.companyDemoLocation.pathname);
    header.update({ title: app, titleIconHtml: settingTileHtml(icon, tone) });
    return () => header.release();
}
export function mountSettingsSections(host, { selected, sections, onSelect, grouped = false, floating = false } = {}) {
    host.classList.add('k-settings-list');
    if (sections)
        host.innerHTML = settingsSectionsHtml(sections, { grouped });
    const side = glassSidebar(host, { floating, compact: true, item: 'li[data-settings-section]', itemKey: e => e.dataset.settingsSection, row: '.k-settings-section', parts: ['.k-setting-label', '.k-setting-value'] });
    const select = id => { for (const row of host.querySelectorAll('.k-settings-section:not(.k-lens-copy)')) {
        if (row.dataset.settingsSectionId === id)
            row.setAttribute('aria-current', 'page');
        else
            row.removeAttribute('aria-current');
    } side.select(id); };
    const click = e => { const row = e.target.closest('.k-settings-section'); if (!row || !onSelect)
        return; e.preventDefault(); select(row.dataset.settingsSectionId); onSelect(row.dataset.settingsSectionId); };
    host.addEventListener('click', click);
    select(selected);
    return { select, refresh: () => side.refresh(), destroy() { host.removeEventListener('click', click); side.destroy(); } };
}
export function wireSettingsParts(root, { onChange = () => { }, onAction = () => { } } = {}) {
    const menus = new Set(), cleanups = [], rails = [...root.querySelectorAll('.k-setting-rail')];
    const emit = (id, value, event) => onChange(id, value, event);
    const overflow = new Map();
    for (const rail of rails.filter(r => r.hasAttribute('data-setting-overflow'))) {
        const buttons = [...rail.querySelectorAll(':scope>button')], more = document.createElement('button');
        more.type = 'button';
        more.dataset.settingMore = '';
        more.innerHTML = ICONS.chevronDown;
        more.setAttribute('aria-label', rail.dataset.settingOverflow || 'More choices');
        more.setAttribute('aria-haspopup', 'menu');
        more.setAttribute('aria-expanded', 'false');
        more.dataset.tip = more.getAttribute('aria-label');
        rail.append(more);
        const label = b => { const copy = b.cloneNode(true); for (const n of copy.querySelectorAll('small'))
            n.before(' · '); return copy.textContent.trim(); };
        const open = event => { event.stopPropagation(); const menu = pickMenu(more, { label: more.getAttribute('aria-label'), appearance: 'settings', value: String(buttons.findIndex(b => b.getAttribute('aria-pressed') === 'true')), sections: [{ items: buttons.map((b, i) => ({ value: String(i), label: label(b), disabled: b.disabled })) }], onPick: i => buttons[Number(i)]?.click() }); if (menu)
            menus.add(menu); };
        more.addEventListener('click', open);
        cleanups.push(() => { more.removeEventListener('click', open); more.remove(); buttons.forEach(b => { b.hidden = false; b.style.removeProperty('--k-setting-option-width'); }); });
        overflow.set(rail, () => {
            if (!rail.clientWidth)
                return;
            buttons.forEach(b => b.hidden = false);
            more.hidden = false;
            const style = getComputedStyle(rail), gap = parseFloat(style.columnGap) || 0;
            const available = rail.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
            rail.dataset.settingMeasuring = '';
            const widths = new Map(buttons.map(b => [b, Math.max(b.offsetWidth, b.scrollWidth)]));
            delete rail.dataset.settingMeasuring;
            buttons.forEach(b => b.style.setProperty('--k-setting-option-width', widths.get(b) + 'px'));
            const options = buttons.filter(b => b.hasAttribute('data-setting-option')), active = options.find(b => b.getAttribute('aria-pressed') === 'true');
            const all = buttons.reduce((n, b) => n + widths.get(b) + gap, 0) - gap;
            if (options.length === buttons.length && all <= available) {
                more.hidden = true;
                return;
            }
            const visible = new Set(active ? [active] : []);
            let used = more.offsetWidth + (active ? widths.get(active) + gap : 0);
            for (const b of options) {
                if (b === active)
                    continue;
                if (used + widths.get(b) + gap > available)
                    break;
                visible.add(b);
                used += widths.get(b) + gap;
            }
            buttons.forEach(b => b.hidden = !visible.has(b));
            rail.scrollLeft = 0;
        });
    }
    const place = rail => { overflow.get(rail)?.(); const b = rail.querySelector('[aria-pressed=true]'), thumb = rail.querySelector('.k-setting-rail-thumb'); if (b && thumb) {
        thumb.style.setProperty('--k-setting-thumb-width', b.offsetWidth + 'px');
        thumb.style.setProperty('--k-setting-thumb-x', b.offsetLeft + 'px');
    } };
    const resize = new ResizeObserver(() => rails.forEach(place));
    rails.forEach(r => { resize.observe(r); place(r); });
    const orderChanged = (list, event) => { [...list.children].forEach((li, i) => { li.querySelector('.k-setting-order-number').textContent = i + 1; li.querySelector('[data-setting-up]').hidden = i === 0; }); emit(list.dataset.setting, [...list.children].map(li => li.dataset.settingOrderValue), event); };
    for (const wrap of root.querySelectorAll('[data-setting-seats]')) {
        const host = wrap.querySelector('.k-seats'), people = JSON.parse(wrap.dataset.settingPeople), max = Number(wrap.dataset.settingMax);
        const draw = n => { setSeats(host, { max, n, people }); wrap.querySelector('output').value = n; };
        draw(Number(wrap.dataset.settingCount));
        const pick = e => { const seat = e.target.closest('[data-seat]'); if (seat) {
            const n = Number(seat.dataset.seat);
            draw(n);
            emit(wrap.dataset.setting, n, e);
        } };
        host.addEventListener('click', pick);
        cleanups.push(() => host.removeEventListener('click', pick));
    }
    const click = e => {
        const menu = e.target.closest('[data-setting-menu]');
        if (menu) {
            const options = JSON.parse(menu.dataset.settingOptions);
            const opened = pickMenu(menu, { appearance: 'settings', label: menu.dataset.settingLabel, value: menu.dataset.value ?? options.flatMap(s => s.items).find(o => (o.label || o.value) === menu.querySelector('[data-setting-value]').textContent)?.value, sections: options, onPick: v => { menu.dataset.value = v; menu.querySelector('[data-setting-value]').textContent = options.flatMap(s => s.items).find(o => o.value === v)?.label || v; emit(menu.dataset.setting, v, e); } });
            if (opened)
                menus.add(opened);
            return;
        }
        const option = e.target.closest('[data-setting-option]');
        if (option) {
            const group = option.closest('[data-setting]');
            if (!group || !root.contains(group))
                return;
            for (const b of group.querySelectorAll('[data-setting-option]'))
                b.setAttribute('aria-pressed', String(b === option));
            if (group.classList.contains('k-setting-rail'))
                place(group);
            emit(group.dataset.setting, option.dataset.settingOption, e);
            return;
        }
        const up = e.target.closest('[data-setting-up]');
        if (up) {
            const li = up.closest('li'), list = li.parentElement;
            if (li.previousElementSibling) {
                list.insertBefore(li, li.previousElementSibling);
                orderChanged(list, e);
                (up.hidden ? li.querySelector('[data-setting-grip]') : up).focus();
            }
            return;
        }
        const action = e.target.closest('[data-setting-action]');
        if (action)
            onAction(action.dataset.settingAction, { element: action, event: e });
    };
    const input = e => {
        const field = e.target.closest('input[data-setting]');
        if (!field)
            return;
        if (field.type === 'range') {
            field.style.setProperty('--k-setting-progress', pct(field.valueAsNumber - Number(field.min), Number(field.max) - Number(field.min)) + '%');
            field.closest('.k-setting-row').querySelector('output').value = field.value + (field.dataset.settingUnit ? ' ' + field.dataset.settingUnit : '');
            emit(field.dataset.setting, field.valueAsNumber, e);
        }
    };
    const change = e => {
        const field = e.target.closest('input[data-setting]');
        if (!field || field.type === 'range')
            return;
        const budget = field.closest('[data-setting-budget]');
        if (budget) {
            const over = field.checked && Number(budget.dataset.used) > Number(budget.dataset.cutoff);
            budget.querySelector('.k-setting-bar').classList.toggle('over', over);
            budget.querySelector('.k-setting-bar>b').hidden = !field.checked;
            const label = budget.querySelector('[data-budget-label]');
            label.textContent = field.checked ? 'Cutoff ' + label.dataset.cutoffLabel : 'No cutoff';
            budget.querySelector('[data-budget-over]').textContent = over ? 'Over, company work holds' : '';
        }
        emit(field.dataset.setting, field.type === 'checkbox' ? field.checked : field.type === 'number' ? field.valueAsNumber : field.value, e);
    };
    let drag = null;
    const down = e => { const grip = e.target.closest('[data-setting-grip]'); if (!grip || e.button !== 0)
        return; drag = { grip, li: grip.closest('li'), moved: false }; grip.setPointerCapture(e.pointerId); };
    const move = e => { if (!drag)
        return; const list = drag.li.parentElement, li = document.elementFromPoint(e.clientX, e.clientY)?.closest('.k-setting-order>li'); if (li && li !== drag.li && li.parentElement === list) {
        const after = e.clientY > li.getBoundingClientRect().top + li.offsetHeight / 2;
        list.insertBefore(drag.li, after ? li.nextSibling : li);
        drag.moved = true;
    } };
    const end = e => { if (!drag)
        return; if (drag.moved)
        orderChanged(drag.li.parentElement, e); drag = null; };
    for (const [name, fn] of Object.entries({ click, input, change, pointerdown: down, pointermove: move, pointerup: end, pointercancel: end }))
        root.addEventListener(name, fn);
    return () => { resize.disconnect(); for (const menu of menus)
        menu.close(); cleanups.forEach(fn => fn()); for (const [name, fn] of Object.entries({ click, input, change, pointerdown: down, pointermove: move, pointerup: end, pointercancel: end }))
        root.removeEventListener(name, fn); };
}
