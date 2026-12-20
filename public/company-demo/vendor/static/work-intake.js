import { esc, ICONS, avatar } from './ui.js';
import { listEnd } from './auto-load.js';
const row = (href, title, sub, key) => `<a class="k-row wrap" data-key="${esc(key)}" href="${esc(href)}" data-link><span class="k-row-main"><b class="k-row-title">${esc(title)}</b><span class="k-row-sub">${esc(sub)}</span></span>${ICONS.chevron}</a>`;
export function intakeHtml(state) {
    const filers = state.data?.filers || [];
    const total = filers.reduce((sum, filer) => sum + filer.filed, 0);
    const folded = filers.reduce((sum, filer) => sum + filer.folded, 0);
    return `<details class="k-dayfold cw-sec" data-intake data-key="work-intake"${state.open ? ' open' : ''}><summary>${ICONS.chevron}<b>Where work comes from</b><span>Today</span></summary>${state.open ? `
    ${state.loading && !state.data ? '<p class="k-muted" role="status">Reading today’s reports…</p>' : ''}
    ${state.error ? `<p role="alert">${esc(state.error)}</p><button type="button" class="k-btn ghost" data-intake-retry>Try again</button>` : ''}
    ${state.data ? `<p class="k-muted">${total} filed today · ${folded} folded into an existing cause</p>${filers.length ? filers.map(filer => { const shown = state.shown.get(filer.name) || 20; return `<details class="k-dayfold" data-filer="${esc(filer.name)}" data-key="filer-${esc(filer.name)}"${state.filers.has(filer.name) ? ' open' : ''}><summary>${ICONS.chevron}${filer.person ? avatar(filer.person, { size: 'sm' }) : ''}<b>${esc(filer.name)}</b><span>${filer.filed} filed · ${filer.folded} folded</span></summary>${state.filers.has(filer.name) ? filer.entries.slice(0, shown).map(entry => row(entry.href, entry.title, `${entry.folded ? 'Folded' : 'New ticket'} · ${entry.reason}`, entry.id)).join('') + (filer.entries.length > shown ? listEnd('data-intake-more', 'More reports') : '') : ''}</details>`; }).join('') : '<p class="k-muted">No reports today.</p>'}` : ''}` : ''}</details>`;
}
export function causeReportsHtml(ticket, { open = false, selected = '', shown = 20 } = {}) {
    const reports = [...(ticket.causeReports || []), ...(ticket.previousCauseReports || [])], report = reports.find(row => row.id === selected);
    const href = `/apps/company/work/${ticket.id}`;
    return `${reports.length ? `<section class="cw-sec"><details class="k-dayfold" data-cause-fold data-key="cause-${esc(ticket.id)}"${open ? ' open' : ''}><summary>${ICONS.chevron}<b>Same cause as ${reports.length} other${reports.length === 1 ? '' : 's'}</b></summary>${open ? `${report ? `<article data-cause-report="${esc(report.id)}"><a class="k-back" href="${href}" data-link>${ICONS.back}<span>All reports</span></a><h2 class="k-eyebrow">From ${esc(report.from)}</h2><p>${esc(report.reason)}</p><blockquote class="cw-ask">${esc(report.ask)}</blockquote>${report.images?.map(image => `<a class="k-row" href="/api/request-images/${esc(image.id)}" target="_blank" rel="noopener">${esc(image.name)}</a>`).join('') || ''}</article>` :
        reports.slice(0, shown).map(report => row(report.href || `${href}?report=${report.id}`, report.title, `From ${report.from} · ${report.reason}`, report.id)).join('') + (reports.length > shown ? listEnd('data-cause-more', 'More reports') : '')}` : ''}</details></section>` : ''}
    ${ticket.causeRelated?.length ? `<section class="cw-sec"><h2 class="k-eyebrow">Possibly related</h2>${ticket.causeRelated.map(related => row(`/apps/company/work/${related.id}`, related.title, related.reason, related.id)).join('')}</section>` : ''}`;
}
