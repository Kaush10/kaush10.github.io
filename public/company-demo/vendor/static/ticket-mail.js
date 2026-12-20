const TICKET_MAIL = /^(New ticket|Ticket handed to you)\b[\s\S]*?projects\\requests\\[\w.-]+\.md[^"\n]*?: "([^"]+)"/;
const BATCH = /^-?\s*\[[^\]]+\] [^,\n]+, \d{1,2}:\d{2}\s?[AP]M: /;
export const ticketSubject = (text = '') => { const m = TICKET_MAIL.exec(String(text).replace(BATCH, '')); return m ? `${m[1] === 'New ticket' ? 'New ticket' : 'Handed to you'}: ${m[2]}` : null; };
function plainLine(line) {
    const text = line.replace(BATCH, '').trim();
    if (!TICKET_MAIL.test(text))
        return text;
    const handed = /^Ticket handed to you by ([^(;]+?) \((.*?)\);/.exec(text);
    return handed ? `From ${handed[1]} · ${handed[2]}` : '';
}
export const mailExcerpt = (text = '') => String(text).split('\n').map(plainLine).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
function systemMail(text) {
    const line = String(text || '').split('\n')[0].replace(BATCH, '').trim();
    const release = /^Release result [\w-]+: ([\w-]+)(?: [^.\n]+)?\.\s*(.*)/.exec(line);
    if (release)
        return { subject: `Release ${release[1]}`, preview: release[2].split(/\s+(?:Requested|See|New test failures versus live)\b/)[0].trim() };
    const wake = /^Wake \([\w-]+\)(?:: ([\s\S]*?)\. Now: ([\s\S]+)| expired at \S+ without its condition\. Check it yourself: ([\s\S]+))$/.exec(line);
    if (wake) {
        const action = wake[3] || wake[2];
        const condition = wake[1] || '';
        return { subject: `${wake[3] ? 'Expired reminder' : 'Reminder'}: ${action}`,
            preview: wake[3] ? 'The saved condition was not met before this reminder expired.'
                : /^game-scheduler\.json:/.test(condition) ? 'Game schedule condition met.'
                    : /^it is /.test(condition) ? `Scheduled time reached: ${condition.slice(6)}` : `Condition met: ${condition}` };
    }
    return null;
}
export const mailSubject = (text = '') => ticketSubject(text) || systemMail(text)?.subject || null;
export function mailPreview(text = '', subject = '') {
    const system = systemMail(text);
    if (system)
        return system.preview;
    const preview = mailExcerpt(text), title = String(subject).replace(/…$/, '').trim();
    const lines = String(text).split('\n'), first = mailExcerpt(lines[0]);
    if (title && first && (first.startsWith(title) || title.startsWith(first)))
        return mailExcerpt(lines.slice(1).join('\n'));
    return preview;
}
