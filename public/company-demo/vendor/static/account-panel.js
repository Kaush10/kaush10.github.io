import { linkHref } from './internal-links.js';
import { liveRefresh } from './live.js';
import { api } from "./api.js";
import { live } from "./live.js";
import { cornerPanel } from "./corner-panel.js";
import { onRoute } from "./router.js";
import { avatar, ago, esc, fmtCompact, resetsIn, ICONS } from "./ui.js";
import { appIcon } from "./app-icons.js";
export const accountButton = () => `<button class="k-acct-btn" type="button" data-account aria-label="Account and Inbox" aria-haspopup="dialog" aria-expanded="false"><span class="k-avatar" aria-hidden="true">K</span><span class="k-count" aria-hidden="true"></span></button>`;
const row = (item, quiet = false) => `<a class="k-acct-row${quiet ? " quiet" : ""}" href="/inbox/${encodeURIComponent(item.id)}">${avatar(item.from)}<span><b>${esc(item.title)}</b><small>${esc(item.from?.name || "The company")}${item.at ? ` · ${esc(item.dateOnly ? new Date(item.at).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : ago(item.at))}` : ""}</small></span></a>`;
const door = (extra = "") => `<a class="k-acct-door" href="/inbox">${appIcon("inbox", { size: "sm" })}<span>Open Inbox</span>${extra}</a>`;
export function accountInbox(inbox) {
    return `<div class="k-launch-label"><span>Needs you${inbox.needsYouCount ? ` · ${esc(inbox.needsYouCount)}` : ""}</span></div>
    ${inbox.needsYou.length ? inbox.needsYou.map(i => row(i)).join("") : `<p class="k-muted">Nothing needs you.</p>`}
    <div class="k-launch-label"><span>Recent</span></div>
    ${inbox.recent.length ? inbox.recent.map(i => row(i, true)).join("") : `<p class="k-muted">No recent items.</p>`}
    ${door(`<small>${esc(inbox.inboxCount)} item${inbox.inboxCount === 1 ? "" : "s"}</small>`)}`;
}
const number = value => typeof value === "number" && Number.isFinite(value);
const reset = iso => iso && Number.isFinite(Date.parse(iso)) ? `resets in ${resetsIn(iso)}` : "";
export function accountMeters(limits = {}) {
    const c = limits.claude || {}, g = limits.codex || {}, e = limits.elevenlabs || {};
    const heat = value => `color-mix(in oklab, var(--k-text), var(--k-bad) ${Math.round(Math.max(0, Math.min(1, (value - 60) / 40)) * 100)}%)`;
    const meter = (icon, name, value, sub) => `<a class="k-meter" href="/usage" aria-label="${esc(name)} usage${number(value) ? `, ${Math.round(value)}% used` : ", unavailable"}"><span>${ICONS[icon]}${name}</span><b>${number(value) ? `${Math.round(value)}<small>%</small>` : "–"}</b>${number(value) ? `<span class="k-bar"><i style="width:${Math.max(0, Math.min(100, value))}%;--c:${heat(value)}"></i></span>` : ""}<small>${esc(sub || (number(value) ? "" : "Unavailable"))}</small></a>`;
    const claudeSub = c.stale && c.lastReadAt ? `last read ${ago(c.lastReadAt)}` : [number(c.session) ? `5-hour ${Math.round(c.session)}%` : "", reset(c.weeklyResetsAt)].filter(Boolean).join(" · ");
    const credits = number(e.creditsLeft) ? `${fmtCompact(e.creditsLeft)} credits left` : "";
    return `<div class="k-acct-meters">${meter("claude", "Claude", c.weekly, claudeSub)}${meter("openai", "ChatGPT", g.weekly, reset(g.weeklyResetsAt))}${meter("eleven", "ElevenLabs", e.usedPercent, [credits, reset(e.resetsAt)].filter(Boolean).join(" · "))}</div>`;
}
const content = () => `<div class="k-panel-head"><a class="k-acct-head" href="/me"><span class="k-avatar" aria-hidden="true">K</span><span><b>Kaush</b><small>Account overview</small></span></a><button class="k-icon-btn k-panel-phone-close" type="button" data-account-close aria-label="Close Account and Inbox">${ICONS.close}</button></div>
  <hr class="k-panel-sep"><section data-account-inbox aria-label="Inbox"><div class="k-section" role="status" aria-label="Loading Inbox"><span class="k-skeleton w40"></span><span class="k-skeleton"></span><span class="k-skeleton w60"></span></div>${door()}</section>
  <hr class="k-panel-sep"><div class="k-launch-label"><span>Usage</span></div><section data-account-meters aria-label="Usage"><div class="k-acct-meters" role="status" aria-label="Loading usage">${Array.from({ length: 3 }, () => '<div><span class="k-skeleton w60"></span><span class="k-skeleton lg"></span></div>').join('')}</div></section>
  <div class="k-acct-links"><a class="k-acct-link" href="/usage">${appIcon("usage", { size: "sm" })}<span>Full usage</span></a><a class="k-acct-link" href="/jane/settings"><span class="k-appicon sm" aria-hidden="true">${ICONS.settings}</span><span>Settings</span></a></div>`;
