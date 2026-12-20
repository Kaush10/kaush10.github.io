import { fold } from './motion.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const drafts = new Map();
const answerOf = (q, value) => {
    const custom = value?.useCustom ? value.custom?.trim() : '';
    return custom ? [custom] : (value?.selected || []).map(i => q.options[i]?.value ?? q.options[i]?.label).filter(v => v != null);
};
export function questionsHtml(request) {
    const unavailable = request.responseCapability === 'not_resumable';
    return `<form class="k-question" data-question-form data-request="${esc(request.id)}">
    <p class="k-eyebrow">Your answer</p>${request.questions.map((q, i) => `<fieldset class="k-choice" data-question="${esc(q.id)}">
      <legend><b>${esc(q.header || `Question ${i + 1}`)}</b></legend><p class="k-question-text">${esc(q.question)}</p>
      ${q.options.map((o, j) => `<label class="k-question-option"><input data-option type="${q.multiSelect ? 'checkbox' : 'radio'}" name="choice-${i}" value="${j}"><span><b>${esc(o.label)}</b>${o.description ? `<small>${esc(o.description)}</small>` : ''}</span></label>`).join('')}
      ${q.allowCustomAnswer || !q.options.length ? `${q.options.length ? `<label class="k-question-option"><input type="radio" data-custom-mode name="choice-${i}" value="custom"><span><b>Write your answer</b></span></label>` : ''}<label class="k-field"><span>Your answer</span><textarea class="k-input" rows="2" data-custom aria-label="${esc(q.header || `Question ${i + 1}`)}: your answer" maxlength="16000"></textarea></label>` : ''}
    </fieldset>`).join('')}
    <p class="k-muted" data-question-status role="status" aria-live="polite">${unavailable ? 'This question can no longer receive an answer. Continue in the chat below.' : ''}</p><button class="k-btn primary" type="submit"${unavailable ? ' disabled' : ''}>Send answer</button>
  </form>`;
}
export function mountQuestions(log, { key, send, changed = () => { } }) {
    let host = null, signature = '', current = [], gone = false;
    const save = form => {
        const entry = Object.create(null);
        for (const field of form.querySelectorAll('[data-question]'))
            entry[field.dataset.question] = {
                selected: [...field.querySelectorAll('[data-option]:checked')].map(n => Number(n.value)), custom: field.querySelector('[data-custom]')?.value || '',
                useCustom: field.querySelector('[data-custom-mode]')?.checked ?? true,
            };
        drafts.set(`${key}:${form.dataset.request}`, entry);
        return entry;
    };
    function draw(requests = [], unavailable = false) {
        current = requests;
        const next = JSON.stringify([requests, unavailable]);
        if (next === signature && host?.isConnected)
            return;
        signature = next;
        if (!requests.length && !unavailable) {
            host?.remove();
            host = null;
            return;
        }
        if (!host?.isConnected) {
            host = document.createElement('section');
            host.dataset.kKeep = '';
            host.dataset.questions = '';
            host.setAttribute('aria-label', 'Questions waiting for your answer');
            host.addEventListener('input', e => {
                const form = e.target.closest('form'), field = e.target.closest('[data-question]'), mode = field?.querySelector('[data-custom-mode]');
                if (mode) {
                    if (e.target.matches('[data-custom], [data-custom-mode]')) {
                        mode.checked = true;
                        field.querySelectorAll('[data-option]').forEach(n => n.checked = false);
                    }
                    else if (e.target.matches('[data-option]'))
                        mode.checked = false;
                }
                if (form)
                    save(form);
            });
            host.addEventListener('submit', submit);
            host.addEventListener('click', e => { if (e.target.closest('[data-questions-retry]'))
                changed(); });
            log.append(host);
        }
        for (const form of host.querySelectorAll('form'))
            save(form);
        const focused = host.contains(document.activeElement) ? document.activeElement : null;
        const position = focused && { request: focused.closest('form')?.dataset.request, question: focused.closest('[data-question]')?.dataset.question,
            custom: focused.hasAttribute('data-custom'), value: focused.value, start: focused.selectionStart, end: focused.selectionEnd };
        host.innerHTML = requests.map(questionsHtml).join('') + (unavailable ? '<p class="k-notice bad" role="status"><span>Questions couldn’t load.</span><button class="k-btn ghost" type="button" data-questions-retry>Retry</button></p>' : '');
        for (const form of host.querySelectorAll('form')) {
            const draft = drafts.get(`${key}:${form.dataset.request}`);
            for (const field of form.querySelectorAll('[data-question]')) {
                const value = draft?.[field.dataset.question];
                for (const input of field.querySelectorAll('[data-option]'))
                    input.checked = !!value?.selected?.includes(Number(input.value));
                const custom = field.querySelector('[data-custom]');
                if (custom)
                    custom.value = value?.custom ?? requests.find(r => r.id === form.dataset.request)?.questions.find(q => q.id === field.dataset.question)?.initialAnswer ?? '';
                const mode = field.querySelector('[data-custom-mode]');
                if (mode)
                    mode.checked = value?.useCustom ?? !!custom?.value;
                if (position?.request === form.dataset.request && position.question === field.dataset.question) {
                    const target = position.custom ? custom : [...field.querySelectorAll('input')].find(n => n.value === position.value);
                    target?.focus({ preventScroll: true });
                    if (position.custom)
                        target?.setSelectionRange(position.start, position.end);
                }
            }
        }
    }
    async function submit(event) {
        event.preventDefault();
        const form = event.target, request = current.find(r => r.id === form.dataset.request);
        if (!request || form.dataset.sending)
            return;
        const draft = save(form), answers = Object.create(null);
        const status = form.querySelector('[data-question-status]');
        for (const q of request.questions) {
            const answer = answerOf(q, draft[q.id]);
            if (q.required !== false && !answer.length) {
                status.textContent = `Answer “${q.header || q.question}” before sending.`;
                return;
            }
            answers[q.id] = answer;
        }
        form.dataset.sending = 'true';
        const controls = [...form.querySelectorAll('input, textarea, button')];
        controls.forEach(n => n.disabled = true);
        status.textContent = 'Sending your answer…';
        try {
            await send(request, answers);
            drafts.delete(`${key}:${request.id}`);
            if (!gone && form.isConnected) {
                status.textContent = 'Answer sent.';
                form.querySelector('button').textContent = 'Answer sent';
            }
            changed();
        }
        catch (error) {
            if (!gone && form.isConnected) {
                status.textContent = error.status === 409 ? 'This question has changed or was already answered. Refreshing…' : 'Your answer couldn’t be sent. Your choices are kept; try again.';
                controls.forEach(n => n.disabled = false);
                delete form.dataset.sending;
                if (error.status === 409)
                    changed();
            }
        }
    }
    return { draw, moveTo(target) { log = target; if (host && host.parentElement !== target)
            target.append(host); },
        dispose() { gone = true; for (const form of host?.querySelectorAll('form') || [])
            save(form); host?.remove(); } };
}
export function questionDockHtml(request, at = 0, { open = true, status = '', sending = false, icons = {} } = {}) {
    const q = request.questions[at], total = request.questions.length, closed = request.responseCapability === 'not_resumable';
    const said = (o) => o.description && o.description.trim() !== String(o.label).trim();
    return `<div class="k-task-plan-head"><button type="button" data-question-fold aria-expanded="${open}" aria-label="${open ? 'Hide' : 'Show'} the question">
    <b>${esc(q.header || 'Question')}</b><span class="k-task-plan-summary" data-question-summary>${sending ? 'Sending your answer…' : open ? '' : esc(q.question)}</span>${total > 1 ? `<span class="k-task-plan-count k-num">${at + 1} of ${total}</span>` : ''}</button><button type="button" class="k-icon-btn sm k-plan-fold" data-question-fold aria-expanded="${open}" aria-label="${open ? 'Hide' : 'Show'} the question">${icons.chevronDown || ''}</button></div>
    <div class="k-task-plan-body"${open && !sending ? '' : ' hidden'}><p class="k-question-text" id="question-${at}">${esc(q.question)}</p>
      ${q.options.length ? `<div role="${q.multiSelect ? 'group' : 'radiogroup'}" aria-labelledby="question-${at}">${q.options.map((o, j) => `<label class="k-question-option"><input data-option type="${q.multiSelect ? 'checkbox' : 'radio'}" name="question-${at}" value="${j}"${closed ? ' disabled' : ''}><span><b>${esc(o.label)}</b>${said(o) ? `<small>${esc(o.description)}</small>` : ''}</span>${j < 9 ? `<kbd class="k-kbd">${j + 1}</kbd>` : ''}</label>`).join('')}</div>` : ''}
      ${at && !closed ? '<button class="k-btn ghost sm" type="button" data-question-back>Back</button>' : ''}<p class="k-muted" data-question-status role="status" aria-live="polite"${status || closed ? '' : ' hidden'}>${esc(closed ? 'This question can no longer receive an answer. Carry on in the chat.' : status)}</p></div>`;
}
export function mountQuestionDock(root, { key, box, send, changed = () => { }, icons = {} }) {
    let requests = [], unavailable = false, at = 0, open = true, taking = false, sending = false, status = '', gone = false, drawn = false;
    const answered = new Set();
    const request = () => requests[0], question = () => request()?.questions[at];
    const draft = () => { const k = `${key}:${request().id}`; if (!drafts.has(k))
        drafts.set(k, Object.create(null)); return drafts.get(k); };
    const valueOf = (q = question()) => { const d = draft(); return d[q.id] ||= { selected: [], custom: q.initialAnswer || '', useCustom: !!q.initialAnswer }; };
    const answerable = () => !!request() && request().responseCapability !== 'not_resumable' && !sending;
    function sync() {
        const want = open && answerable() && !box.busy();
        if (want === taking) {
            box.refresh();
            return;
        }
        taking = want;
        box.take(want);
    }
    function paint() {
        const leaving = !request() && !unavailable;
        if (leaving) {
            if (root.hidden)
                return;
            const out = drawn ? fold(root, false) : (root.hidden = true, null);
            const clear = () => { if (!request() && !unavailable)
                root.replaceChildren(); };
            if (out)
                out.finished.then(clear, () => { });
            else
                clear();
            return;
        }
        const arriving = root.hidden;
        if (!request())
            root.innerHTML = `<div class="k-task-plan-body"><p class="k-notice bad" role="status"><span>Questions couldn’t load.</span><button class="k-btn ghost sm" type="button" data-questions-retry>Retry</button></p></div>`;
        else {
            root.innerHTML = questionDockHtml(request(), at, { open, status, sending, icons });
            const value = valueOf();
            for (const input of root.querySelectorAll('[data-option]'))
                input.checked = value.selected.includes(Number(input.value));
            root.toggleAttribute('data-typed', value.useCustom);
        }
        if (arriving) {
            if (drawn)
                fold(root, true);
            else
                root.hidden = false;
        }
        drawn = true;
    }
    function say(words) {
        status = words;
        const line = root.querySelector('[data-question-status]');
        if (line) {
            line.textContent = words;
            line.hidden = !words;
        }
    }
    function draw(list = [], bad = false) {
        if (gone)
            return;
        const next = list.filter(r => !answered.has(r.id) && r.questions?.length), was = request()?.id;
        if (JSON.stringify([next, bad]) === JSON.stringify([requests, unavailable]))
            return;
        requests = next;
        unavailable = bad;
        if (request()?.id !== was) {
            at = 0;
            status = '';
            sending = false;
            open = !(document.activeElement === box.ta && box.ta.value.trim());
        }
        paint();
        sync();
    }
    function setOpen(next) {
        if (next === open || sending)
            return;
        open = next;
        const body = root.querySelector('.k-task-plan-body'), line = root.querySelector('[data-question-summary]');
        root.querySelectorAll('[data-question-fold]').forEach(b => { b.setAttribute('aria-expanded', String(open)); b.setAttribute('aria-label', `${open ? 'Hide' : 'Show'} the question`); });
        if (line)
            line.textContent = open ? '' : question()?.question || '';
        fold(body, open);
        sync();
    }
    async function answer() {
        const r = request(), d = draft(), missing = r.questions.findIndex(q => q.required !== false && !answerOf(q, d[q.id]).length);
        if (missing >= 0) {
            at = missing;
            status = 'Answer this one first.';
            paint();
            sync();
            return;
        }
        const answers = Object.create(null);
        for (const q of r.questions)
            answers[q.id] = answerOf(q, d[q.id]);
        sending = true;
        status = '';
        paint();
        sync();
        try {
            await send(r, answers);
            drafts.delete(`${key}:${r.id}`);
            answered.add(r.id);
            if (gone)
                return;
            sending = false;
            at = 0;
            open = true;
            requests = requests.filter(x => x !== r);
            paint();
            sync();
            changed();
        }
        catch (error) {
            if (gone)
                return;
            sending = false;
            open = true;
            status = error.status === 409 ? 'This question has changed or was already answered. Refreshing…' : 'Your answer couldn’t be sent. Your choices are kept; try again.';
            paint();
            sync();
            if (error.status === 409)
                changed();
        }
    }
    const change = (e) => {
        if (!e.target.matches('[data-option]'))
            return;
        valueOf().selected = [...root.querySelectorAll('[data-option]:checked')].map(n => Number(n.value));
        say('');
        sync();
        if (taking && matchMedia('(hover: hover)').matches)
            box.ta.focus({ preventScroll: true });
    };
    const click = (e) => {
        if (e.target.closest('[data-question-fold]'))
            setOpen(!open);
        else if (e.target.closest('[data-questions-retry]'))
            changed();
        else if (e.target.closest('[data-question-back]')) {
            at--;
            status = '';
            paint();
            box.take(taking);
        }
    };
    const keys = (e) => {
        if (!taking || e.metaKey || e.ctrlKey || e.altKey)
            return;
        const typing = e.target.closest?.('input:not([data-option]), textarea, [contenteditable]');
        if (e.key === 'Escape' && (!typing || e.target === box.ta)) {
            e.preventDefault();
            setOpen(false);
            return;
        }
        if (!/^[1-9]$/.test(e.key) || typing && e.target !== box.ta || box.ta.value)
            return;
        const input = root.querySelectorAll('[data-option]')[Number(e.key) - 1];
        if (input) {
            e.preventDefault();
            input.click();
        }
    };
    root.addEventListener('change', change);
    root.addEventListener('click', click);
    document.addEventListener('keydown', keys);
    return { draw,
        taking: () => taking,
        typed(words) { const value = valueOf(), moved = value.custom !== words; value.custom = words; value.useCustom = !!words.trim(); root.toggleAttribute('data-typed', value.useCustom); if (moved && status)
            say(''); },
        text: () => taking ? valueOf().custom : '',
        ready() { const q = question(); return !!q && (q.required === false || answerOf(q, valueOf()).length > 0); },
        locked: () => taking && question()?.allowCustomAnswer === false,
        word: () => at < request()?.questions.length - 1 ? 'Next question' : 'Send answer',
        hint() {
            if (!taking)
                return '';
            const q = question();
            if (q.allowCustomAnswer === false)
                return 'Pick one above';
            if (!q.options.length)
                return 'Type your answer';
            return valueOf().selected.length ? 'Or type your own answer instead' : 'Pick one, or type your own answer';
        },
        submit() {
            if (!this.ready()) {
                say('Pick one or type your answer first.');
                return;
            }
            if (at < request().questions.length - 1) {
                at++;
                status = '';
                paint();
                box.take(true);
                return;
            }
            answer();
        },
        fold() { setOpen(false); },
        dispose() { gone = true; document.removeEventListener('keydown', keys); },
    };
}
