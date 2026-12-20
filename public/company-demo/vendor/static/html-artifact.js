import { esc } from './ui.js';
export function htmlArtifactHtml(page) {
    if (!page?.attachmentId || !page.threadId)
        return '';
    return `<section class="k-html-artifact" data-html-artifact="${esc(JSON.stringify(page))}" data-id="html:${esc(page.attachmentId)}" data-k-own aria-label="${esc(page.title)}"><p class="k-html-artifact-title">${esc(page.title)}</p><p class="k-muted" role="status">Opening page…</p></section>`;
}
const tokenMap = {
    background: 'bg', foreground: 'text', muted: 'surface-2', 'muted-foreground': 'text-2', card: 'surface', 'card-foreground': 'text', popover: 'surface-2', 'popover-foreground': 'text',
    secondary: 'surface-2', 'secondary-foreground': 'text', border: 'line', input: 'line-strong', ring: 'focus', primary: 'text', 'primary-foreground': 'bg',
    accent: 'blue', 'accent-foreground': 'text', 'accent-surface': 'surface-2', 'accent-surface-foreground': 'text', destructive: 'bad', 'destructive-foreground': 'bad', 'destructive-surface': 'surface-2',
    warning: 'warn', 'warning-foreground': 'warn', 'warning-surface': 'surface-2', success: 'ok', 'success-foreground': 'ok', info: 'blue', 'info-foreground': 'blue',
    'code-background': 'surface-2', 'code-foreground': 'text', 'chart-1': 'blue', 'chart-2': 'pink', 'chart-3': 'ok', 'chart-4': 'warn', 'chart-5': 'bad', 'chart-6': 'text-2',
    radius: 'r', 'font-sans': 'font', 'font-mono': 'mono'
};
export function artifactTheme() {
    const style = getComputedStyle(document.documentElement), variables = {};
    for (const [name, key] of Object.entries(tokenMap)) {
        const value = style.getPropertyValue(`--k-${key}`).trim();
        if (value)
            variables[`--${name}`] = value;
    }
    return { appearance: style.colorScheme.includes('light') ? 'light' : 'dark', variables };
}
const storageKey = id => `kos.html.${id}`;
function saved(id) { try {
    return JSON.parse(sessionStorage.getItem(storageKey(id)) || 'null');
}
catch {
    return null;
} }
function remember(id, value) { try {
    sessionStorage.setItem(storageKey(id), JSON.stringify(value));
}
catch { } }
export function mountHtmlArtifacts(root) {
    const frames = new Map();
    let disposed = false;
    const post = (entry, method, params) => entry.frame.contentWindow?.postMessage({ jsonrpc: '2.0', method, params }, '*');
    const theme = entry => {
        const value = artifactTheme();
        post(entry, 'ui/notifications/host-context-changed', { theme: value.appearance, styles: { variables: value.variables } });
    };
    const scan = () => {
        if (disposed)
            return;
        for (const [node, entry] of frames)
            if (!root.contains(node)) {
                clearTimeout(entry.timer);
                frames.delete(node);
            }
        for (const node of root.querySelectorAll('[data-html-artifact]')) {
            if (frames.has(node))
                continue;
            let page;
            try {
                page = JSON.parse(node.dataset.htmlArtifact);
            }
            catch {
                continue;
            }
            const url = `/api/system/threads/${encodeURIComponent(page.threadId)}/html/${encodeURIComponent(page.attachmentId)}`;
            const frame = document.createElement('iframe');
            frame.title = page.title;
            frame.setAttribute('sandbox', 'allow-scripts');
            frame.setAttribute('referrerpolicy', 'no-referrer');
            frame.setAttribute('allow', "camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'");
            frame.className = 'k-html-artifact-frame';
            const width = node.clientWidth;
            const measured = (page.heights || []).reduce((a, b) => !a || Math.abs(b[0] - width) < Math.abs(a[0] - width) ? b : a, null);
            frame.style.setProperty('--k-html-height', `${Math.max(80, Math.min(20000, measured?.[1] || page.height || 320))}px`);
            const title = document.createElement('p');
            title.className = 'k-html-artifact-title';
            title.textContent = page.title;
            const status = document.createElement('p');
            status.className = 'k-muted';
            status.setAttribute('role', 'status');
            status.textContent = 'Opening page…';
            const retry = document.createElement('button');
            retry.type = 'button';
            retry.className = 'k-btn ghost';
            retry.setAttribute('data-hit44', '');
            retry.textContent = 'Try again';
            retry.hidden = true;
            node.replaceChildren(title, status, retry, frame);
            const entry = { frame, page, status, retry, timer: null, initialState: saved(page.attachmentId), ready: false };
            frames.set(node, entry);
            const start = () => {
                retry.hidden = true;
                status.hidden = false;
                status.textContent = 'Opening page…';
                frame.src = url + '#t3-theme=' + encodeURIComponent(JSON.stringify(artifactTheme()));
                clearTimeout(entry.timer);
                entry.timer = setTimeout(() => { status.textContent = 'This page couldn’t open. Try again.'; retry.hidden = false; }, 15000);
            };
            retry.addEventListener('click', start);
            frame.addEventListener('load', () => theme(entry));
            start();
        }
    };
    const onMessage = event => {
        const entry = [...frames.values()].find(e => e.frame.contentWindow === event.source);
        const data = event.data;
        if (!entry || !data || data.jsonrpc !== '2.0')
            return;
        const { params = {} } = data;
        if (data.method === 'ui/notifications/size-changed' && Number.isFinite(params.height) && params.height > 0) {
            entry.frame.style.setProperty('--k-html-height', `${Math.max(80, Math.min(20000, Math.ceil(params.height)))}px`);
        }
        else if (data.method === 'kos/html-ready') {
            clearTimeout(entry.timer);
            entry.status.hidden = true;
            entry.retry.hidden = true;
            theme(entry);
            if (entry.initialState)
                post(entry, 'kos/html-restore', entry.initialState);
            else
                entry.ready = true;
        }
        else if (data.method === 'kos/html-restored') {
            entry.ready = true;
        }
        else if (data.method === 'kos/html-state' && entry.ready && Array.isArray(params.details)) {
            remember(entry.page.attachmentId, { details: params.details.slice(0, 200).map(v => v === true) });
        }
        else if (data.method === 'kos/html-anchor' && Number.isFinite(params.top) && params.top >= 0 && params.top <= 20000) {
            let scroll = entry.frame.parentElement;
            while (scroll && !(scroll.scrollHeight > scroll.clientHeight && /auto|scroll/.test(getComputedStyle(scroll).overflowY)))
                scroll = scroll.parentElement;
            if (scroll)
                scroll.scrollTop += entry.frame.getBoundingClientRect().top - scroll.getBoundingClientRect().top + params.top;
        }
        else if (data.method === 'ui/open-link' && typeof params.url === 'string') {
            try {
                const link = new URL(params.url);
                if (/^https?:$/.test(link.protocol))
                    window.open(link.href, '_blank', 'noopener,noreferrer');
            }
            catch { }
        }
    };
    addEventListener('message', onMessage);
    const nodes = new MutationObserver(scan);
    nodes.observe(root, { childList: true, subtree: true });
    const appearance = new MutationObserver(() => { for (const e of frames.values())
        theme(e); });
    appearance.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
    const media = matchMedia('(prefers-color-scheme: dark)'), onTheme = () => { for (const e of frames.values())
        theme(e); };
    media.addEventListener('change', onTheme);
    scan();
    return () => { disposed = true; nodes.disconnect(); appearance.disconnect(); media.removeEventListener('change', onTheme); removeEventListener('message', onMessage); for (const e of frames.values())
        clearTimeout(e.timer); frames.clear(); };
}
