"use client";

import { startTransition, useEffect, useEffectEvent, useLayoutEffect, useOptimistic, useRef, useState, useSyncExternalStore } from "react";
import { HomeMark } from "@/components/HomeMark";
import { AuthCard, AuthFrame, type AuthState } from "@/components/auth/AuthCard";
import { Icon } from "@/components/console/icons";
import { Badge, Button, ConfirmButton, cx, Status } from "@/components/console/ui";
import { articles } from "@/content/article-copy.mjs";
import {
  explain, logout, readAdminLocks, readLocks, request, saveLocks, send, sessionEnded, signIn, SignedOut, unreachable, verifySession, type Device, type Lock, type LockChanges, type RouteLocks, type SessionInfo,
} from "@/lib/site-auth";
import { siteApi, type WorldContent } from "@/lib/world-data";
import { Access } from "./Access";
import { ArticleEditor } from "./ArticleEditor";
import { dateTime, routeKey } from "./format";
import { GameEditor } from "./GameEditor";
import { bringIntoView } from "./Order";
import { Overview, runs, type Publish } from "./Overview";
import { Pages, type Place } from "./Pages";
import { pageCommands, Palette, shortcut, type Command } from "./Palette";
import { RackEditor } from "./RackEditor";
import { Shortcuts } from "./Shortcuts";

const views = {
  overview: { title: "Overview", icon: "overview" },
  pages: { title: "Pages", icon: "route" },
  access: { title: "Access & Passkeys", icon: "key" },
  articles: { title: "Articles", icon: "article" },
  games: { title: "World Games", icon: "games", group: "World & Media" },
  rack: { title: "CD Rack", icon: "disc" },
} as const;
type View = keyof typeof views;

export type Session = { auth: SessionInfo; content: WorldContent; devices: Device[]; locks: RouteLocks };
export type Actions = {
  /** Reports what the task returns, or why it failed. Resolves to whether it worked. */
  run(task: () => Promise<string | void>, source?: "worker" | "local"): Promise<boolean>;
  update(patch: (current: Session) => Partial<Session>): void;
  /** Saves one content record. `null` goes back to the copy in the repository. */
  save(key: string, data: unknown, apply: (content: WorldContent) => WorldContent): Promise<boolean>;
  signOut(): void;
};
export type Health = { online: boolean; ms?: number };
type Toast = { text: string; failed: boolean };

const TOAST_MS = 5000;

function subscribe(change: () => void) {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
}

const visit = (hash: string) => { location.hash = hash; };

/** `#pages/fuhdev` is a workspace, and something in it to point at. */
function useHash(): [View, string | undefined] {
  const [view, target] = useSyncExternalStore(subscribe, () => location.hash.slice(1), () => "").split("/");
  return [Object.hasOwn(views, view) ? view as View : "overview", target];
}

function merge(routes: Record<string, Lock>, changes: LockChanges) {
  return { ...routes, ...Object.fromEntries(Object.entries(changes).map(([route, change]) => [route, { ...routes[route], ...change }])) };
}

/** Shows what a link points at: the page's row, the article, or the field that names a new passkey. */
function reveal(view: View, target?: string) {
  if (!target) return;
  if (view === "articles") return bringIntoView(document.getElementById("article")!);
  const found = document.getElementById(`${view}/${target}`);
  found?.scrollIntoView({ block: "center" });
  found?.focus({ preventScroll: true });
}

async function load(auth: SessionInfo): Promise<Session> {
  const [content, { passkeys }, locks] = await Promise.all([
    request("/admin/content"), request("/admin/passkeys"), readAdminLocks(),
  ]);
  return { auth, content, devices: passkeys, locks };
}

