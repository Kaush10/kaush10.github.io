export function planText(p, now = Date.now()) {
    if (!p?.label)
        return '';
    const at = Date.parse(p.checkedAt);
    const stale = p.stale || !Number.isFinite(at) || now - at >= 60 * 60000;
    const label = `${p.label} plan`;
    const date = Number.isFinite(at) ? new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
    return [label, stale ? date ? `last checked ${date}` : 'last known' : ''].filter(Boolean).join(' · ');
}
