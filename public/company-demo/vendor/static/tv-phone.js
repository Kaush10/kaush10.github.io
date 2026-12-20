import { api } from './api.js';
import { esc } from './ui.js';
export function mountTvPhone(root) {
    root.innerHTML = `<section class="k-section"><h3>KaushOS on the TV</h3>
    <form data-pair-form><label class="k-field">Code from the TV<input class="k-input" name="code" inputmode="numeric" autocomplete="off" pattern="[0-9]{6}" maxlength="6" placeholder="Six-digit code" aria-label="Code from the TV" required></label>
    <p class="k-muted">On the TV, open Settings > Your phone.</p><button type="submit" class="k-btn outline lg" data-pair>Pair the TV</button></form>
    <p class="k-muted" data-pair-status role="status"></p><div class="k-list" data-paired-tvs></div>
    <form data-tv-ask hidden><label class="k-field">Ask Jane on the TV<textarea class="k-input" rows="2" maxlength="2000" placeholder="Ask Jane…" aria-label="Question for Jane"></textarea></label>
    <div class="pc-control-actions"><button type="button" class="k-btn outline lg" data-tv-talk data-haptic-action="none">Hold to talk</button><button type="submit" class="k-btn primary lg" data-haptic-action="send">Ask Jane</button></div>
    <p class="k-muted" data-cast-status role="status"></p><p data-cast-reply></p></form></section>`;
    const pairForm = root.querySelector('[data-pair-form]'), askForm = root.querySelector('[data-tv-ask]'), input = askForm.querySelector('textarea');
    const pairStatus = root.querySelector('[data-pair-status]'), castStatus = root.querySelector('[data-cast-status]'), reply = root.querySelector('[data-cast-reply]');
    const list = root.querySelector('[data-paired-tvs]'), mic = root.querySelector('[data-tv-talk]');
    let gone = false, timer, reading = false, busy = false, selected = '', devices = [], listKey = '', epoch = 0, requestId = '', speech = null, before = '', cancelSpeech = false, x0 = 0;
    let context, playAt = 0, audioChain = Promise.resolve(), availability = '';
    const heard = new Set(), sources = new Set();
    try {
        input.value = sessionStorage.getItem('kos.tv.remote.draft') || '';
    }
    catch { }
    function draft() { try {
        sessionStorage.setItem('kos.tv.remote.draft', input.value);
    }
    catch { } controls(); }
    input.addEventListener('input', draft);
    function chosen() { return devices.find(device => device.id === selected); }
    function controls() {
        const device = chosen();
        askForm.hidden = !devices.length;
        pairForm.hidden = !!devices.length;
        pairStatus.hidden = !pairStatus.textContent;
        for (const button of askForm.querySelectorAll('button'))
            button.disabled = busy || !device?.online || (button.type === 'submit' && !input.value.trim());
        pairForm.querySelector('button').disabled = busy;
        for (const button of list.querySelectorAll('button'))
            button.disabled = busy;
        input.readOnly = busy;
        const next = !device ? 'unpaired' : device.online ? 'online' : 'offline';
        if (!busy && (next !== availability || next !== 'online'))
            castStatus.textContent = !device ? 'Pair the TV to ask Jane here.' : !device.online ? 'The TV is offline. Open KaushOS on the TV.' : '';
        availability = next;
    }
    function unlock() {
        try {
            if (navigator.audioSession)
                navigator.audioSession.type = 'playback';
            context ||= new (window.AudioContext || window.webkitAudioContext)();
            context.resume().catch(() => { });
            const source = context.createBufferSource();
            source.buffer = context.createBuffer(1, 1, 22050);
            source.connect(context.destination);
            source.start();
        }
        catch { }
    }
    function silence() { for (const source of sources) {
        try {
            source.stop();
        }
        catch { }
    } sources.clear(); playAt = 0; }
    function audio(file, generation) {
        if (!context || heard.has(file))
            return;
        heard.add(file);
        const decoded = fetch('/api/jane/audio/' + encodeURIComponent(file)).then(response => { if (!response.ok)
            throw Error('Audio expired'); return response.arrayBuffer(); }).then(bytes => context.decodeAudioData(bytes));
        const ready = decoded.catch(() => null);
        audioChain = audioChain.then(async () => {
            const buffer = await ready;
            if (!buffer || gone || document.hidden || generation !== epoch || !context)
                return;
            if (context.state !== 'running')
                await context.resume().catch(() => { });
            if (gone || document.hidden || generation !== epoch)
                return;
            if (context.state !== 'running') {
                castStatus.textContent = 'Jane replied. Tap Ask Jane again to hear the next reply.';
                return;
            }
            const source = context.createBufferSource();
            source.buffer = buffer;
            source.connect(context.destination);
            sources.add(source);
            source.onended = () => sources.delete(source);
            playAt = Math.max(context.currentTime, playAt);
            source.start(playAt);
            playAt += buffer.duration;
        }).catch(() => { });
    }
    function paintList() {
        const key = JSON.stringify([selected, devices]);
        if (listKey === key)
            return;
        listKey = key;
        list.innerHTML = devices.map((device, index) => `<div class="k-row"><div class="k-row-main">${devices.length > 1 ? `<button type="button" class="k-btn ghost" data-select-tv="${esc(device.id)}" aria-pressed="${device.id === selected}">KaushOS TV ${index + 1}</button>` : '<span class="k-row-title">KaushOS TV</span>'}</div><span class="k-rowstatus" data-tone="${device.online ? 'ok' : 'idle'}"><i class="k-dot" aria-hidden="true"></i>${device.online ? 'Online' : 'Offline'}</span><button type="button" class="k-btn outline" data-unpair="${esc(device.id)}">Unpair</button></div>`).join('');
    }
    async function read() {
        clearTimeout(timer);
        if (gone || document.hidden || reading || busy)
            return;
        reading = true;
        const generation = epoch;
        try {
            const result = await api('GET', '/api/tv/devices', undefined, { timeoutMs: 5000 });
            if (gone || generation !== epoch || busy)
                return;
            devices = result.devices;
            if (!chosen()) {
                selected = devices[0]?.id || '';
                epoch++;
                silence();
            }
            paintList();
            controls();
            if (chosen()?.online) {
                const id = selected, current = epoch;
                const cast = await api('GET', '/api/tv/cast/phone?device=' + encodeURIComponent(id), undefined, { timeoutMs: 5000 });
                if (gone || current !== epoch || id !== selected)
                    return;
                if (cast.id && requestId && cast.id === requestId) {
                    reply.textContent = cast.reply || '';
                    if (cast.state === 'working')
                        castStatus.textContent = 'Jane is answering…';
                    else if (cast.state === 'reply')
                        castStatus.textContent = '';
                    for (const file of cast.audio || [])
                        audio(file, current);
                }
            }
            else {
                epoch++;
                silence();
                reply.textContent = '';
            }
        }
        catch {
            if (!gone) {
                castStatus.textContent = 'The PC isn’t answering. Try again when it is back.';
                silence();
            }
        }
        finally {
            reading = false;
            if (!gone && !document.hidden)
                timer = setTimeout(read, 2000);
        }
    }
    pairForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (busy || gone)
            return;
        busy = true;
        epoch++;
        pairStatus.textContent = 'Pairing…';
        controls();
        try {
            const result = await api('POST', '/api/tv/pairing/claim', { code: pairForm.elements.code.value.trim() });
            if (gone)
                return;
            selected = result.device.id;
            pairForm.reset();
            pairStatus.textContent = '';
        }
        catch (error) {
            if (!gone)
                pairStatus.textContent = error.message;
        }
        finally {
            busy = false;
            if (!gone) {
                controls();
                read();
            }
        }
    });
    list.addEventListener('click', async (event) => {
        const unpair = event.target.closest('[data-unpair]'), choose = event.target.closest('[data-select-tv]');
        if (busy || gone)
            return;
        if (choose) {
            selected = choose.dataset.selectTv;
            epoch++;
            requestId = '';
            silence();
            reply.textContent = '';
            paintList();
            controls();
            read();
            return;
        }
        if (!unpair)
            return;
        busy = true;
        epoch++;
        silence();
        controls();
        try {
            await api('POST', '/api/tv/devices/unpair', { id: unpair.dataset.unpair });
            if (!gone) {
                devices = devices.filter(device => device.id !== unpair.dataset.unpair);
                reply.textContent = '';
                requestId = '';
                pairStatus.textContent = '';
            }
        }
        catch (error) {
            if (!gone)
                pairStatus.textContent = error.message;
        }
        finally {
            busy = false;
            if (!gone) {
                paintList();
                controls();
                read();
            }
        }
    });
    askForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (gone || busy || !chosen()?.online || !input.value.trim())
            return;
        unlock();
        busy = true;
        const current = ++epoch, text = input.value.trim(), id = selected;
        silence();
        heard.clear();
        requestId = '';
        reply.textContent = '';
        controls();
        castStatus.textContent = 'Sending to Jane…';
        try {
            const result = await api('POST', '/api/tv/cast/ask', { device: id, text });
            if (gone || current !== epoch)
                return;
            requestId = result.id;
            input.value = '';
            draft();
            castStatus.textContent = 'Jane is answering…';
        }
        catch (error) {
            if (!gone && current === epoch)
                castStatus.textContent = error.message;
        }
        finally {
            busy = false;
            if (!gone) {
                controls();
                timer = setTimeout(read, 500);
            }
        }
    });
    function stopSpeech(cancel = false) { if (!speech)
        return; cancelSpeech ||= cancel; if (cancel)
        speech.abort();
    else
        speech.stop(); }
    function startSpeech() {
        if (speech || busy || !chosen()?.online)
            return;
        const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!Recognition) {
            castStatus.textContent = 'Voice isn’t available here. Use the keyboard’s mic or type.';
            return;
        }
        unlock();
        before = input.value;
        cancelSpeech = false;
        const recorder = speech = new Recognition();
        recorder.lang = navigator.language || 'en-US';
        recorder.continuous = true;
        recorder.interimResults = true;
        recorder.onresult = event => { if (speech !== recorder || gone)
            return; input.value = [before, ...Array.from(event.results, result => result[0].transcript)].filter(Boolean).join(' ').slice(0, 2000); draft(); };
        recorder.onerror = () => { cancelSpeech = true; castStatus.textContent = 'The microphone isn’t available. You can type instead.'; };
        recorder.onend = () => { if (speech !== recorder)
            return; speech = null; mic.textContent = 'Hold to talk'; if (gone)
            return; if (cancelSpeech) {
            input.value = before;
            draft();
        }
        else if (input.value.trim() !== before.trim())
            askForm.requestSubmit(); };
        try {
            recorder.start();
            mic.textContent = 'Listening…';
            castStatus.textContent = 'Release to send; slide left to cancel.';
        }
        catch {
            speech = null;
            castStatus.textContent = 'The microphone couldn’t start. You can type instead.';
        }
    }
    mic.addEventListener('contextmenu', event => event.preventDefault());
    mic.addEventListener('pointerdown', event => { event.preventDefault(); x0 = event.clientX; mic.setPointerCapture(event.pointerId); startSpeech(); });
    mic.addEventListener('pointermove', event => { if (speech && event.clientX < x0 - 80)
        stopSpeech(true); });
    mic.addEventListener('pointerup', () => stopSpeech());
    mic.addEventListener('pointercancel', () => stopSpeech(true));
    mic.addEventListener('keydown', event => { if ([' ', 'Enter'].includes(event.key)) {
        event.preventDefault();
        if (!event.repeat)
            startSpeech();
    } });
    mic.addEventListener('keyup', event => { if ([' ', 'Enter'].includes(event.key)) {
        event.preventDefault();
        stopSpeech();
    } });
    function visibility() { clearTimeout(timer); if (document.hidden) {
        epoch++;
        stopSpeech(true);
        silence();
    }
    else
        read(); }
    document.addEventListener('visibilitychange', visibility);
    controls();
    read();
    return () => { gone = true; epoch++; clearTimeout(timer); stopSpeech(true); silence(); context?.close().catch(() => { }); document.removeEventListener('visibilitychange', visibility); };
}