/** Apply each record only if it hasn't been written since this read started. */
function refreshed(before: Session, current: Session, fresh: Session): Partial<Session> {
  const { content } = current;
  const copies = { ...fresh.content.articles };
  for (const slug of Object.keys({ ...before.content.articles, ...content.articles })) {
    if (content.articles[slug] === before.content.articles[slug]) continue;
    if (content.articles[slug]) copies[slug] = content.articles[slug];
    else delete copies[slug];
  }
  return {
    devices: current.devices === before.devices ? fresh.devices : current.devices,
    locks: current.locks === before.locks ? fresh.locks : current.locks,
    content: {
      updatedAt: content === before.content ? fresh.content.updatedAt : content.updatedAt,
      games: content.games === before.content.games ? fresh.content.games : content.games,
      playlistsConfig: content.playlistsConfig === before.content.playlistsConfig ? fresh.content.playlistsConfig : content.playlistsConfig,
      articles: copies,
    },
  };
}

async function resume(): Promise<Session | AuthState> {
  try {
    const { hasPasskeys, adminOrigin } = await readLocks();
    if (adminOrigin) {
      location.replace(adminOrigin + "/admin/" + location.hash);
      return "checking";
    }
    const auth = await verifySession().catch(error => {
      if (!(error instanceof SignedOut)) throw error;
    });
    return auth ? await load(auth) : { hasPasskeys };
  } catch {
    return "offline";
  }
}