export function wireAccount(root) {
    const buttons = [...root.querySelectorAll("[data-account]")];
    let alive = true, panel = null, inbox = null, pending = null;
    const replace = (selector, html) => {
        if (!panel)
            return;
        const el = panel.el.querySelector(selector), focused = el.contains(document.activeElement) ? linkHref(document.activeElement) : null;
        const top = panel.el.scrollTop;
        el.innerHTML = html;
        if (focused)
            [...el.querySelectorAll("a")].find(a => linkHref(a) === focused)?.focus({ preventScroll: true });
        panel.el.scrollTop = top;
    };
    const refresh = () => {
        if (pending || !alive)
            return pending;
        pending = api("GET", "/api/inbox").then(data => {
            if (!alive)
                return;
            inbox = data;
            for (const button of buttons) {
                const n = data.needsYouCount;
                button.querySelector(".k-count").textContent = n ? (n > 99 ? "99+" : String(n)) : "";
                button.setAttribute("aria-label", n ? `Account and Inbox, ${n} need${n === 1 ? "s" : ""} you` : "Account and Inbox");
            }
            replace("[data-account-inbox]", accountInbox(data));
        }).catch(() => {
            if (alive)
                replace("[data-account-inbox]", `<p class="k-notice stale" role="status"><span>Inbox couldn’t refresh. Open Inbox to try again.</span></p>${inbox ? accountInbox(inbox) : door()}`);
        }).finally(() => { pending = null; });
        return pending;
    };
    const usage = async (opened) => {
        try {
            const limits = await api("GET", "/api/usage/limits");
            if (alive && panel === opened)
                replace("[data-account-meters]", accountMeters(limits));
        }
        catch {
            if (alive && panel === opened)
                replace("[data-account-meters]", `<p class="k-notice stale" role="status"><span>Usage couldn’t refresh. Open Full usage to try again.</span></p>`);
        }
    };
    const click = event => {
        const button = event.target.closest("[data-account]");
        if (!button || !root.contains(button))
            return;
        if (panel)
            return panel.close();
        const opened = cornerPanel(button, { label: "Account and Inbox", className: "k-acct", width: "400px", html: content(), onClose: () => { panel = null; } });
        panel = opened;
        if (inbox)
            replace("[data-account-inbox]", accountInbox(inbox));
        opened.el.addEventListener("click", e => {
            if (e.target.closest("[data-account-close]"))
                return opened.close();
            const link = e.target.closest("a[href],a[data-href]");
            if (!link || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
                return;
            e.preventDefault();
            opened.close(linkHref(link));
        });
        opened.el.addEventListener("keydown", e => {
            if (e.key !== "Tab")
                return;
            const links = [...opened.el.querySelectorAll("a[href],a[data-href],button:not([disabled])")];
            if (e.shiftKey && (document.activeElement === links[0] || document.activeElement === opened.el)) {
                e.preventDefault();
                links.at(-1)?.focus();
            }
            else if (!e.shiftKey && document.activeElement === links.at(-1)) {
                e.preventDefault();
                links[0]?.focus();
            }
        });
        refresh();
        usage(opened);
    };
    const visible = () => { if (!document.hidden) {
        refresh();
        if (panel)
            usage(panel);
    } };
    const off = [live.on("open", visible), onRoute(() => panel?.destroy())];
    root.addEventListener("click", click);
    const timer = liveRefresh(visible, ['/api/inbox', '/api/usage/limits']);
    refresh();
    return () => { alive = false; panel?.destroy(); root.removeEventListener("click", click); timer?.(); off.forEach(f => f()); };
}
