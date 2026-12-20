const HASH = /\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/gi;
const PREFIX = /\b(?:feat|fix|chore|docs|refactor|test|perf|style|build|ci)\([^)\s]{1,40}\)!?:\s*/gi;
const TICKET = /\b20\d\d-\d\d-\d\d-[a-z0-9]+(?:-[a-z0-9]+)+\b/gi;
const EXT = '(?:m?js|cjs|py|ps1|css|html|jsonl?|md|cmd|txt|log)';
const PATH = new RegExp(`(?:[A-Za-z]:[\\\\/][\\w.\\\\/-]*|(?:[\\w.-]+[\\\\/])+[\\w.-]+\\.${EXT}\\b|\\b[\\w-]+\\.${EXT}\\b)`, 'g');
export const pathName = (path) => {
    const last = String(path).replace(/[\\/]+$/, '').split(/[\\/]/).filter(Boolean).at(-1) || '';
    return last.replace(/^[A-Za-z]:$/, '').replace(/^\d{4}-\d\d-\d\d-/, '').replace(new RegExp(`\\.(?:test\\.)?${EXT}$`, 'i'), '').replace(/[-_]+/g, ' ');
};
export function plainIds(text) {
    return String(text ?? '')
        .replace(PATH, (path) => pathName(path))
        .replace(PREFIX, '').replace(TICKET, '').replace(HASH, '')
        .replace(/\(\s*[,;:·]?\s*\)/g, '')
        .replace(/\s+([,;:.)])/g, '$1').replace(/([(])\s+/g, '$1')
        .replace(/([,;:])(?=[,;:.])/g, '').replace(/^[\s,;:·-]+/, '')
        .replace(/[ \t]{2,}/g, ' ').trim();
}
