const rect = r => ({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) });
export function selectorFor(el) {
    const parts = [];
    for (let n = el; n?.nodeType === 1 && parts.length < 7; n = n.parentElement) {
        if (n.id) {
            parts.unshift(`#${CSS.escape(n.id)}`);
            break;
        }
        const key = ['data-key', 'data-id', 'data-testid'].find(a => n.hasAttribute(a));
        const tag = n.tagName.toLowerCase();
        if (key) {
            parts.unshift(`${tag}[${key}="${CSS.escape(n.getAttribute(key).slice(0, 120))}"]`);
            continue;
        }
        const classes = [...n.classList].filter(c => !/^k-(?:rise|enter|leave|revealed|settling)/.test(c)).slice(0, 2).map(c => `.${CSS.escape(c)}`).join('');
        const siblings = n.parentElement ? [...n.parentElement.children].filter(c => c.tagName === n.tagName) : [];
        parts.unshift(tag + classes + (siblings.length > 1 ? `:nth-of-type(${siblings.indexOf(n) + 1})` : ''));
    }
    return parts.join(' > ');
}
export function describeElement(el) {
    const s = getComputedStyle(el);
    return { selector: selectorFor(el), tag: el.tagName.toLowerCase(), role: el.getAttribute('role') || '',
        label: (el.getAttribute('aria-label') || el.getAttribute('title') || (!el.matches('input,textarea,[contenteditable]') ? el.textContent : '') || '').trim().slice(0, 120),
        shared: !!el.closest('.os-cluster,.os-header,.app-bar'), rect: rect(el.getBoundingClientRect()),
        styles: Object.fromEntries(['display', 'position', 'overflow', 'transform', 'fontSize', 'lineHeight', 'zIndex'].map(k => [k, s[k]])) };
}
export function recordFlagEvents() {
    const events = [], off = [];
    const record = (type, el, extra = {}) => {
        if (el?.closest?.('[data-flag-ui]'))
            return;
        events.push({ type, ms: Math.round(performance.now()), selector: el?.nodeType === 1 ? selectorFor(el) : '', rect: el?.getBoundingClientRect ? rect(el.getBoundingClientRect()) : {}, ...extra });
        if (events.length > 40)
            events.shift();
    };
    const listen = (node, name, fn) => { node.addEventListener(name, fn, true); off.push(() => node.removeEventListener(name, fn, true)); };
    for (const type of ['animationstart', 'animationend', 'transitionrun', 'transitionend'])
        listen(document, type, e => record(type, e.target, { name: e.animationName || e.propertyName || '' }));
    listen(window, 'resize', () => record('resize', document.documentElement));
    listen(window.visualViewport || window, 'resize', () => record('visual-viewport', document.documentElement));
    let observer;
    try {
        observer = new PerformanceObserver(list => { for (const e of list.getEntries())
            for (const source of (e.sources || []).slice(0, 3))
                record('layout-shift', source.node, { rect: rect(source.currentRect) }); });
        observer.observe({ type: 'layout-shift', buffered: true });
    }
    catch { }
    return { read: () => events.map(e => ({ ...e })), stop: () => { off.forEach(fn => fn()); observer?.disconnect(); } };
}
const resources = new Map();
async function dataUrl(url) {
    if (url.startsWith('data:'))
        return url;
    const target = new URL(url, globalThis.companyDemoLocation.href);
    if (target.origin !== globalThis.companyDemoLocation.origin)
        throw Error('An image in this spot could not be captured.');
    if (!resources.has(target.href))
        resources.set(target.href, fetch(target.href, { credentials: 'same-origin', signal: AbortSignal.timeout(2500) }).then(r => { if (!r.ok)
            throw Error('Image unavailable'); return r.blob(); }).then(blob => new Promise((resolve, reject) => { const f = new FileReader(); f.onload = () => resolve(f.result); f.onerror = reject; f.readAsDataURL(blob); })).catch(e => { resources.delete(target.href); throw e; }));
    return resources.get(target.href);
}
async function inlineUrls(value, base = globalThis.companyDemoLocation.href) {
    const matches = [...value.matchAll(/url\(["']?([^"')]+)["']?\)/g)];
    for (const m of matches)
        value = value.replace(m[0], `url("${await dataUrl(new URL(m[1], base).href)}")`);
    return value;
}
function copyStyle(source, target, pseudo) {
    const css = getComputedStyle(source, pseudo);
    for (const key of css)
        if (!key.startsWith('animation') && !key.startsWith('transition') && !/^(?:inset-|(?:margin|padding|border)-(?:inline|block)|(?:min-|max-)?(?:inline|block)-size)/.test(key))
            target.style.setProperty(key, css.getPropertyValue(key), css.getPropertyPriority(key));
    target.style.setProperty('animation', 'none', 'important');
    target.style.setProperty('transition', 'none', 'important');
    target.style.setProperty('caret-color', 'transparent');
    return css;
}
async function copyNode(node, budget) {
    if (--budget.left < 0)
        throw Error('Choose a smaller part of this screen.');
    if (node.nodeType === 3)
        return document.createTextNode(node.textContent);
    if (node.nodeType !== 1 || node.matches('script,style,link,iframe,object,embed,[data-flag-ui]'))
        return document.createTextNode('');
    const clone = node.cloneNode(false);
    for (const attr of [...clone.attributes])
        if (/^on/i.test(attr.name) || ['srcset', 'loading', 'autofocus'].includes(attr.name))
            clone.removeAttribute(attr.name);
    const css = copyStyle(node, clone);
    if (css.backgroundImage.includes('url('))
        clone.style.backgroundImage = await inlineUrls(css.backgroundImage);
    if (node.matches('input,textarea,[contenteditable]')) {
        clone.removeAttribute('value');
        clone.removeAttribute('placeholder');
        clone.textContent = '';
        if ('value' in clone)
            clone.value = '';
        return clone;
    }
    if (node.tagName === 'IMG') {
        clone.src = await dataUrl(node.currentSrc || node.src);
        clone.removeAttribute('crossorigin');
    }
    if (node.tagName.toLowerCase() === 'image' && node.href?.baseVal)
        clone.setAttribute('href', await dataUrl(node.href.baseVal));
    if (node.tagName === 'CANVAS') {
        const img = document.createElement('img');
        copyStyle(node, img);
        img.src = node.toDataURL('image/png');
        return img;
    }
    for (const child of node.childNodes)
        clone.append(await copyNode(child, budget));
    for (const pseudo of ['::before', '::after']) {
        const ps = getComputedStyle(node, pseudo), content = ps.content;
        if (ps.display === 'none' || !content || content === 'none' || content === 'normal')
            continue;
        const part = document.createElement('span');
        copyStyle(node, part, pseudo);
        part.style.content = 'none';
        part.textContent = content.replace(/^['"]|['"]$/g, '');
        if (ps.backgroundImage.includes('url('))
            part.style.backgroundImage = await inlineUrls(ps.backgroundImage);
        pseudo === '::before' ? clone.prepend(part) : clone.append(part);
    }
    if (node.scrollTop || node.scrollLeft) {
        for (let child of [...clone.childNodes]) {
            if (child.nodeType === 3) {
                const span = document.createElement('span');
                child.replaceWith(span);
                span.append(child);
                child = span;
            }
            if (child.nodeType !== 1)
                continue;
            if (!child.style.position || child.style.position === 'static')
                child.style.position = 'relative';
            child.style.top = `${(parseFloat(child.style.top) || 0) - node.scrollTop}px`;
            child.style.left = `${(parseFloat(child.style.left) || 0) - node.scrollLeft}px`;
        }
    }
    return clone;
}
async function fontStyles() {
    const fonts = [];
    for (const sheet of document.styleSheets) {
        let rules;
        try {
            rules = sheet.cssRules;
        }
        catch {
            continue;
        }
        for (const rule of rules || [])
            if (rule.type === 5)
                fonts.push(inlineUrls(rule.cssText, sheet.href || globalThis.companyDemoLocation.href));
    }
    return (await Promise.all(fonts)).join('\n');
}
export async function captureSpot(el, point = {}) {
    const r = el.getBoundingClientRect(), root = el.closest('article,section,header,.k-row,.k-card,.k-bubble') || el.parentElement || el;
    const width = Math.round(Math.min(480, innerWidth, Math.max(160, r.width + 48))), height = Math.round(Math.min(320, innerHeight, Math.max(100, r.height + 48)));
    const crop = { x: Math.round(Math.max(0, Math.min(innerWidth - width, (point.x ?? r.x + r.width / 2) - width / 2))), y: Math.round(Math.max(0, Math.min(innerHeight - height, (point.y ?? r.y + r.height / 2) - height / 2))), width, height };
    const [clone, fonts] = await Promise.all([copyNode(root, { left: 1600 }), fontStyles()]);
    const bounds = root.getBoundingClientRect();
    Object.assign(clone.style, { position: 'absolute', left: `${bounds.left - crop.x}px`, top: `${bounds.top - crop.y}px`, width: `${bounds.width}px`, height: `${bounds.height}px`, margin: '0', transform: 'none' });
    const host = document.createElement('div');
    host.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    Object.assign(host.style, { position: 'relative', width: `${width}px`, height: `${height}px`, overflow: 'hidden', background: getComputedStyle(document.body).backgroundColor });
    const style = document.createElement('style');
    style.textContent = fonts;
    host.append(style, clone);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(host)}</foreignObject></svg>`;
    const source = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    const img = new Image();
    img.decoding = 'sync';
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = () => reject(Error('Couldn’t capture this spot. Choose it again.')); img.src = source; });
    const canvas = document.createElement('canvas'), scale = Math.min(devicePixelRatio || 1, 2, 640 / width, 640 / height);
    canvas.width = width * scale;
    canvas.height = height * scale;
    const context = canvas.getContext('2d');
    context.scale(scale, scale);
    context.drawImage(img, 0, 0);
    const png = canvas.toDataURL('image/png');
    return { data: png.split(',')[1], url: png, crop };
}
