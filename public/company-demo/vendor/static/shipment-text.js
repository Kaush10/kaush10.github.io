export function builderProof(text = '') {
    const line = String(text).trim().replace(/^[-*+]\s+/, '').replace(/\*\*/g, '');
    if (/^(?:Why:|Where:|What moved:|What:|How to use:|(?:Open|Tap|Choose|Try|Review|Go to|Use|Read|Download|Enable|Disable)\b)/i.test(line))
        return false;
    if (/^(?:Verified|Verification|Test results|Build evidence):\s/i.test(line))
        return true;
    if (/^```|^~~~/.test(line))
        return false;
    return /\btools[\\/]_runs[\\/]/i.test(line)
        || /\d+\s*\/\s*\d+/.test(line) && /\b(?:pass(?:ed|es)?|fail(?:ed|ures?)?|checks?|assertions?|tests?|suite)\b/i.test(line);
}
function paragraphs(text) {
    const blocks = [];
    let lines = [], fence = null;
    for (const line of String(text || '').split(/\r?\n/)) {
        const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
        if (marker) {
            if (!fence)
                fence = marker;
            else if (marker[0] === fence[0] && marker.length >= fence.length)
                fence = null;
        }
        if (!line.trim() && !fence) {
            if (lines.length)
                blocks.push(lines.join('\n'));
            lines = [];
        }
        else
            lines.push(line);
    }
    if (lines.length)
        blocks.push(lines.join('\n'));
    return blocks;
}
export function shipmentText({ body = '', checks = [], verified = '' } = {}) {
    const visible = [], tryIt = [], proof = [];
    for (const block of paragraphs(body))
        (builderProof(block) ? proof : visible).push(block);
    for (const check of checks)
        (builderProof(check) ? proof : tryIt).push(check);
    if (verified)
        proof.push(verified);
    return { body: visible.join('\n\n'), checks: tryIt, proof: [...new Set(proof)] };
}
