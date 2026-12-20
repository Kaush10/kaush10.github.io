import { linkHref } from './internal-links.js';
import { liveRefresh } from './live.js';
import { api } from './api.js';
import { ICONS, esc } from './ui.js';
import { live, store } from './live.js';
import { onRoute } from './router.js';
import { cornerPanel } from './corner-panel.js';
import { captureList } from './motion.js';
import { appIcon } from './app-icons.js';
import { dragSort } from './drag-sort.js';
import { DEFAULT_PINS, FULL_MESSAGE, PIN_LIMIT, PLACES, SPACES, SECTION_IDS, findPlaces, placeFor, savedLayout, spaceFor } from './launcher-places.js';
const mounted = new Set();
const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.75"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4l16 16M9.9 5.8A9.7 9.7 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.8 3.5M6.2 7.3A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9.4 9.4 0 0 0 4.1-.9"/></svg>';
const GRIP = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="7" r="1.4"/><circle cx="15" cy="7" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="17" r="1.4"/><circle cx="15" cy="17" r="1.4"/></svg>';
const PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/></svg>';
export function mountAppDrawer(trigger) {
    let panel = null, alive = true, pins = [...DEFAULT_PINS], sections = [...SECTION_IDS], hidden = [], loaded = false, editing = false, saving = false, query = '', hit = 0;
    let message = '', unread = 0, working = 0, loading = null, refreshing = null, hold = null, drag = null, ignoreClickUntil = 0;
    let pressed = false, release = null, pendingDraw = null, lifting = null;
    const here = () => placeFor(globalThis.companyDemoLocation.pathname).id;
    const remoteOnPhone = link => link.dataset.place === 'tv' && document.body.classList.contains('ph');
    const openRemote = () => import('./samsung-remote.js').then(m => m.openSamsungRemote()).catch(() => { });
    const icon = (place, size, state = true) => appIcon(place.glyph || place.parent || place.id, { fallback: place.icon, size, ...(state ? { stateId: place.id } : {}), extra: `k-launch-icon${here() === place.id ? ' lit' : ''}` });
    const tile = (place, i) => `<li style="--i:${i}" data-key="${place.id}"><a class="k-launch-tile" href="${place.path}" data-link data-place="${place.id}"${here() === place.id ? ' aria-current="page"' : ''}${editing ? ` aria-label="Unpin ${esc(place.name)}; drag or Alt and arrow keys to move"` : ''}>
    <span class="k-launch-badge" aria-hidden="true">−</span>${icon(place, 'md')}<span>${esc(place.name)}</span></a></li>`;
    const row = (place) => {
        const pinned = pins.includes(place.id), off = hidden.includes(place.id);
        if (!editing)
            return `<li><a class="k-launch-tile" href="${place.path}" data-link data-place="${place.id}"${here() === place.id ? ' aria-current="page"' : ''}>${icon(place, 'sm')}<span>${esc(place.name)}</span>${pinned ? `<i class="k-launch-pinned" role="img" aria-label="Pinned">${PIN}</i>` : ''}</a></li>`;
        return `<li><div class="k-launch-row${off ? ' off' : ''}" data-room="${place.id}">${icon(place, 'sm', false)}<span>${esc(place.name)}</span>
      <button type="button" class="k-icon-btn sm k-launch-pin" data-pin="${place.id}" aria-pressed="${pinned}" aria-label="${pinned ? 'Unpin' : 'Pin'} ${esc(place.name)}">${PIN}</button>
      <button type="button" class="k-icon-btn sm k-launch-eye" data-hide="${place.id}" aria-pressed="${off}" aria-label="${off ? 'Show' : 'Hide'} ${esc(place.name)}">${off ? EYE_OFF : EYE}</button></div></li>`;
    };
    const roomsOf = (space) => space.places.map(id => PLACES.find(p => p.id === id)).filter(p => p && !p.sub && (editing || !hidden.includes(p.id)));
    const rects = () => captureList(panel?.el.querySelector('.k-launcher'), { selector: '[data-place]', key: node => node.dataset.place, kind: 'pin' });
    const states = () => {
        if (!panel)
            return;
        const voice = store.status?.jane;
        const listening = /^(?:listen|listening|wake|wake-listening)$/.test(store.jane?.state || '') || store.jane?.state === 'idle' && store.jane.connected && voice?.up && !voice.paused && !voice.held && !voice.noMic;
        for (const node of panel.el.querySelectorAll('[data-place-state]')) {
            const id = node.dataset.placeState;
            node.innerHTML = (id === 'company' && working > 0 || id === 'jane' && listening) ? '<i class="k-dot" aria-label="Live"></i>' : id === 'inbox' && unread ? `<span class="k-count" aria-label="${unread} unread">${unread > 99 ? '99+' : unread}</span>` : '';
        }
        const said = { you: unread ? `${unread > 99 ? '99+' : unread} unread` : '', company: working ? `${working} working` : '' };
        for (const node of panel.el.querySelectorAll('[data-space-state]'))
            node.textContent = said[node.dataset.spaceState] || '';
    };
    const results = () => {
        const found = findPlaces(query);
        hit = Math.max(0, Math.min(hit, found.length - 1));
        if (!found.length)
            return `<p class="k-launch-none" role="status">Nothing called “${esc(query.trim())}”.</p>`;
        return `<ul class="k-launch-results" role="listbox" aria-label="Rooms matching ${esc(query.trim())}">${found.map((place, i) => `<li><a class="k-launch-result" role="option" href="${place.path}" data-link data-place="${place.id}" data-hit="${i}" aria-selected="${i === hit}">
      ${appIcon(place.glyph || place.parent || place.id, { fallback: place.icon, size: 'sm' })}<span><b>${esc(place.name)}</b>${place.description ? `<small>${esc(place.description)}</small>` : ''}</span><em>${esc(spaceFor(place.id).name)}</em></a></li>`).join('')}</ul>`;
    };
    const rooms = () => {
        const order = sections.map(id => SPACES.find(s => s.id === id)).filter(Boolean).map(space => [space, roomsOf(space)]).filter(([, list]) => list.length);
        let n = pins.length;
        const grid = `<ul class="k-launch-grid" aria-label="Pinned rooms">${pins.map((id, i) => tile(PLACES.find(p => p.id === id), i)).join('') || '<li class="k-launch-empty">Pin up to 9 rooms here.</li>'}</ul>`;
        const hint = editing ? `<p class="k-launch-hint">Drag to move. Pin a room to put it on top; hide what you don’t use.</p>` : '';
        const spaces = order.map(([space, list]) => `<section class="k-launch-space" style="--i:${n++}" data-key="${space.id}"><div class="k-launch-label">${editing ? `<button type="button" class="k-launch-grip" data-grip="${space.id}" aria-label="Move ${esc(space.name)}; drag or Alt and arrow keys">${GRIP}</button>` : ''}<span>${esc(space.name)}</span><span data-space-state="${space.id}"></span></div><ul class="k-launch-more" aria-label="${esc(space.name)}">${list.map(row).join('')}</ul></section>`).join('');
        return `${grid}${hint}${spaces ? `<hr class="k-panel-sep"><div class="k-launch-spaces" data-sections>${spaces}</div>` : ''}`;
    };
    const draw = (before = null, focus = null) => {
        if (!panel)
            return;
        if (lifting || pressed && !drag?.moving) {
            pendingDraw = () => draw(before, focus);
            return;
        }
        const box = panel.el.querySelector('.k-launcher'), body = box.querySelector('[data-launch-body]'), edit = box.querySelector('[data-edit]');
        const active = focus || (body.contains(document.activeElement) ? document.activeElement?.dataset.place || document.activeElement?.dataset.pin || document.activeElement?.dataset.hide || null : edit === document.activeElement ? 'edit' : null);
        box.classList.toggle('editing', editing);
        edit.textContent = editing ? 'Done' : 'Edit';
        edit.disabled = !loaded || saving;
        const note = box.querySelector('[data-launch-message]');
        note.textContent = message || (saving ? 'Saving…' : '');
        note.hidden = !message && !saving;
        body.innerHTML = query.trim() && !editing ? results() : rooms();
        states();
        before?.();
        if (active && !drag)
            box.querySelector(active === 'edit' ? '[data-edit]' : `[data-launch-body] :is([data-place="${active}"],[data-pin="${active}"])`)?.focus({ preventScroll: true });
    };
    const take = value => { const l = savedLayout(value); pins = l.pins; sections = l.sections; hidden = l.hidden; };
    const load = () => {
        if (loading)
            return loading;
        loading = api('GET', '/api/launcher').then(value => {
            if (!alive || saving || drag || lifting)
                return;
            const was = [pins, sections, hidden].map(x => x.join()).join('|');
            take(value);
            const same = loaded && [pins, sections, hidden].map(x => x.join()).join('|') === was && !message;
            loaded = true;
            message = '';
            if (same)
                return;
            draw();
        }).catch(() => { if (alive) {
            message = 'Your rooms could not load. Close and reopen to try again.';
            draw();
        } }).finally(() => { loading = null; });
        return loading;
    };
    const refresh = () => {
        if (!panel || refreshing)
            return;
        refreshing = Promise.allSettled([api('GET', '/api/company/work?view=counts'), api('GET', '/api/inbox')]).then(([work, inbox]) => {
            if (!alive)
                return;
            if (work.status === 'fulfilled')
                working = Number(work.value.counts?.working) || 0;
            if (inbox.status === 'fulfilled')
                unread = Math.max(0, Number(inbox.value.unreadCount) || 0);
            states();
        }).finally(() => { refreshing = null; });
    };
    const save = async (patch, before = rects(), focus = null) => {
        if (saving || !loaded)
            return;
        const previous = { pins: [...pins], sections: [...sections], hidden: [...hidden] };
        take({ ...previous, ...patch });
        saving = true;
        message = '';
        draw(before, focus);
        try {
            const value = await api('POST', '/api/launcher', patch);
            if (alive)
                take(value);
        }
        catch (error) {
            if (alive) {
                take(previous);
                message = error.status === 409 ? 'Build preview: your rooms are not saved here.' : 'That change could not save. Try again.';
            }
        }
        finally {
            saving = false;
            if (alive)
                draw(null, focus);
        }
    };
    const togglePin = id => {
        if (saving || !loaded)
            return;
        if (!pins.includes(id) && pins.length >= PIN_LIMIT) {
            message = FULL_MESSAGE;
            draw(null, id);
            return;
        }
        save({ pins: pins.includes(id) ? pins.filter(p => p !== id) : [...pins, id] }, rects(), id);
    };
    const toggleHidden = id => { if (!saving && loaded)
        save({ hidden: hidden.includes(id) ? hidden.filter(p => p !== id) : [...hidden, id] }, null, id); };
    const cancelHold = () => { clearTimeout(hold); hold = null; };
    const flushDraw = () => { const redraw = pendingDraw; pendingDraw = null; redraw?.(); };
    const stopDrag = event => {
        cancelHold();
        clearTimeout(release);
        release = setTimeout(() => { pressed = false; if (!lifting)
            flushDraw(); }, 0);
        const current = drag;
        drag = null;
        if (current?.moving)
            ignoreClickUntil = performance.now() + 500;
    };
    const lift = (event, kind, node) => {
        const body = panel.el.querySelector('[data-launch-body]');
        const list = kind === 'pins' ? body.querySelector('.k-launch-grid') : body.querySelector('[data-sections]');
        if (!list)
            return;
        if (kind === 'sections') {
            const was = node.getBoundingClientRect().top;
            list.classList.add('sorting');
            panel.el.scrollTop += node.getBoundingClientRect().top - was;
        }
        lifting = kind;
        drag = { moving: true };
        ignoreClickUntil = performance.now() + 800;
        dragSort(event, node, { list, axis: kind === 'pins' ? 'grid' : 'y', scroller: panel.el,
            items: () => [...list.children].filter(n => n.dataset.key), key: n => n.dataset.key,
            onDrop: (order, changed) => { lifting = null; drag = null; pendingDraw = null; if (changed)
                save(kind === 'pins' ? { pins: order } : { sections: order }, null, kind === 'pins' ? order[0] : null);
            else
                draw(); },
            onCancel: () => { lifting = null; drag = null; pendingDraw = null; draw(); } });
    };
    const findInput = () => panel?.el.querySelector('[data-find]');
    const showHit = () => {
        for (const node of panel.el.querySelectorAll('[data-hit]'))
            node.setAttribute('aria-selected', String(Number(node.dataset.hit) === hit));
        panel.el.querySelector(`[data-hit="${hit}"]`)?.scrollIntoView({ block: 'nearest' });
    };
    const open = (from = trigger) => {
        if (panel) {
            panel.close();
            return;
        }
        editing = false;
        message = '';
        query = '';
        hit = 0;
        panel = cornerPanel(from, { label: 'Apps', className: 'os-drawer', html: `<div class="k-launcher entering"><div class="k-panel-head"><label class="k-search k-launch-find">${ICONS.search}<input type="search" data-find placeholder="Go to…" aria-label="Go to a room" autocomplete="off" spellcheck="false" enterkeyhint="go"></label><h2 class="k-launch-editing">Customize</h2><button class="k-btn ghost" type="button" data-edit disabled>Edit</button><button class="k-icon-btn" type="button" data-drawer-close aria-label="Close app drawer">${ICONS.close}</button></div>
      <p class="k-muted" role="status" data-launch-message hidden></p><div data-launch-body></div></div>`, onClose: () => { panel = null; cancelHold(); clearTimeout(release); pressed = false; pendingDraw = null; drag = null; lifting = null; } });
        draw();
        load();
        refresh();
        const el = panel.el, box = el.querySelector('.k-launcher');
        setTimeout(() => box.classList.remove('entering'), 700);
        const input = findInput();
        input.addEventListener('input', () => { query = input.value; hit = 0; draw(); });
        input.addEventListener('keydown', event => {
            const count = el.querySelectorAll('[data-hit]').length;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                if (!count)
                    return;
                event.preventDefault();
                hit = (hit + (event.key === 'ArrowDown' ? 1 : count - 1)) % count;
                showHit();
            }
            else if (event.key === 'Enter') {
                const link = el.querySelector(`[data-hit="${hit}"]`);
                if (!link)
                    return;
                event.preventDefault();
                if (remoteOnPhone(link)) {
                    panel?.close();
                    openRemote();
                }
                else
                    panel?.close(linkHref(link));
            }
            else if (event.key === 'Escape' && input.value) {
                event.preventDefault();
                event.stopPropagation();
                input.value = '';
                query = '';
                draw();
            }
        });
        el.addEventListener('click', event => {
            if (event.target.closest('[data-drawer-close]'))
                return panel?.close();
            if (event.target.closest('[data-edit]')) {
                editing = !editing;
                message = '';
                draw(null, 'edit');
                return;
            }
            if (performance.now() < ignoreClickUntil) {
                event.preventDefault();
                return;
            }
            const pin = event.target.closest('[data-pin]');
            if (pin) {
                togglePin(pin.dataset.pin);
                return;
            }
            const eye = event.target.closest('[data-hide]');
            if (eye) {
                toggleHidden(eye.dataset.hide);
                return;
            }
            const room = event.target.closest('[data-room]');
            if (room) {
                togglePin(room.dataset.room);
                return;
            }
            const link = event.target.closest('[data-place]');
            if (!link || event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
                return;
            event.preventDefault();
            if (editing)
                togglePin(link.dataset.place);
            else if (remoteOnPhone(link)) {
                panel?.close();
                openRemote();
            }
            else
                panel?.close(linkHref(link));
        });
        el.addEventListener('keydown', event => {
            if (!editing && event.target !== input && event.key.length === 1 && /\S/.test(event.key) && !event.metaKey && !event.ctrlKey && !event.altKey) {
                event.preventDefault();
                input.focus({ preventScroll: true });
                input.value += event.key;
                query = input.value;
                hit = 0;
                draw();
                return;
            }
            if (!editing || !event.altKey || saving)
                return;
            const grip = event.target.closest('[data-grip]');
            if (grip) {
                const d = { ArrowUp: -1, ArrowDown: 1 }[event.key];
                if (!d)
                    return;
                event.preventDefault();
                const from = sections.indexOf(grip.dataset.grip), to = Math.max(0, Math.min(sections.length - 1, from + d)), next = [...sections];
                next.splice(to, 0, ...next.splice(from, 1));
                if (from !== to)
                    save({ sections: next }, null, null);
                return;
            }
            const tile = event.target.closest('[data-place]');
            if (!tile || !pins.includes(tile.dataset.place))
                return;
            const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[event.key];
            if (!delta)
                return;
            event.preventDefault();
            const from = pins.indexOf(tile.dataset.place), to = Math.max(0, Math.min(pins.length - 1, from + delta)), next = [...pins];
            next.splice(to, 0, ...next.splice(from, 1));
            if (from !== to)
                save({ pins: next }, rects(), tile.dataset.place);
        });
        el.addEventListener('contextmenu', event => { if (event.target.closest('[data-place]'))
            event.preventDefault(); });
        el.addEventListener('dragstart', event => event.preventDefault());
        el.addEventListener('pointerleave', event => { if (!drag?.moving)
            stopDrag(event); });
        el.addEventListener('pointerdown', event => {
            if (event.button !== 0)
                return;
            const grip = event.target.closest?.('[data-grip]');
            if (grip && editing && !saving && loaded) {
                event.preventDefault();
                lift(event, 'sections', grip.closest('[data-key]'));
                return;
            }
            const tile = event.target.closest('[data-launch-body] [data-place]');
            if (!tile)
                return;
            clearTimeout(release);
            pressed = true;
            if (saving || !loaded || query.trim())
                return;
            const id = tile.dataset.place;
            drag = { id, x: event.clientX, y: event.clientY, moving: false, event };
            if (!editing && event.pointerType === 'touch')
                hold = setTimeout(() => { editing = true; ignoreClickUntil = performance.now() + 700; drag = null; pressed = false; pendingDraw = null; draw(null, id); }, 450);
        });
        el.addEventListener('pointermove', event => {
            if (!drag || drag.moving || Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6)
                return;
            cancelHold();
            const tile = el.querySelector(`.k-launch-grid [data-place="${drag.id}"]`)?.closest('li');
            if (!editing || !pins.includes(drag.id) || !tile) {
                drag = null;
                return;
            }
            event.preventDefault();
            pressed = false;
            lift(event, 'pins', tile);
        });
        el.addEventListener('pointerup', stopDrag);
        el.addEventListener('pointercancel', stopDrag);
    };
    const find = () => {
        if (!panel)
            open([...document.querySelectorAll('[data-drawer],[data-apps]')].find(b => b.getClientRects().length && !b.closest('[inert]')) || trigger);
        if (editing) {
            editing = false;
            draw();
        }
        findInput()?.focus({ preventScroll: true });
        findInput()?.select();
    };
    const click = () => open();
    trigger.addEventListener('click', click);
    const off = [onRoute(() => panel?.destroy()), live.on('jane', states), live.on('status', states), live.on('sections', refresh), live.on('company', refresh), live.on('open', () => { if (panel) {
            load();
            refresh();
        } }), live.on('launcher', value => { if (!saving && !drag && !lifting) {
            take(value);
            loaded = true;
            draw(rects());
        } })];
    const timer = liveRefresh(refresh, ['/api/company/work?view=counts', '/api/inbox']);
    const controller = { open, find, alive: () => alive && trigger.isConnected && !trigger.closest('[inert]') };
    mounted.add(controller);
    return { open, destroy: () => { alive = false; mounted.delete(controller); panel?.destroy(); cancelHold(); timer?.(); off.forEach(stop => stop()); trigger.removeEventListener('click', click); } };
}