export function Studio() {
  const [auth, setAuth] = useState<AuthState>("checking");
  const [session, setSession] = useState<Session>();
  const [health, setHealth] = useState<Health>({ online: true });
  const [toast, setToast] = useState<Toast>();

  useEffect(() => {
    if (!siteApi || session || auth !== "checking") return;
    let active = true;
    resume().then(result => {
      if (!active) return;
      if (typeof result === "object" && "auth" in result) setSession(result);
      else setAuth(result);
    });
    return () => { active = false; };
  }, [auth, session]);

  useEffect(() => {
    if (!toast || toast.failed) return;
    const timer = setTimeout(() => setToast(undefined), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  function signOut() {
    sessionEnded();
    setSession(undefined);
    setAuth("checking");
    setToast(undefined);
  }

  async function run(task: () => Promise<string | void>, source = "worker") {
    try {
      const text = await task();
      if (!text) return false;
      setToast({ text, failed: false });
      if (source === "worker") setHealth(current => current.online ? current : { online: true });
      return true;
    } catch (error) {
      if (error instanceof SignedOut) signOut();
      if (source === "worker" && unreachable(error)) setHealth({ online: false });
      setToast({ text: explain(error), failed: true });
      return false;
    }
  }

  function update(patch: (current: Session) => Partial<Session>) {
    setSession(current => current && current.auth === session?.auth ? { ...current, ...patch(current) } : current);
  }

  const actions: Actions = {
    run, update, signOut,
    save: (key, data, apply) => run(async () => {
      const { updatedAt } = await send("/admin/" + key, data, "PUT");
      update(({ content }) => ({ content: { ...apply(content), updatedAt } }));
      return "Saved. Live within a minute.";
    }),
  };

  return <>
    {!siteApi ? <AuthFrame path="/admin" title="Site Console" tone="off" status="Not connected"
      note="This build has no Worker. Set NEXT_PUBLIC_SITE_ADMIN_API_URL and rebuild." />
      : !session ? <AuthCard path="/admin" title="Site Console" note="Locks, passkeys and content for kaushrajesh.com."
        state={auth} verb="Sign in" retry={() => setAuth("checking")}
        signIn={async secret => setSession(await load(await signIn(secret)))} />
      : <Console session={session} actions={actions} health={health} check={setHealth} />}
    <div className="toast" role="status">{toast && <div data-failed={toast.failed || undefined}>
      <Status tone={toast.failed ? "red" : "green"}>{toast.text}</Status>
      <Button square variant="ghost" aria-label="Dismiss" onClick={() => setToast(undefined)}><Icon name="close" /></Button>
    </div>}</div>
  </>;
}

/** What to send along when something is wrong. It names no passkey and holds no credential. */
function diagnostics({ auth, content, devices, locks }: Session, health: Health, view: View, drafts: string[]) {
  const all = Object.values(locks.routes);
  return [
    "Site Console diagnostics, " + new Date().toISOString(),
    `Section: ${view}`,
    `Worker: ${health.online ? "connected" : "offline"}${health.ms === undefined ? "" : `, ${health.ms} ms`}`,
    `Session: ${auth.method}, until ${auth.expiresAt}`,
    `Locks: ${all.filter(lock => lock.locked).length} of ${all.length}, saved ${locks.updatedAt ?? "never"}`,
    `Passkeys: ${devices.length}`,
    `Article overrides: ${Object.keys(content.articles).length}, content saved ${content.updatedAt ?? "never"}`,
    `Unsaved: ${drafts.join(", ") || "none"}`,
    `Viewport: ${innerWidth}x${innerHeight} @${devicePixelRatio}x`,
    `Browser: ${navigator.userAgent}`,
  ].join("\n");
}

/** What is saved on the site, to keep a copy of. It is picked by name, so nothing about passkeys or the session can come along. */
function snapshot({ content, locks }: Session) {
  return {
    exportedAt: new Date().toISOString(),
    locks: { updatedAt: locks.updatedAt, routes: locks.routes },
    content: { updatedAt: content.updatedAt, articles: content.articles, games: content.games, rack: content.playlistsConfig },
  };
}

function download(name: string, text: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  link.download = name;
  link.click();
  // Safari reads the file after the click.
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

function Console({ session, actions, health, check }: { session: Session; actions: Actions; health: Health; check(health: Health): void }) {
  const [view, target] = useHash();
  const { auth, content, devices, locks } = session;
  const [routes, preview] = useOptimistic(locks.routes, merge);
  const [published, setPublished] = useState<Publish>();
  /** The one dialog that is up. */
  const [opened, open] = useState<"palette" | "shortcuts">();
  const dialog = useRef<HTMLDialogElement>(null);
  // A dialog reports that it closed a moment later, when the other one may be up.
  const closed = (which: typeof opened) => () => open(current => current === which ? undefined : current);
  /** The workspaces that hold a draft. */
  const [drafts, setDrafts] = useState<Partial<Record<View, boolean>>>({});
  const unsaved = Object.values(drafts).some(Boolean);
  const mark = (id: View) => (dirty: boolean) => setDrafts(current => ({ ...current, [id]: dirty }));
  // The article stays picked while another workspace is up.
  const [article, pickArticle] = useState(Object.keys(articles)[0]);
  if (view === "articles" && target && Object.hasOwn(articles, target) && target !== article) pickArticle(target);
  const page = view === "pages" && Object.keys(routes).some(route => routeKey(route) === target) ? target : undefined;

  const place: Place = (changes, message) => new Promise(done => startTransition(async () => {
    preview(changes);
    done(await actions.run(async () => {
      const saved = await saveLocks(changes);
      actions.update(current => ({ locks: { ...saved, routes: { ...current.locks.routes, ...saved.routes } } }));
      return message;
    }));
  }));

  async function publish() {
    const sent = await actions.run(async () => {
      const { configured } = await send("/admin/publish");
      setPublished(configured ? { tone: "green", text: "Build requested " + dateTime(new Date().toISOString()) }
        : { tone: "amber", text: "The Worker has no GITHUB_PUBLISH_TOKEN, so nothing was built" });
      return configured ? "Site build requested." : "Publishing is not configured. Saved changes are still live.";
    });
    if (!sent) setPublished({ tone: "red", text: "The last request failed" });
  }

  /** Reads everything again. A workspace with a draft keeps it, and so does anything that changed while this was out. */
  const latestRefresh = useRef(0);
  const refresh = () => actions.run(async () => {
    const attempt = ++latestRefresh.current;
    const fresh = await load(auth).catch(error => {
      if (attempt === latestRefresh.current) throw error;
    });
    if (!fresh || attempt !== latestRefresh.current) return;
    actions.update(current => refreshed(session, current, fresh));
    return "Console data refreshed.";
  });

  const copyDiagnostics = () => actions.run(async () => {
    const text = diagnostics(session, health, view, Object.keys(drafts).filter(id => drafts[id as View]));
    try { await navigator.clipboard.writeText(text); }
    catch { throw new Error("The browser didn’t allow the copy."); }
    return "Diagnostics copied.";
  }, "local");

  const exportSnapshot = () => actions.run(async () => {
    const data = snapshot(session);
    download(`kaush-site-console-snapshot-${data.exportedAt.slice(0, 10)}.json`, JSON.stringify(data, null, 2));
    return "Snapshot exported.";
  }, "local");

  const leave = () => actions.run(async () => {
    await logout();
    actions.signOut();
    return "Signed out.";
  });
  const dropping = unsaved ? "Drop drafts and sign out" : undefined;

  function go(hash: string) {
    if (location.hash === "#" + hash) reveal(view, target);
    else visit(hash);
  }

  const commands: Command[] = [
    ...Object.entries(views).map(([id, { title, icon }]): Command => ({ group: "Go to", icon, label: title, run: () => go(id) })),
    { group: "Do", icon: "power", label: "Trigger Site Publish", words: "build deploy", run: () => void publish() },
    { group: "Do", icon: "key", label: "Register a passkey", words: "face id touch id", run: () => go("access/register") },
    { group: "Do", icon: "restart", label: "Refresh console data", words: "reload sync locks passkeys", run: () => void refresh() },
    { group: "Do", icon: "copy", label: "Copy diagnostics", words: "debug status worker report", run: () => void copyDiagnostics() },
    { group: "Do", icon: "storage", label: "Export snapshot", words: "backup download json", run: () => void exportSnapshot() },
    { group: "Do", icon: "keyboard", label: "Show keyboard shortcuts", hint: "?", words: "keys hotkeys help", run: () => open("shortcuts") },
    { group: "Do", icon: "lock", label: "Sign out", words: "log out logout session", confirm: dropping, run: () => void leave() },
    { group: "Open", icon: "out", label: "Open kslop", hint: "/kslop/", words: "games storefront", run: () => { window.open("https://kaushrajesh.com/kslop/", "_blank", "noopener"); } },
    { group: "Open", icon: "out", label: "Open build history", hint: "GitHub", words: "publish deploy actions", run: () => { window.open(runs, "_blank", "noopener"); } },
    ...pageCommands(routes, go, place),
    ...devices.map(({ id, label }): Command => ({ group: "Go to", icon: "key", label, quiet: true,
      hint: devices.some(other => other.id !== id && other.label === label) ? "Passkey " + id.slice(0, 8) : "Passkey",
      words: `passkey access device ${id.slice(0, 8)} ${id === auth.credentialId ? "this session" : ""}`, run: () => go("access/" + id) })),
  ];

  const ping = useEffectEvent(async () => {
    const start = performance.now();
    try {
      await request("/locks");
      check({ online: true, ms: Math.round(performance.now() - start) });
    } catch {
      check({ online: false });
    }
  });
  useEffect(() => {
    void ping();
    const events = new AbortController();
    const { signal } = events;
    window.addEventListener("online", () => ping(), { signal });
    window.addEventListener("offline", () => ping(), { signal });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) void ping(); }, { signal });
    return () => events.abort();
  }, []);

  useLayoutEffect(() => { dialog.current?.close(); }, [view, target]);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    // Nothing has the focus, or what had it left with its workspace, so the new one's title takes it.
    const held = document.activeElement;
    if (held === document.body || !held?.getClientRects().length) document.querySelector<HTMLElement>(".pane:not([hidden]) h1")!.focus();
  }, [view]);
  useEffect(() => { reveal(view, target); }, [view, target]);

  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.altKey) return;
    if (!event.metaKey && !event.ctrlKey) {
      const typing = (event.target as Element).closest("input, textarea, select, [contenteditable]");
      if (event.key === "?" && !typing && !dialog.current) open("shortcuts");
      return;
    }
    if (event.shiftKey) return;
    const key = event.key.toLowerCase();
    if (key === "k") {
      event.preventDefault();
      dialog.current?.close();
      if (opened !== "palette") open("palette");
    } else if (key === "s") {
      // Never the browser's own "save page", whether or not there is anything to save.
      event.preventDefault();
      if (!dialog.current) document.querySelector<HTMLElement>(".pane:not([hidden]) [data-save]")?.click();
    }
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => press(event);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const pane = { view, search: () => open("palette") };
  // Overview says when all is well. Everywhere else only needs to know when it isn't.
  const offline = !health.online && <Status tone="red">Offline</Status>;
  return <div className="console">
    <div className="topbar">
      <Button square variant="ghost" aria-label="Menu" popoverTarget="console-nav"><Icon name="menu" /></Button>
      <strong>Site Console</strong>
      {offline}
      <Button square variant="ghost" aria-label="Go to or do" onClick={() => open("palette")}><Icon name="search" /></Button>
    </div>
    <aside id="console-nav" popover="auto">
      <HomeMark className="brand"><span>Site Console<small>kaushrajesh.com</small></span></HomeMark>
      <nav aria-label="Console">
        {Object.entries(views).map(([id, item]) => <div key={id}>
          {"group" in item && <small>{item.group}</small>}
          <a href={"#" + id} aria-current={view === id ? "page" : undefined}
            onClick={() => document.getElementById("console-nav")!.hidePopover()}>
            <Icon name={item.icon} />{item.title}
            {id === "access" && !devices.length && <i className="todo" title="No passkey yet" />}
            {drafts[id as View] && <i className="todo" title="Unsaved changes" />}
          </a>
        </div>)}
      </nav>
      <div className="account">
        {offline}
        <p>{auth.method === "passkey" ? "Signed in with a passkey" : "Signed in with the passphrase"}</p>
        {dropping ? <ConfirmButton variant={undefined} confirm={dropping} action={leave}>Sign out</ConfirmButton>
          : <Button action={leave}>Sign out</Button>}
      </div>
    </aside>
    <main>
      {/* All six stay mounted, so moving around never drops an unsaved draft. */}
      <Pane id="overview" {...pane} note="What is live on kaushrajesh.com right now.">
        <Overview session={session} routes={routes} actions={actions} health={health} publish={publish} published={published} exportSnapshot={exportSnapshot} />
      </Pane>
      <Pane id="pages" {...pane} note="Where each page is listed, and which ones are locked or only pictures. A change is live at once.">
        <Pages routes={routes} place={place} target={page} />
      </Pane>
      <Pane id="access" {...pane} note="Who can sign in, and from which devices.">
        <Access session={session} actions={actions} target={view === "access" && devices.some(({ id }) => id === target) ? target : undefined} />
      </Pane>
      <Pane id="articles" {...pane} note="Saved text replaces the repository copy on the live site.">
        <ArticleEditor slug={article} saved={content.articles} routes={routes} place={place} actions={actions} mark={mark("articles")} />
      </Pane>
      <Pane id="games" {...pane} note="The games wall in World.">
        <GameEditor initial={content.games} actions={actions} mark={mark("games")} />
      </Pane>
      <Pane id="rack" {...pane} note="Public Spotify playlists on the listening table.">
        <RackEditor initial={content.playlistsConfig} actions={actions} mark={mark("rack")} />
      </Pane>
    </main>
    {opened === "palette" && <Palette ref={dialog} commands={commands} onClose={closed("palette")} />}
    {opened === "shortcuts" && <Shortcuts ref={dialog} onClose={closed("shortcuts")} />}
  </div>;
}

function Pane({ id, view, note, search, children }: { id: View; view: View; note: string; search(): void; children: React.ReactNode }) {
  return <section className={cx("pane", id)} hidden={view !== id}>
    <div className="heading">
      <div><h1 tabIndex={-1}>{views[id].title}</h1><p>{note}</p></div>
      <button type="button" className="search" onClick={search}><Icon name="search" />Go to or do<Badge>{shortcut("K")}</Badge></button>
    </div>
    {children}
  </section>;
}
