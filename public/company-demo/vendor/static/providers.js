import { ago, esc, resetsIn, ICONS } from './ui.js';
import { planText } from './provider-plan.js';
export { resetsIn };
export const PROVIDERS = {
    claude: { name: 'Claude' },
    codex: { name: 'ChatGPT' },
    gemini: { name: 'Gemini' },
    eleven: { name: 'ElevenLabs' },
};
const heatOf = (v) => Math.max(0, Math.min(1, ((v ?? 0) - 60) / 40)).toFixed(2);
const limitMeter = (label, v, sub) => `<div class="k-meter heat" style="--heat:${heatOf(v)}"><div class="k-meter-head"><span>${esc(label)}</span><b>${esc(sub)}</b></div><div class="k-bar"><i style="width:${Math.min(100, v ?? 0).toFixed(1)}%"></i></div></div>`;
export function mark(p, lg = false) {
    return `<span class="k-provider ${p}${lg ? ' lg' : ''}" aria-hidden="true">${p === 'codex' ? ICONS.openai : ICONS[p] || ''}</span>`;
}
export function providerMeter(p, label, v, resets) {
    if (v == null)
        return '';
    const sub = `${Math.round(v)}%${resets ? ` · resets in ${resetsIn(resets)}` : ''}`;
    return limitMeter(label, v, sub);
}
export function codexNote(x) {
    const bits = [];
    if (x?.resetCredits != null)
        bits.push(`${x.resetCredits} free reset${x.resetCredits === 1 ? '' : 's'} left`);
    const c = x?.company;
    const opens = c?.releasesAt ? new Date(c.releasesAt).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : null;
    const word = { 'in reserve': `in reserve, urgent work only${opens ? ` until ${opens}, then all of it is open` : ''}`,
        'reserve released': 'reserve released for the last day, all of it is open' }[c?.state] || c?.state;
    const reserve = c?.reserveFrom != null && !['in reserve', 'reserve released'].includes(c.state) ? ` · reserve from ${Math.round(c.reserveFrom)}%${opens ? `, open from ${opens}` : ''}` : '';
    const reset = c?.resetAt != null ? ` · free reset at ${c.resetAt}%` : '';
    if (c?.state && c.state !== 'unknown')
        bits.push(c.limitOn === false ? `No company limit${reset}` : `Company: ${word}${reserve}${reset} · stops at ${c.budget}%`);
    return bits.length ? `<p class="k-faint fine">${esc(bits.join(' · '))}</p>` : '';
}
export const tok = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));
const tokenFig = (label, t) => t ? `<div><span>${esc(label)}</span><b>${esc(`${tok(t.total)} tokens`)}</b><small>${esc([`${tok(t.fresh)} new`, t.total > t.fresh ? `${tok(t.total - t.fresh)} from cache` : ''].filter(Boolean).join(' · '))}</small></div>` : '';
const googleQuota = (g) => g?.source === 'google' && (g.weekly != null || g.session != null);
const quotaName = (hit) => /^gemini-4-argon(?:-|$)/.test(hit?.model || '') ? 'Gemini 4 Argon' : 'Gemini limit';
export function geminiFigures(g = {}) {
    const figs = g?.tokens ? `${tokenFig('This week', g.tokens.week)}${tokenFig('Today', g.tokens.today)}` : '';
    return figs ? `<div class="prov-tokens">${figs}</div>` : '';
}
export function geminiMeters(g = {}) {
    const tokens = geminiFigures(g);
    const reported = googleQuota(g) && !g?.quotaHit;
    const week = reported ? g.weekly : null, five = reported ? g.session : null;
    const missing = [week == null && 'weekly', five == null && '5-hour'].filter(Boolean);
    const windows = providerMeter('gemini', 'Weekly', week, g.weeklyResetsAt) + providerMeter('gemini', '5-hour', five, g.sessionResetsAt)
        + (missing.length && !g?.quotaHit ? `<p class="k-faint fine">${esc(`Google doesn’t report a ${missing.join(' or ')} limit.`)}</p>` : '');
    return `<div class="prov-meters">${windows}${tokens}</div>`;
}
export function geminiNote(g) {
    if (g?.quotaHit) {
        const reset = new Date(g.quotaHit.until).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
        return `<p class="k-faint fine">${esc(`${quotaName(g.quotaHit)}: Antigravity reported a usage limit. Google says it resets ${reset}. Work waits until then; no quota percentage was reported for this refusal.`)}</p>`;
    }
    const coverage = g?.covers?.length ? 'Google reports quota for the listed models only. ' : 'Google quota is not reported. ';
    const argon = !g?.covers?.some(m => /^gemini-4-argon(?:-|$)/.test(m)) ? 'Argon’s remaining allowance is unknown. ' : '';
    return `<p class="k-faint fine">${esc(`${coverage}${argon}Work continues until Antigravity reports a limit.`)}</p>`;
}
const USAGE_PAGE = { claude: ['https://claude.ai/settings/usage', 'Check on claude.ai'] };
function unreadable(p, d) {
    const reset = d?.weeklyResetsAt && Date.parse(d.weeklyResetsAt) > Date.now() ? ` The week resets ${new Date(d.weeklyResetsAt).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}.` : '';
    const [href, label] = USAGE_PAGE[p] || [];
    return `<p class="k-faint fine">Can’t read usage right now${d?.stale && d.lastReadAt ? ` · last read ${esc(ago(d.lastReadAt))}` : ''}</p><p class="k-muted fine prov-next">KaushOS tries again every few minutes.${esc(reset)}</p>${href ? `<a class="k-btn ghost tap prov-next-btn" href="${href}" target="_blank" rel="noopener">${esc(label)}${ICONS.chevron}</a>` : ''}`;
}
export function providerBlock(p, l, extra = '', content = null) {
    const d = l?.[p];
    const has = d && (d.weekly != null || d.session != null);
    const body = content ?? (p === 'gemini' && d ? `${geminiMeters(d)}${geminiNote(d)}`
        : has
            ? `<div class="prov-meters">${providerMeter(p, 'Weekly', d.weekly, d.weeklyResetsAt)}${p === 'codex' && d.sessionWindowReported === false ? '' : providerMeter(p, '5-hour', d.session, d.sessionResetsAt)}</div>${p === 'codex' ? codexNote(d) : ''}`
            : p === 'gemini' && !d ? '<p class="k-faint fine">Not set up yet.</p>'
                : unreadable(p, d));
    const plan = planText(d?.subscription);
    return `<div class="prov"><div class="prov-head">${mark(p)}<b>${PROVIDERS[p].name}</b></div>${plan ? `<p class="k-faint fine prov-plan">${esc(plan)}</p>` : ''}${body}${extra}</div>`;
}
export function elevenBlock(e) {
    let body;
    if (e?.creditsLimit) {
        const sub = `${Math.round(e.usedPercent)}%${e.resetsAt ? ` · resets in ${resetsIn(e.resetsAt)}` : ''}`;
        body = `<div class="prov-meters">${limitMeter('Credits', e.usedPercent, sub)}</div>
      <p class="k-faint fine">${esc(`${e.creditsLeft.toLocaleString()} of ${e.creditsLimit.toLocaleString()} left`)}</p>`;
    }
    else {
        const permission = e?.unavailable === 'permission';
        const note = permission ? 'Can’t read credits: allow “User: Read” for the ElevenLabs key in Jane’s settings.' : e?.configured ? 'Can’t read credits right now. Your voice still works.' : 'No ElevenLabs key yet, so there are no credits to show.';
        body = `<p class="k-faint fine" role="status">${note}</p>${permission || !e?.configured ? '<a class="k-btn outline sm prov-fix" href="/jane/settings" data-link>Jane’s settings</a>' : ''}`;
    }
    const plan = planText(e?.subscription);
    return `<div class="prov"><div class="prov-head">${mark('eleven')}<b>${PROVIDERS.eleven.name}</b></div>${plan ? `<p class="k-faint fine">${esc(plan)}</p>` : ''}${body}</div>`;
}
export function providersGlance(l) {
    const pick = (p, name) => {
        const d = l?.[p];
        if (p === 'gemini' && d?.quotaHit)
            return geminiNote(d);
        const ok = d && (p !== 'gemini' || googleQuota(d));
        const w = [ok && d.weekly != null && { label: `${name} week`, v: d.weekly, at: d.weeklyResetsAt }, ok && d.session != null && !(p === 'codex' && d.sessionWindowReported === false) && { label: `${name} 5-hour`, v: d.session, at: d.sessionResetsAt }].filter(Boolean);
        const top = w.sort((a, b) => b.v - a.v)[0];
        return top ? providerMeter(p, top.label, top.v, top.at) : '';
    };
    const e = l?.elevenlabs;
    const meters = pick('claude', 'Claude') + pick('codex', 'ChatGPT') + pick('gemini', 'Gemini') + (e?.creditsLimit ? providerMeter('eleven', 'ElevenLabs credits', e.usedPercent, e.resetsAt) : '');
    return meters ? `<div class="prov-meters">${meters}</div>` : '<p class="k-faint fine">Can’t read usage right now.</p>';
}
export const providersView = (l, extra = {}) => `${providerBlock('claude', l, extra.claude)}${providerBlock('codex', l, extra.codex)}${l?.gemini ? providerBlock('gemini', l, extra.gemini, extra.geminiBody) : ''}${elevenBlock(l?.elevenlabs)}`;
