export function sections(text = '') {
    const out = { title: '', intro: '', parts: {} };
    let key = null, buf = [];
    const flush = () => { if (key)
        out.parts[key] = buf.join('\n').trim();
    else
        out.intro = buf.join('\n').trim(); buf = []; };
    for (const line of String(text).replace(/\r/g, '').split('\n')) {
        if (/^# /.test(line) && !out.title) {
            out.title = line.slice(2).replace(/\s*\(.*\)\s*$/, '').trim();
            continue;
        }
        const h = /^## (.+)$/.exec(line);
        if (h) {
            flush();
            key = h[1].replace(/\s*\(.*\)\s*$/, '').trim();
            continue;
        }
        buf.push(line);
    }
    flush();
    return out;
}
export function team(table = '') {
    return String(table).split('\n').filter((l) => /^\|/.test(l.trim()) && !/^\|\s*-/.test(l.trim())).slice(1).map((l) => {
        const [does, who, model] = l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
        const m = /^(.*?)\s*\((S\d+)(?:,[^)]*)?\)\s*$/.exec(who || '');
        const publicRole = (does || '').replace(/\s*\((?:Kaush|CEO)\s+\d{1,2}-\d{1,2}\)/g, '').replace(/;\s*(?:Kaush|CEO)\s+\d{1,2}-\d{1,2}(?=\))/g, '');
        return { id: m?.[2] || null, name: m ? m[1] : who, does: publicRole, model: model || '' };
    }).filter((p) => p.name);
}
export function rules(text = '') {
    const out = [];
    for (const line of String(text).split('\n')) {
        const m = /^(\d+)\.\s+\*\*(.+?)\*\*\s*(.*)$/.exec(line);
        if (m)
            out.push({ n: Number(m[1]), title: m[2].replace(/[.:]$/, ''), body: m[3] });
        else if (out.length && /^\s+\S/.test(line))
            out.at(-1).body += ` ${line.trim()}`;
    }
    return out;
}
export const HOW_VIEWS = [['', 'The agents'], ['rules', 'The rules'], ['flow', 'The flow'], ['upgrades', 'Upgrades']];
