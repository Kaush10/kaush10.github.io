const inline = /(`+)([^\n]*?)\1|!?\[([^\]\n]+)\]\((?:[^()\n]|\([^()\n]*\))*\)|(\*\*|__|~~|\*|_)(?=\S)(.+?)\4/g;
const word = value => /[\p{L}\p{N}]/u.test(value || '');
export function textPreview(value, max = Infinity) {
    const text = String(value ?? '').replace(/(^|\n)[ \t]*(?:#{1,6}[ \t]+|>[ \t]?|[-*+][ \t]+|\d+\.[ \t]+)/g, '$1');
    return text.replace(inline, (match, ticks, code, label, mark, emphasis, offset) => {
        const before = text[offset - 1], after = text[offset + match.length];
        if (mark?.startsWith('_') && (word(before) || word(after)))
            return match;
        const plain = ticks ? code : textPreview(label ?? emphasis);
        return `${word(before) && word(plain[0]) ? ' ' : ''}${plain}${word(plain.at(-1)) && word(after) ? ' ' : ''}`;
    }).replace(/\s+/g, ' ').trim().slice(0, max);
}
