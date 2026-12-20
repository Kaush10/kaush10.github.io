import { avatar, esc, ICONS } from './ui.js';
import { appIcon } from './app-icons.js';
import { areaWords } from './area-words.js';
const CSS = `
.inbox-row { position: relative; display: flex; align-items: center; gap: var(--k-s3); min-height: 72px; padding: var(--k-s3) var(--k-s4) var(--k-s3) var(--k-s5); text-decoration: none; color: inherit; width: 100%; text-align: left; background: none; border: 0; font: inherit; cursor: pointer; }
.inbox-row[aria-current="true"] { background: var(--k-surface-2); }
.inbox-dot { position: absolute; left: 8px; top: 50%; width: 6px; height: 6px; margin-top: -3px; border-radius: 50%; background: var(--k-text); }
.inbox-row .k-row-main { min-width: 0; flex: 1; }
.inbox-top { display: flex; align-items: baseline; gap: var(--k-s2); min-height: var(--k-pill-h-sm); }
.inbox-from { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 400; }
.inbox-row.unread .inbox-from { font-weight: 600; }
.inbox-time { flex: none; color: var(--k-text-3); font-size: var(--k-t-xs); }
.inbox-new[aria-hidden="true"] { visibility: hidden; }
.inbox-title, .inbox-prev { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.inbox-title { font-size: var(--k-t-sm); }
.inbox-prev { font-size: var(--k-t-sm); color: var(--k-text-2); }
.inbox-eyebrow { font-size: var(--k-t-xs); color: var(--k-text-3); }
.inbox-tags { display: flex; align-items: center; gap: var(--k-s2); margin-bottom: var(--k-s1); }
.inbox-ask-meta { min-width: 0; margin: var(--k-s1) 0 0; color: var(--k-text-3); font-size: var(--k-t-xs); }
.inbox-ask-meta .k-signal.wait::before { background: var(--k-warn); }   /* waiting on him reads amber, as in the reader */
.inbox-ask-about { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.inbox-thumb, .inbox-glyph { flex: none; width: 44px; height: 44px; border-radius: 10px; display: grid; place-items: center; overflow: hidden; }
.inbox-thumb { background: var(--k-surface-2); box-shadow: inset 0 0 0 1px var(--k-line); color: var(--k-text-3); position: relative; }
.inbox-thumb img { width: 100%; height: 100%; object-fit: cover; object-position: top; }
.inbox-thumb:has(img)::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px var(--k-line-strong); }
.inbox-glyph { background: var(--k-surface-2); color: var(--k-text-2); }
.inbox-glyph svg, .inbox-thumb > svg { width: 20px; height: 20px; }
.inbox-glyph.alert { color: var(--k-text-3); }
.inbox-glyph.alert.live { background: color-mix(in srgb, var(--k-bad) 16%, transparent); color: var(--k-bad); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--k-bad) 40%, transparent); }   /* an alert is a problem now: red (amber is only his asks) */
.inbox-glyph.sm { width: 24px; height: 24px; border-radius: 7px; }
.inbox-glyph.sm svg { width: 14px; height: 14px; }
.inbox-row.alerting::before { content: ""; position: absolute; left: 0; top: 12px; bottom: 12px; width: 2px; border-radius: 2px; background: var(--k-bad); }
.inbox-glyph.upgrade { background: color-mix(in srgb, var(--k-pink) 14%, transparent); color: var(--k-pink); }
.inbox-pink { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: var(--k-pink); margin-right: 6px; vertical-align: 1px; }
.inbox-kind b { color: var(--k-text-2); font-weight: 500; }
.inbox-kind.alert.live b { color: var(--k-bad); }
.inbox-title.lead { margin-top: 1px; font-size: var(--k-t); line-height: 1.35; white-space: normal; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }   /* a title wraps to two lines, never cut mid-word (review 10-31 pm) */
.inbox-row.unread .inbox-title.lead { font-weight: 600; }
.inbox-row > .k-avatar, .inbox-row > .k-orb { margin-inline: 6px; } /* faces sit in the same 44 px column as tiles, so every title lines up */
.inbox-kind { flex: 1; min-width: 0; color: var(--k-text-3); font-size: var(--k-t-xs); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.inbox-title.letter { font: 600 var(--k-t) / 1.3 var(--k-font-display); letter-spacing: -0.01em; white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
`;
export function ensureInboxRowsCss() {
    if (document.head && !document.getElementById('inbox-rows-css'))
        document.head.append(Object.assign(document.createElement('style'), { id: 'inbox-rows-css', textContent: CSS }));
}
export const short = (iso, dateOnly = false) => {
    if (!iso)
        return '';
    const d = new Date(iso);
    const today = d.toDateString() === new Date().toDateString();
    if (dateOnly)
        return today ? 'Today' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return today ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};
