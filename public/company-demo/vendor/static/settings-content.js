import { settingRowHtml, wireSettingsParts } from './settings-parts.js';
let serial = 0;
export function mountSettingsContent(root) {
    if (!document.getElementById('settings-content-css')) {
        const style = document.createElement('link');
        style.id = 'settings-content-css';
        style.rel = 'stylesheet';
        style.href = '/company-demo/vendor/ds/settings-content.css';
        document.head.append(style);
    }
    let stopped = false;
    const parts = new Map();
    const selects = new Map();
    const wire = host => parts.set(host, wireSettingsParts(host, { onChange(id, value) {
            const select = selects.get(id)?.select;
            if (!select || select.disabled)
                return;
            select.value = value;
            select.dispatchEvent(new Event('change', { bubbles: true }));
            queueMicrotask(draw);
        } }));
    const progress = input => input.style.setProperty('--k-setting-progress', `${Math.max(0, Math.min(100, (Number(input.value) - Number(input.min || 0)) / (Number(input.max || 100) - Number(input.min || 0)) * 100))}%`);
    const put = (node, ...names) => { for (const name of names)
        if (!node.classList.contains(name))
            node.classList.add(name); };
    const drop = (node, ...names) => { for (const name of names)
        if (node.classList.contains(name))
            node.classList.remove(name); };
    function draw() {
        if (stopped)
            return;
        for (const [id, { select, host }] of selects) {
            if (!root.contains(select) || !root.contains(host) || select.dataset.settingsSource !== id) {
                host.remove();
                selects.delete(id);
            }
        }
        for (const group of root.querySelectorAll('.k-group')) {
            drop(group, 'k-group');
            put(group, 'k-settings-group', 'grp');
        }
        for (const head of root.querySelectorAll('.k-group-head')) {
            drop(head, 'k-group-head');
            put(head, 'k-settings-group-head', 'grp-head');
        }
        for (const foot of root.querySelectorAll('.k-group-foot')) {
            drop(foot, 'k-group-foot');
            put(foot, 'k-settings-group-foot', 'grp-foot');
        }
        for (const list of root.querySelectorAll('.k-ledger')) {
            drop(list, 'k-ledger', 'dense');
            put(list, 'k-settings-group-body', 'grp-body');
            for (const row of list.children)
                put(row, 'k-setting-row');
        }
        for (const row of root.querySelectorAll('.k-row')) {
            drop(row, 'k-row', 'wrap');
            put(row, 'k-setting-row');
        }
        for (const label of root.querySelectorAll('.k-ledger-label,.k-row-main'))
            put(label, 'k-setting-label');
        for (const value of root.querySelectorAll('.k-ledger-value'))
            put(value, 'k-setting-value');
        for (const field of root.querySelectorAll('input.k-input:not([type=password])')) {
            drop(field, 'k-input');
            put(field, 'k-setting-field');
        }
        for (const rail of root.querySelectorAll('.k-seg')) {
            if (rail.querySelector('select,input'))
                continue;
            drop(rail, 'k-seg', 'seg-wide');
            put(rail, 'k-setting-rail');
            rail.dataset.setting = `legacy-rail-${++serial}`;
            rail.insertAdjacentHTML('afterbegin', '<span class="k-setting-rail-thumb" aria-hidden="true"></span>');
            for (const [i, button] of [...rail.querySelectorAll('button')].entries())
                button.dataset.settingOption = String(i);
            const host = document.createElement('div');
            host.className = 'k-settings-control';
            rail.before(host);
            host.append(rail);
            wire(host);
        }
        for (const select of root.querySelectorAll('select:not([data-settings-source])')) {
            const id = `legacy-menu-${++serial}`, row = select.closest('.k-setting-row');
            if (!row || row.querySelectorAll('select').length !== 1)
                continue;
            const labelNode = row.querySelector('label,.k-setting-label'), sub = labelNode?.querySelector('small')?.textContent || '';
            const label = labelNode?.textContent.replace(sub, '').trim() || select.getAttribute('aria-label') || 'Choose';
            const holder = document.createElement('div');
            holder.innerHTML = settingRowHtml({ kind: 'menu', id, label, sub, value: select.value,
                valueLabel: select.selectedOptions[0]?.textContent, disabled: select.disabled,
                options: [...select.options].map(option => ({ value: option.value, label: option.textContent })) });
            const menu = holder.firstElementChild;
            select.dataset.settingsSource = id;
            const host = document.createElement('div');
            host.className = 'k-settings-control';
            host.append(menu);
            put(row, 'k-settings-native-source');
            row.before(host);
            selects.set(id, { select, row, menu, host });
            wire(host);
        }
        for (const input of root.querySelectorAll('input[type=range]:not([data-settings-slider])')) {
            const row = input.closest('.k-setting-row');
            if (!row)
                continue;
            drop(row, 'k-ledger-range');
            put(row, 'stack');
            const track = document.createElement('div');
            track.className = 'k-setting-slider';
            input.before(track);
            track.append(input);
            drop(input, 'k-range');
            input.dataset.settingsSlider = '';
            progress(input);
        }
        for (const [id, bridge] of selects) {
            const { select, row, menu, host } = bridge;
            if (!root.contains(select)) {
                host.remove();
                selects.delete(id);
                continue;
            }
            put(row, 'k-settings-native-source');
            if (menu.hidden !== row.hidden)
                menu.hidden = row.hidden;
            if (menu.disabled !== select.disabled)
                menu.disabled = select.disabled;
            if (menu.dataset.value !== select.value)
                menu.dataset.value = select.value;
            const options = JSON.stringify([{ items: [...select.options].map(option => ({ value: option.value, label: option.textContent, disabled: option.disabled })) }]);
            if (menu.dataset.settingOptions !== options)
                menu.dataset.settingOptions = options;
            const label = select.selectedOptions[0]?.textContent || '';
            if (menu.querySelector('[data-setting-value]').textContent !== label)
                menu.querySelector('[data-setting-value]').textContent = label;
        }
        for (const range of root.querySelectorAll('input[data-settings-slider]'))
            progress(range);
        for (const [host, stop] of parts)
            if (!root.contains(host)) {
                stop();
                parts.delete(host);
            }
        observer.takeRecords();
    }
    const observer = new MutationObserver(draw);
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'disabled', 'hidden', 'selected', 'aria-pressed'] });
    const input = event => { if (event.target.matches('input[data-settings-slider]'))
        progress(event.target); };
    root.addEventListener('input', input);
    draw();
    return () => { stopped = true; observer.disconnect(); for (const stop of parts.values())
        stop(); parts.clear(); root.removeEventListener('input', input); selects.clear(); };
}
