import { loadPeople, cache } from './session-activity.js';
import { esc, ICONS } from './ui.js';
import { claimRoomHeader } from './room-header.js';
import { syncFrameMarks } from './frame-marks.js';
export function mountMailRoom(root, [id]) {
    id = id.toUpperCase();
    let gone = false, off = null;
    const targetMail = /^#M\d+$/.test(globalThis.companyDemoLocation.hash) ? globalThis.companyDemoLocation.hash.slice(1) : null;
    const desk = !document.body.classList.contains('ph');
    const bar = desk ? null : claimRoomHeader(globalThis.companyDemoLocation.pathname);
    const context = (name) => bar?.update({ subtitleHtml: esc(name), onBack: () => off?.back() || false });
    context(id);
    const wait = `<i class="k-skel-t" style="--w:3.6em" aria-hidden="true"></i><span class="k-sr-only">${esc(id)}</span>`;
    const back = `<a class="ca-mail-return" href="/apps/company/${encodeURIComponent(id)}" data-link aria-label="Back to ${esc(id)}"><span class="k-icon-btn" aria-hidden="true">${ICONS.back}</span>`;
    root.innerHTML = `<div class="ca-mail-room">
    <h1 class="k-sr-only">Mail</h1>
    <section aria-label="Mail" data-work-mail></section></div>`;
    syncFrameMarks();
    const head = desk ? Object.assign(document.createElement('div'), { className: 'ca-mail-title', innerHTML: `${back}</a><h2 class="k-stat-label" aria-hidden="true">Mail</h2><span class="k-faint" data-person>${wait}</span>` }) : null;
    const name = (r) => { const p = r.people?.find((x) => x.id === id); if (p && !gone) {
        context(p.name);
        if (head) {
            head.querySelector('[data-person]').textContent = p.name;
            head.querySelector('.ca-mail-return').setAttribute('aria-label', `Back to ${p.name}`);
        }
    } return p; };
    const fallback = () => { if (gone)
        return; const el = head?.querySelector('[data-person]'); if (el?.querySelector('.k-skel-t'))
        el.textContent = id; };
    if (!(cache.people && name(cache)))
        loadPeople().then((r) => { if (!name(r))
            fallback(); }).catch(fallback);
    import('./company-mail.js').then(m => { if (!gone)
        off = m.mountCompanyMail(root.querySelector('[data-work-mail]'), { personId: id, targetMail, head }); }).catch(() => { if (!gone)
        root.querySelector('[data-work-mail]').textContent = 'Mail could not be loaded. Return to chat and try again.'; });
    return () => { gone = true; off?.destroy(); bar?.release(); };
}