export const pill = (i) => (i.tag ? `<span class="k-pill sm ${esc(i.tag.tone)}">${esc(i.tag.label)}</span>` : '');
export const signal = (i) => (i.tag ? `<span class="k-signal ${esc(i.tag.tone)}">${esc(i.tag.label)}</span>` : '');
export const projectName = (p) => (p ? esc(areaWords(p)) : '');
export const who = (from) => (from.staffId === 'JANE' || from.name === 'The company' ? '<span class="k-orb" style="--size:32px" data-state="idle" aria-hidden="true"><i></i></span>' : avatar({ id: from.staffId, name: from.name }));
export const hrefOf = (id) => `/inbox/${id}`;
export const linkOf = (i) => (i.type === 'delivery' && i.request && !i.parts ? `/inbox/shipped/${i.request}` : hrefOf(i.id));
const mg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const MAIL_GLYPH = {
    letter: mg('<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m3.5 7 8.5 6.5L20.5 7"/>'),
    alert: mg('<path d="M12 4 2.8 19.5h18.4L12 4Z"/><path d="M12 10v4.5M12 17.2v.3"/>'),
    delivery: mg('<path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5v-7Z"/><path d="m4 8.5 8 4.5 8-4.5M12 13v7"/>'),
    upgrade: mg('<path d="M12 19V6M6.5 11.5 12 6l5.5 5.5"/><path d="M18.5 3.5v3M17 5h3"/>'),
};
export function wireInboxImages(root) {
    const error = event => {
        if (event.target.matches?.('.inbox-thumb img')) {
            const thumb = event.target.parentElement;
            thumb._inboxFailedSrc = event.target.getAttribute('src');
            thumb.innerHTML = MAIL_GLYPH.delivery;
        }
    };
    root.addEventListener('error', error, true);
    return () => root.removeEventListener('error', error, true);
}
export const inboxRow = (i, { href = true, current = false, side = false, archive = false, overview = false } = {}) => {
    ensureInboxRowsCss();
    const quick = archive ? `<button type="button" class="k-key" data-quick-archive="${esc(i.id)}" aria-label="Archive ${esc(i.title)}">${ICONS.archive}</button>` : '';
    if (overview) {
        const feature = i.kind === 'delivery';
        return `<li class="inbox-entry inbox-overview k-card k-glass-clear" data-id="${esc(i.id)}"><a class="inbox-overview-link inbox-row${side ? ' k-side-row' : ''}${i.unread ? ' unread' : ''}" href="${esc(linkOf(i))}" data-link${current ? ' aria-current="true"' : ''}><div class="k-row-main"><div class="inbox-card-meta k-faint">${feature ? projectName(i.project) || 'Feature' : esc(i.blocked?.name || i.from.name)} · ${esc(short(i.activityAt || i.at, i.dateOnly))}${i.unread ? '<span class="inbox-dot" role="img" aria-label="Unread"></span>' : ''}</div><h3 class="k-card-title">${esc(i.title)}</h3>${feature ? `<div class="inbox-overview-text k-prose">${esc(i.overviewText || i.preview)}</div><span class="k-faint">Open overview${i.parts?.length ? ` · ${i.parts.length} delivery records` : ''}</span>` : `<p class="k-card-sub">${esc(i.blocked?.need || i.preview || 'Your reply is needed.')}</p>${signal(i)}`}</div></a>${quick}</li>`;
    }
    const cut = (t) => String(t || '').replace(/(…|\.\.\.)$/, '').trim().toLowerCase();
    const repeat = !!i.preview && (cut(i.preview).startsWith(cut(i.title)) || cut(i.title).startsWith(cut(i.preview)));
    const time = `<span class="inbox-time"><span class="k-pill sm plain inbox-new"${i.isNew ? '' : ' aria-hidden="true"'}>New</span> ${esc(short(i.activityAt || i.at, i.dateOnly))}</span>`;
    const prev = repeat ? '' : `<div class="inbox-prev">${esc(i.preview)}</div>`;
    const SETTLED = new Set(['Done', 'Resolved', 'Recovered']);
    const live = i.type === 'alert' && i.kind !== 'reminder' && !i.done && ![i.tag?.label, i.state].some(w => SETTLED.has(w));
    const lead = i.kind === 'jane' ? who(i.from) : i.kind === 'reminder' ? `<span class="inbox-glyph" role="img" aria-label="Reminder">${ICONS.clock}</span>`
        : i.type === 'delivery' ? `<span class="inbox-thumb" role="img" aria-label="Delivery">${i.shots?.length ? `<img src="/api/shots?f=${encodeURIComponent(i.shots[0])}" alt="" loading="lazy">` : MAIL_GLYPH.delivery}</span>`
            : i.type === 'upgrade' ? `<span class="inbox-glyph upgrade" role="img" aria-label="Upgrade">${MAIL_GLYPH.upgrade}</span>`
                : i.type === 'letter' ? `<span class="inbox-glyph letter" role="img" aria-label="Letter">${MAIL_GLYPH.letter}</span>`
                    : i.type === 'alert' ? `<span class="inbox-glyph alert${live ? ' live' : ''}" role="img" aria-label="Alert">${MAIL_GLYPH.alert}</span>` : who(i.from);
    const from = esc(i.from.name.replace(/^The company$/, 'the company'));
    const kicker = (word, extra = '') => `<div class="inbox-top"><span class="inbox-kind ${i.type}${live ? ' live' : ''}">${i.type === 'upgrade' ? '<i class="inbox-pink" aria-hidden="true"></i>' : ''}<b>${word}</b> from ${from}${extra}</span>${time}</div>`;
    const main = i.kind === 'jane' ? `<div class="inbox-top"><span class="inbox-kind"><b>Jane · notice</b></span>${time}</div><div class="inbox-title lead">${esc(i.title)}</div>${prev}`
        : i.kind === 'reminder' ? `${kicker('Reminder')}<div class="inbox-title lead">${esc(i.title)}</div>${prev}`
            : i.type === 'delivery'
                ? `${kicker(i.state === 'In review' ? 'Delivery record · in review' : 'Delivery', i.project ? ` · ${projectName(i.project)}` : '')}<div class="inbox-title lead">${esc(i.title)}</div>${i.preview ? `<div class="inbox-prev">${esc(i.preview)}</div>` : ''}`
                : i.type === 'upgrade'
                    ? `${kicker('Upgrade')}<div class="inbox-title lead">${esc(i.title)}</div>${i.preview ? `<div class="inbox-prev">${esc(i.preview)}</div>` : ''}`
                    : i.type === 'alert'
                        ? `${kicker('Alert')}<div class="inbox-title lead">${esc(i.title)}</div>${prev}`
                        : i.type === 'letter'
                            ? `${kicker('Letter')}<div class="inbox-title letter">${esc(i.title)}</div>`
                            : i.kind === 'pref'
                                ? `<div class="inbox-top"><span class="inbox-from">Jane: ${esc(i.title.toLowerCase())}</span>${time}</div><div class="inbox-title">${esc(i.preview)}</div>`
                                : `<div class="inbox-top"><span class="inbox-from">${esc(i.blocked?.name || i.from.name)}</span>${time}</div>
      <div class="inbox-title">${esc(i.title)}</div><div class="inbox-tags inbox-ask-meta">${signal(i)}${repeat || !i.preview ? (i.project ? `<span class="inbox-eyebrow">${projectName(i.project)}</span>` : '') : `<span class="inbox-ask-about">${esc(i.preview)}</span>`}</div>`;
    const parts = deliveryPartsText(i);
    const body = `${i.unread ? '<span class="inbox-dot" aria-label="Unread"></span>' : ''}${lead.replace(/^<span\b/, '<span data-key="inbox-identity"')}<div class="k-row-main" data-key="inbox-message">${main}${parts ? `<div class="inbox-prev">${esc(parts)}</div>` : ''}</div>`;
    const cls = `k-row inbox-row${side ? ' k-side-row' : ''}${i.unread ? ' unread' : ''}${i.quiet ? ' quiet' : ''}${i.type ? ` is-${i.type}` : ''}${live ? ' alerting' : ''}`;
    return `<li${archive ? ' class="inbox-entry"' : ''} data-id="${esc(i.id)}">${href ? `<a class="${cls}" href="${esc(linkOf(i))}" data-link${current ? ' aria-current="true"' : ''}>${body}</a>` : `<div class="${cls}">${body}</div>`}${quick}</li>`;
};
export function deliveryPartsText(i) {
    if (!i.parts?.length)
        return '';
    if (i.groupKind === 'cause')
        return `${i.shipmentCount} shipments · same repair`;
    return i.parentShipped ? 'Includes earlier deliveries' : i.shipmentRoot?.state === 'building' ? 'Some parts are ready · work continues' : 'Some parts are ready';
}
export const inboxCardHtml = ({ items = [], unreadCount = 0, needsYouCount = 0 }) => `<div class="k-card-head">${appIcon('inbox', { size: 'card' })}
    <div><h3 class="k-card-title">${needsYouCount ? 'Needs you' : 'Inbox'}</h3><p class="k-card-sub">${needsYouCount ? `${needsYouCount} ${needsYouCount === 1 ? 'item needs' : 'items need'} your attention` : unreadCount ? `${unreadCount} unread` : items.length ? 'You’re caught up' : 'Nothing needs you'}</p></div><span class="k-spacer"></span>
    <a class="k-btn ghost" href="/inbox" data-link>Open inbox</a></div>
  ${items.length ? `<ul class="k-list">${items.slice(0, 3).map((i) => inboxRow(i)).join('')}</ul>` : ''}`;
