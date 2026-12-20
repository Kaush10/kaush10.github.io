import { esc } from './ui.js';
export function markdownCache(render = md, capacity = 200) {
    const cache = new Map();
    const body = text => render(text).replace(/^<div class="k-prose">/, '').replace(/<\/div>$/, '');
    return (text, key = text) => {
        text = String(text || '').replace(/\r\n/g, '\n');
        let entry = cache.get(key);
        if (entry?.text === text)
            return entry.html;
        if (!entry || !text.startsWith(entry.text))
            entry = { prefix: '', head: '' };
        let boundary = entry.prefix.length, inside = false;
        const tail = text.slice(boundary);
        const fences = /^```[^\n]*\n/gm;
        for (const match of tail.matchAll(fences)) {
            inside = !inside;
            if (!inside)
                boundary = entry.prefix.length + match.index + match[0].length;
        }
        if (boundary > entry.prefix.length) {
            entry.head += body(text.slice(entry.prefix.length, boundary));
            entry.prefix = text.slice(0, boundary);
        }
        entry.text = text;
        entry.html = `<div class="k-prose">${entry.head}${body(text.slice(boundary))}</div>`;
        cache.delete(key);
        cache.set(key, entry);
        while (cache.size > capacity)
            cache.delete(cache.keys().next().value);
        return entry.html;
    };
}
export const chatMarkdown = markdownCache();
const DOC_PATH = /^((?:CLAUDE|roles[\\/][\w.-]+|projects[\\/][\w.-]+[\\/]PROJECT|notes[\\/][\w.-]+|tools[\\/][\w.\\/-]+)\.md)$/i;
function shotOf(value) {
    const full = String(value).trim().replace(/^<|>$/g, '').replace(/\\/g, '/');
    const m = /^tools\/_shots\/(.+)$/i.exec(full);
    const p = m?.[1];
    if (!p || p.length > 500 || /[\u0000-\u001f<>:"|?*]/.test(p) || !/\.(?:png|jpe?g)$/i.test(p))
        return null;
    if (p.split('/').some((s) => !s || s === '.' || s === '..' || /[. ]$/.test(s)))
        return null;
    return p;
}
const SELF_HOST = /^(?:https?:\/\/)?(?:[\w-]+\.tail[0-9a-f]+\.ts\.net|localhost|127\.0\.0\.1)(?::\d+)?(?=[/?#]|$)/i;
const TRAIL = /(?:[.,;:!?)\]]|&quot;|&#39;|&gt;)+$/;
const unesc = (v) => v.replace(/&amp;/g, '&');
function linkFor(raw, label = esc(raw)) {
    const self = SELF_HOST.exec(raw);
    if (self) {
        const path = raw.slice(self[0].length) || '/';
        if (!/^\/[^\s<>"']*$/.test(path) || path.split(/[?#]/)[0].split('/').some((p) => p === '..'))
            return null;
        return /^\/(?:static|ds|api|proposals)\//.test(path) ? `<a href="${esc(path)}" target="_blank" rel="noopener">${label}</a>` : `<a href="${esc(path)}" data-link>${label}</a>`;
    }
    if (/^https?:\/\/[^\s<>"']+$/i.test(raw))
        return `<a href="${esc(raw)}" target="_blank" rel="noopener">${label}</a>`;
    return null;
}
function autolink(html) {
    const ADDRESS = /(?:https?:\/\/[^\s<]+|(?:[\w-]+\.tail[0-9a-f]+\.ts\.net|localhost:\d+|127\.0\.0\.1:\d+)(?:[/?#][^\s<]*)?)/gi;
    let inLink = 0, inCode = 0;
    return html.split(/(<[^>]+>)/).map((part) => {
        if (part.startsWith('<')) {
            if (/^<a[\s>]/i.test(part))
                inLink++;
            else if (/^<\/a>/i.test(part))
                inLink = Math.max(0, inLink - 1);
            else if (/^<code[\s>]/i.test(part))
                inCode++;
            else if (/^<\/code>/i.test(part))
                inCode = Math.max(0, inCode - 1);
            return part;
        }
        if (inLink || inCode)
            return part;
        return part.replace(ADDRESS, (m) => {
            const tail = TRAIL.exec(m)?.[0] || '', addr = m.slice(0, m.length - tail.length);
            const a = linkFor(unesc(addr));
            return a ? a + tail : m;
        });
    }).join('');
}
function inline(s) {
    let out = esc(s);
    out = out.replace(/`([^`]+)`/g, (_, code) => {
        const raw = unesc(code).trim();
        const doc = DOC_PATH.exec(raw);
        const path = doc ? doc[1].replace(/\\/g, '/') : null;
        if (path)
            return `<a href="/library/${path}" data-link><code>${code}</code></a>`;
        const shot = shotOf(raw);
        if (shot)
            return `<a href="/api/shots?f=${encodeURIComponent(shot)}" data-view-src="/api/shots?f=${encodeURIComponent(shot)}" data-view-name="${esc(shot.split('/').pop())}"><code>${code}</code></a>`;
        if (/^\/(?:apps|library|jane|chat|inbox|games|static|ds|proposals|me|settings|pc|usage|storage|archive)\b[^\s<>"']*$/.test(raw) && !raw.includes('..'))
            return /^\/(?:static|ds|proposals)\//.test(raw) ? `<a href="${esc(raw)}" target="_blank" rel="noopener"><code>${code}</code></a>` : `<a href="${esc(raw)}" data-link><code>${code}</code></a>`;
        const a = (SELF_HOST.test(raw) || /^https?:\/\//i.test(raw)) ? linkFor(raw, `<code>${code}</code>`) : null;
        return a || `<code>${code}</code>`;
    });
    out = out.replace(/!\[([^\]]*)\]\(\s*([^)\n]+?)\s*\)/g, (_, alt, src) => {
        const shot = shotOf(src.replace(/&amp;/g, '&'));
        return shot ? `<img class="k-prose-img" src="/api/shots?f=${encodeURIComponent(shot)}" alt="${alt}" loading="lazy" data-view tabindex="0" role="button">` : (alt ? `<span class="k-faint">${alt}</span>` : '');
    });
    out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
        const raw = href.replace(/&amp;/g, '&');
        if (/^https?:\/\//.test(raw))
            return linkFor(raw, label) || label;
        const libraryDoc = /^\/library\/[\w./-]+\.md$/i.test(raw) && !raw.split('/').some(part => part === '.' || part === '..');
        const inboxConversation = /^\/inbox\/mail(?::|%3a)[\w.-]+$/i.test(raw);
        if (/^\/proposals\/[\w./%-]+\.html$/.test(raw) && !raw.includes('..'))
            return `<a href="${esc(raw)}" target="_blank" rel="noopener">${label}</a>`;
        if (/^\/[\w/-]*$/.test(raw) || libraryDoc || inboxConversation)
            return `<a href="${esc(raw)}" data-link>${label}</a>`;
        return label;
    });
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
    return autolink(out);
}
export function md(text) {
    const lines = String(text || '').replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---\n/, '').split('\n');
    const out = [];
    let i = 0;
    while (i < lines.length) {
        const line = lines[i];
        if (/^```/.test(line)) {
            const code = [];
            for (i++; i < lines.length && !/^```/.test(lines[i]); i++)
                code.push(lines[i]);
            i++;
            out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
            continue;
        }
        const h = /^(#{1,4})\s+(.*)$/.exec(line);
        if (h) {
            const n = Math.min(h[1].length + 1, 4);
            out.push(`<h${n}>${inline(h[2])}</h${n}>`);
            i++;
            continue;
        }
        if (/^\|.*\|\s*$/.test(line)) {
            const rows = [];
            for (; i < lines.length && /^\|.*\|\s*$/.test(lines[i]); i++)
                rows.push(lines[i]);
            const cells = (r) => r.trim().slice(1, -1).split('|').map((c) => c.trim());
            const body = rows.filter((r) => !/^\|[\s:|-]+\|\s*$/.test(r));
            const [head, ...rest] = body;
            const grid = rest.map(cells);
            const plain = (c) => String(c || '').replace(/\*\*|`/g, '').trim();
            const isNum = (c) => /^(?:[-+~≈<>]?\s?\$?\d[\d,.]*\s?(?:%|×|x|s|ms|min|h|k|K|KB|MB|GB|M)?|[-–—]|n\/a)$/i.test(plain(c));
            const kinds = cells(head).map((_, k) => (grid.length && grid.every((r) => isNum(r[k])) && grid.some((r) => /\d/.test(r[k] || '')) ? 'num' : ''));
            const cls = (k) => (kinds[k] ? ` class="${kinds[k]}"` : '');
            out.push(`<div class="k-prose-table"><table><thead><tr>${cells(head).map((c, k) => `<th${cls(k)}>${inline(c)}</th>`).join('')}</tr></thead><tbody>${grid.map((r) => `<tr>${r.map((c, k) => `<td${cls(k)}>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
            continue;
        }
        if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
            const ordered = /^\s*\d+\./.test(line);
            const items = [];
            while (i < lines.length && (/^\s*([-*]|\d+\.)\s+/.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
                if (/^\s*([-*]|\d+\.)\s+/.test(lines[i]))
                    items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ''));
                else
                    items[items.length - 1] += ` ${lines[i].trim()}`;
                i++;
            }
            const li = items.map((t) => {
                const box = /^\[( |x)\]\s*/i.exec(t);
                if (!box)
                    return `<li>${inline(t)}</li>`;
                const done = box[1].toLowerCase() === 'x';
                return `<li class="task ${done ? 'done' : ''}"><span class="box" aria-hidden="true">${done ? '✓' : ''}</span><span>${inline(t.slice(box[0].length))}</span></li>`;
            }).join('');
            out.push(ordered ? `<ol>${li}</ol>` : `<ul>${li}</ul>`);
            continue;
        }
        if (/^>\s?/.test(line)) {
            const q = [];
            for (; i < lines.length && /^>\s?/.test(lines[i]); i++)
                q.push(lines[i].replace(/^>\s?/, ''));
            out.push(`<blockquote>${inline(q.join(' '))}</blockquote>`);
            continue;
        }
        if (!line.trim()) {
            i++;
            continue;
        }
        const p = [];
        for (; i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|\||>|\s*([-*]|\d+\.)\s)/.test(lines[i]); i++)
            p.push(lines[i].trim());
        if (!p.length) {
            out.push(`<p>${inline(line)}</p>`);
            i++;
        }
        else
            out.push(`<p>${inline(p.join(' '))}</p>`);
    }
    return `<div class="k-prose">${out.join('')}</div>`;
}
