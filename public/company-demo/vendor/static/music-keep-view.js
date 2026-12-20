import { api } from './api.js';
import { live } from './live.js';
import { esc, sheet, toast } from './ui.js';
import { podiumHtml, recordHtml, sleeveHtml } from './music-parts.js';
let kept = null;
const subs = new Set();
const heard = (v) => { kept = v; for (const fn of subs)
    fn(v); };
live.on('music-keep', heard);
export const loadKeep = () => api('GET', '/api/music/keep', undefined, { fresh: true }).then((v) => { heard(v); return v; });
const onKeep = (fn, failed) => { subs.add(fn); if (kept)
    fn(kept);
else
    loadKeep().catch(failed); return () => subs.delete(fn); };
async function change(body, failed) {
    try {
        const r = await api('POST', '/api/music/keep', body);
        if (r?.keep)
            heard(r.keep);
        toast(r?.said || 'Done.', r?.undo ? { label: 'Undo', run: () => change({ action: 'undo' }) } : undefined);
        return r;
    }
    catch (err) {
        const message = err?.message || 'That didn’t save. Try again.';
        if (failed)
            failed(message);
        else
            toast(message, { tone: 'bad' });
        return null;
    }
}
const savingKeeps = new WeakSet();
async function saveKeep(root, body, done) {
    if (savingKeeps.has(root))
        return;
    savingKeeps.add(root);
    let note = root.querySelector('[data-keep-note]');
    if (!note) {
        root.insertAdjacentHTML('beforeend', '<p class="mu-note" role="status" data-keep-note></p>');
        note = root.querySelector('[data-keep-note]');
    }
    note.textContent = '';
    const controls = [...root.querySelectorAll('button,input')].filter(el => !el.disabled);
    controls.forEach(el => { el.disabled = true; });
    root.setAttribute('aria-busy', 'true');
    try {
        const result = await change(body, message => { note.textContent = message; });
        if (result)
            done?.();
    }
    finally {
        savingKeeps.delete(root);
        root.removeAttribute('aria-busy');
        controls.forEach(el => { if (el.isConnected)
            el.disabled = false; });
    }
}
const plain = (s) => ({ id: s.id, uri: s.uri, title: s.title, artist: s.artist, album: s.album, art: s.art });
export async function playOnRepeat(song) {
    try {
        await api('POST', '/api/music/control', { action: 'play', uri: song.uri });
        await api('POST', '/api/music/control', { action: 'repeat', state: 'track' });
        toast(`${song.title} is playing on repeat.`);
    }
    catch (err) {
        toast(err?.message || 'Spotify didn’t start it.', { tone: 'bad' });
    }
}
export const keptNow = () => (kept ? Promise.resolve(kept) : loadKeep().catch(() => null));
export function keepPickerHtml(k, song) {
    const s = plain(song);
    const spots = [1, 2, 3].map((n) => { const was = k.podium[n - 1]; return `<button type="button" class="k-btn soft mu-spot" data-spot="${n}"><b>${n}</b><small>${esc(was ? (was.id === s.id ? 'here now' : was.title) : 'empty')}</small></button>`; }).join('');
    const shelves = k.shelves.map((sh) => `<li><button type="button" class="k-btn soft block tap" data-shelf="${esc(sh.id)}">${esc(sh.name)}<small class="k-muted"> · ${sh.songs.length}</small></button></li>`).join('');
    return `<p class="mu-sheet-song">${recordHtml(s, { mini: true, size: '40px' })}<span><b>${esc(s.title)}</b><small>${esc(s.artist)}</small></span></p>
    <h3 class="k-eyebrow">On your podium</h3><div class="mu-spots">${spots}</div>
    <button type="button" class="k-btn soft block tap" data-repeat>${k.repeat.some((r) => r.id === s.id) ? 'Already on repeat' : 'Keep on repeat'}</button>
    <h3 class="k-eyebrow">On a shelf</h3><ul class="mu-shelf-pick">${shelves}</ul>
    <form class="mu-new-shelf" data-new><input class="k-input" name="name" maxlength="60" placeholder="New shelf" aria-label="New shelf name"><button type="submit" class="k-btn tap">Make</button></form>`;
}
export function wireKeepPicker(root, song, done) {
    const s = plain(song);
    root.addEventListener('click', (e) => {
        const spot = e.target.closest('[data-spot]');
        if (spot) {
            saveKeep(root, { action: 'podium', rank: Number(spot.dataset.spot), song: s }, done);
            return;
        }
        if (e.target.closest('[data-repeat]')) {
            saveKeep(root, { action: 'repeat-add', song: s }, done);
            return;
        }
        const shelf = e.target.closest('[data-shelf]');
        if (shelf) {
            saveKeep(root, { action: 'shelf-add', id: shelf.dataset.shelf, song: s }, done);
        }
    });
    root.querySelector('[data-new]').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = e.currentTarget.elements.namedItem('name').value.trim();
        if (!name)
            return;
        saveKeep(root, { action: 'shelf-new', name, song: s }, done);
    });
}
export async function keepSheet(song) {
    const k = await keptNow();
    if (!k) {
        toast('Your kept songs couldn’t be opened.', { tone: 'bad' });
        return;
    }
    const box = sheet('Keep', keepPickerHtml(k, song));
    wireKeepPicker(box.body, song, () => box.close());
}
async function candidates() {
    const [top, recent] = await Promise.all([
        api('GET', '/api/music/top?range=long_term').catch(() => null),
        api('GET', '/api/music/history?limit=40').catch(() => null),
    ]);
    const seen = new Set(), out = [];
    for (const s of [...(top?.songs || []), ...(recent?.plays || []).map((p) => p.song)])
        if (s?.id && !seen.has(s.id)) {
            seen.add(s.id);
            out.push(plain(s));
        }
    return out.slice(0, 40);
}
async function podiumSheet(rank, k) {
    const now = k.podium[rank - 1];
    const box = sheet(`Number ${rank}`, `${now ? `<p class="mu-sheet-song">${recordHtml(now, { mini: true, size: '40px' })}<span><b>${esc(now.title)}</b><small>${esc(now.artist)}</small></span></p>
    <div class="mu-acts"><button type="button" class="k-btn accent" data-play>Play</button><button type="button" class="k-btn ghost" data-clear>Take it down</button></div>` : ''}
    <h3 class="k-eyebrow">${now ? 'Put another song here' : 'Choose a song'}</h3><ol class="mu-queue mu-pick" data-list><li class="k-muted">Finding your songs…</li></ol>`);
    const list = await candidates();
    const ol = box.body.querySelector('[data-list]');
    if (ol)
        ol.innerHTML = list.length ? list.map((s, i) => `<li><button type="button" class="mu-row" data-pick="${i}">${recordHtml(s, { mini: true, size: '36px' })}<span><b>${esc(s.title)}</b><small>${esc(s.artist)}</small></span></button></li>`).join('')
            : '<li class="k-muted">Once Spotify is connected and you’ve listened a little, your songs show here.</li>';
    box.body.addEventListener('click', (e) => {
        if (e.target.closest('[data-play]')) {
            box.close();
            api('POST', '/api/music/control', { action: 'play', uri: now.uri }).catch((err) => toast(err.message, { tone: 'bad' }));
            return;
        }
        if (e.target.closest('[data-clear]')) {
            saveKeep(box.body, { action: 'podium-clear', rank }, () => box.close());
            return;
        }
        const pick = e.target.closest('[data-pick]');
        if (pick) {
            saveKeep(box.body, { action: 'podium', rank, song: list[Number(pick.dataset.pick)] }, () => box.close());
        }
    });
}
function shelfSheet(sh) {
    const box = sheet(sh.name, `<ol class="mu-queue">${sh.songs.map((s) => `<li>${recordHtml(s, { mini: true, size: '36px' })}<span><b>${esc(s.title)}</b><small>${esc(s.artist)}</small></span>
      <button type="button" class="k-btn ghost tap" data-play="${esc(s.uri)}">Play</button><button type="button" class="k-btn ghost tap" data-take="${esc(s.id)}">Take off</button></li>`).join('') || '<li class="k-muted">Nothing here yet. Keep a song from Now to put it on this shelf.</li>'}</ol>
    <form class="mu-new-shelf" data-rename><input class="k-input" name="name" maxlength="60" value="${esc(sh.name)}" aria-label="Shelf name"><button type="submit" class="k-btn tap">Rename</button></form>
    <button type="button" class="k-btn ghost danger block tap" data-remove>Remove this shelf</button>`);
    box.body.addEventListener('click', (e) => {
        const play = e.target.closest('[data-play]');
        if (play) {
            api('POST', '/api/music/control', { action: 'play', uri: play.dataset.play }).catch((err) => toast(err.message, { tone: 'bad' }));
            return;
        }
        const take = e.target.closest('[data-take]');
        if (take) {
            saveKeep(box.body, { action: 'shelf-take', id: sh.id, song: take.dataset.take }, () => {
                const list = take.closest('ol');
                take.closest('li')?.remove();
                if (list && !list.children.length)
                    list.innerHTML = '<li class="k-muted">This shelf is empty. Keep a song to put it here.</li>';
            });
            return;
        }
        if (e.target.closest('[data-remove]')) {
            saveKeep(box.body, { action: 'shelf-remove', id: sh.id }, () => box.close());
        }
    });
    box.body.querySelector('[data-rename]').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = e.currentTarget.elements.namedItem('name').value.trim();
        if (name && name !== sh.name)
            saveKeep(box.body, { action: 'shelf-rename', id: sh.id, name }, () => box.close());
    });
}
export function mountKeep(el, head) {
    el.innerHTML = `<div class="section-page mu-page">${head('Keep')}<div data-keep><p class="k-muted">Opening what you keep…</p></div></div>`;
    const root = el.querySelector('[data-keep]');
    let k = null, alive = true, loading = false;
    const draw = (v) => {
        k = v;
        const repeat = v.repeat.map((s) => `<li>${recordHtml(s, { mini: true, size: '36px' })}<span><b>${esc(s.title)}</b><small>${esc(s.artist)}</small></span>
      <button type="button" class="k-btn soft sm" data-loop="${esc(s.id)}" aria-label="Play ${esc(s.title)} on repeat">Play</button><button type="button" class="k-btn ghost tap" data-unloop="${esc(s.id)}" aria-label="Take ${esc(s.title)} off repeat">Remove</button></li>`).join('');
        const shelves = v.shelves.map((sh) => `<button type="button" class="mu-start" data-open-shelf="${esc(sh.id)}" aria-label="Open ${esc(sh.name)}">${sleeveHtml({ title: sh.name, artist: `${sh.songs.length} ${sh.songs.length === 1 ? 'song' : 'songs'}`, art: sh.songs[0]?.art }, { held: sh.songs.length > 0, caption: true })}</button>`).join('');
        root.innerHTML = `<section class="k-group mu-podium"><div class="k-group-head"><h2 class="k-h3">Podium</h2><span class="k-muted">Your three. Tap a step to set it.</span></div>
        <div data-podium>${podiumHtml(v.podium)}</div></section>
      <section class="k-group"><div class="k-group-head"><h2 class="k-h3">On repeat</h2></div>
        ${repeat ? `<ol class="mu-queue mu-repeat">${repeat}</ol>` : '<p class="k-muted">Songs you want on loop land here. On Now, tap Keep, then Keep on repeat.</p>'}</section>
      <section class="k-group"><div class="k-group-head"><h2 class="k-h3">Shelves</h2><button type="button" class="k-btn soft tap" data-make>New shelf</button></div>
        ${shelves ? `<div class="mu-crate">${shelves}</div>` : '<p class="k-muted">Make a shelf for a mood or a moment, like “late drives”, and put songs on it from Now.</p>'}</section>
      ${v.readOnly ? '<p class="k-muted">This is a preview copy; changes are made in the live app.</p>' : ''}`;
        root.querySelectorAll('.k-podium-step').forEach((st) => { const s = v.podium[Number(st.dataset.rank) - 1]; st.setAttribute('role', 'button'); st.tabIndex = 0; st.setAttribute('aria-label', `Number ${st.dataset.rank}: ${s ? s.title : 'empty'}. Change it`); });
    };
    const failed = (err) => {
        if (!alive)
            return;
        root.innerHTML = `<p class="mu-note" role="status">${esc(err?.message || 'Your kept songs couldn’t load. Try again.')}</p><button type="button" class="k-btn soft tap" data-retry-keep>Retry</button>`;
    };
    const retry = async () => {
        if (loading)
            return;
        loading = true;
        const button = root.querySelector('[data-retry-keep]');
        if (button) {
            button.disabled = true;
            button.setAttribute('aria-busy', 'true');
        }
        try {
            await loadKeep();
        }
        catch (err) {
            failed(err);
        }
        finally {
            loading = false;
        }
    };
    const off = onKeep(draw, failed);
    el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.k-podium-step')) {
        e.preventDefault();
        e.target.click();
    } });
    el.addEventListener('click', (e) => {
        if (e.target.closest('[data-retry-keep]')) {
            retry();
            return;
        }
        if (!k)
            return;
        const step = e.target.closest('.k-podium-step');
        if (step) {
            podiumSheet(Number(step.dataset.rank), k);
            return;
        }
        const loop = e.target.closest('[data-loop]');
        if (loop) {
            const s = k.repeat.find((x) => x.id === loop.dataset.loop);
            if (s)
                playOnRepeat(s);
            return;
        }
        const unloop = e.target.closest('[data-unloop]');
        if (unloop) {
            saveKeep(root, { action: 'repeat-remove', id: unloop.dataset.unloop });
            return;
        }
        const shelf = e.target.closest('[data-open-shelf]');
        if (shelf) {
            const sh = k.shelves.find((x) => x.id === shelf.dataset.openShelf);
            if (sh)
                shelfSheet(sh);
            return;
        }
        if (e.target.closest('[data-make]')) {
            const box = sheet('New shelf', '<form class="mu-new-shelf" data-new><input class="k-input" name="name" maxlength="60" placeholder="Late drives" aria-label="Shelf name"><button type="submit" class="k-btn accent tap">Make</button></form>');
            box.body.querySelector('[data-new]').addEventListener('submit', (ev) => { ev.preventDefault(); const name = ev.currentTarget.elements.namedItem('name').value.trim(); if (name)
                saveKeep(box.body, { action: 'shelf-new', name }, () => box.close()); });
            box.body.querySelector('input')?.focus();
        }
    });
    return () => { alive = false; off(); };
}
