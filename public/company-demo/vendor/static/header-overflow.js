import { cornerPanel } from './corner-panel.js';
import { esc } from './ui.js';
import { onRoute } from './router.js';
export function wireHeaderOverflow(header, { extraActions = [], activate = button => button.click() } = {}) {
    const corner = header.querySelector('.os-cluster');
    const secondary = [...corner.querySelectorAll('[data-new-ticket],[data-ask-jane],[data-account]')];
    for (const button of secondary)
        button.setAttribute('data-corner-secondary', '');
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'k-icon-btn k-header-overflow';
    more.setAttribute('data-header-more', '');
    more.setAttribute('aria-haspopup', 'dialog');
    more.setAttribute('aria-expanded', 'false');
    more.innerHTML = '<span aria-hidden="true">•••</span><span class="k-count" aria-hidden="true"></span>';
    corner.append(more);
    const media = matchMedia('(max-width: 940px)');
    let picker = null, next = null, alive = true;
    const close = () => { next = null; picker?.destroy(); picker = null; };
    const update = () => {
        const compact = media.matches && !/^\/(?:jane|chat|money)(?:\/|$)/.test(globalThis.companyDemoLocation.pathname) && !header.classList.contains('corp-top');
        corner.toggleAttribute('data-compact', compact);
        more.hidden = !compact && !extraActions.length;
        const count = compact ? corner.querySelector('[data-account] .k-count')?.textContent || '' : '';
        if (more.lastElementChild.textContent !== count)
            more.lastElementChild.textContent = count;
        more.setAttribute('aria-label', `More controls${count ? `, ${count} need you` : ''}`);
    };
    const open = () => {
        if (picker)
            return picker.close();
        const choices = [...(corner.hasAttribute('data-compact') ? secondary.filter(button => !button.hidden).map(button => ({ label: button.getAttribute('aria-label'), disabled: button.disabled, run: () => activate(button, more) })) : []), ...extraActions];
        picker = cornerPanel(more, { label: 'Controls', className: 'k-panel-pop', width: '280px', html: `<div class="k-panel-head"><h2 class="k-h3">Controls</h2><button type="button" class="k-icon-btn" data-controls-close aria-label="Close controls">×</button></div><div class="k-settings-group-body">${choices.map((action, i) => `<button type="button" class="k-setting-row" data-header-command="${i}"${action.disabled ? ' disabled' : ''}><span class="k-setting-label">${esc(action.label)}</span></button>`).join('')}</div>`, onClose: () => { picker = null; const action = next; next = null; if (alive && action)
                queueMicrotask(() => { if (alive)
                    action(); }); } });
        picker.el.querySelector('[data-controls-close]').onclick = () => picker?.close();
        for (const button of picker.el.querySelectorAll('[data-header-command]'))
            button.onclick = () => { const action = choices[Number(button.dataset.headerCommand)]; next = () => action.run(more); picker.close(null, { restore: false }); };
    };
    more.addEventListener('click', open);
    const resize = () => { close(); update(); };
    media.addEventListener('change', resize);
    const off = onRoute(() => { close(); update(); });
    const observer = new MutationObserver(update);
    const account = corner.querySelector('[data-account]');
    if (account)
        observer.observe(account, { attributes: true, childList: true, subtree: true, attributeFilter: ['aria-label'] });
    update();
    return () => { alive = false; close(); off(); observer.disconnect(); media.removeEventListener('change', resize); more.removeEventListener('click', open); more.remove(); corner.removeAttribute('data-compact'); for (const button of secondary)
        button.removeAttribute('data-corner-secondary'); };
}
