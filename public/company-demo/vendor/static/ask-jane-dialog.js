import { onRoute } from './router.js';
let opened = null;
export function openAskDialog(trigger = document.activeElement) {
    if (opened) {
        opened.close();
        return null;
    }
    const phone = document.body.classList.contains('ph'), start = globalThis.companyDemoLocation.href;
    const dialog = document.createElement('dialog');
    dialog.className = `aj aj-desk${phone ? ' aj-phone' : ''}`;
    dialog.setAttribute('aria-label', 'Ask Jane');
    dialog.innerHTML = `<div class="aj-wrap"><div class="aj-card aj-opening"><form class="aj-bar aj-glass" role="search">
    <span class="k-orb" data-orb="breathing" style="--size:22px" data-ask-orb><i></i></span>
    <input class="aj-in" type="text" maxlength="1000" placeholder="Ask Jane, or go anywhere" aria-label="Ask Jane, or go anywhere" enterkeyhint="go" autocomplete="off" spellcheck="false" autofocus>
    <span class="aj-k" data-ask-right></span><i class="k-seam" aria-hidden="true"></i></form>
    <section class="aj-body aj-glass" aria-label="Jane’s answer" aria-live="polite" hidden><div class="aj-subject" data-ask-subject hidden></div><div class="aj-scroll" data-ask-sheet></div></section>
    </div></div>`;
    const input = dialog.querySelector('.aj-in'), form = dialog.querySelector('.aj-bar');
    let closed = false, cancel = null, submitted = null;
    const cleanup = new Set();
    const waitSubmit = e => { e.preventDefault(); submitted = input.value.trim() ? input.value : null; };
    const changed = () => { submitted = null; };
    form.addEventListener('submit', waitSubmit);
    input.addEventListener('input', changed);
    const panel = {
        el: dialog, body: dialog, input, phone,
        get open() { return !closed; },
        onClose(run) { cleanup.add(run); },
        onCancel(run) { cancel = run; },
        ready() {
            if (closed)
                return;
            form.removeEventListener('submit', waitSubmit);
            input.removeEventListener('input', changed);
            dialog.querySelector('.aj-body').hidden = false;
            if (submitted !== null && submitted === input.value)
                form.requestSubmit();
            submitted = null;
        },
        close(returnFocus = true) {
            if (closed)
                return;
            closed = true;
            opened = null;
            for (const run of cleanup)
                run();
            trigger?.setAttribute('aria-expanded', 'false');
            trigger?.removeAttribute('aria-busy');
            dialog.classList.add('aj-closing');
            setTimeout(() => {
                dialog.close();
                dialog.remove();
                if (!opened && trigger?.isConnected) {
                    if (returnFocus && globalThis.companyDemoLocation.href === start)
                        trigger.focus({ preventScroll: true });
                    else if (document.activeElement === trigger)
                        trigger.blur();
                }
            }, 170);
        },
    };
    opened = panel;
    cleanup.add(onRoute(() => panel.close(false)));
    dialog.addEventListener('cancel', e => {
        e.preventDefault();
        submitted = null;
        if (cancel?.())
            return;
        if (input.value)
            input.value = '';
        else
            panel.close();
    });
    dialog.addEventListener('click', e => {
        if (e.target === dialog || e.target.classList.contains('aj-wrap'))
            panel.close(false);
    });
    if (phone && globalThis.visualViewport) {
        const fit = () => dialog.style.setProperty('--aj-room', `${Math.round(visualViewport.height)}px`);
        fit();
        visualViewport.addEventListener('resize', fit);
        cleanup.add(() => visualViewport.removeEventListener('resize', fit));
    }
    const entrance = setTimeout(() => dialog.querySelector('.aj-card').classList.remove('aj-opening'), 900);
    cleanup.add(() => clearTimeout(entrance));
    document.body.append(dialog);
    trigger?.setAttribute('aria-expanded', 'true');
    dialog.showModal();
    input.focus({ preventScroll: true });
    return panel;
}
