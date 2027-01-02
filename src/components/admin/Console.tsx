"use client";

import { startTransition, useEffect, useEffectEvent, useLayoutEffect, useOptimistic, useRef, useState, useSyncExternalStore } from "react";
import { HomeMark } from "@/components/HomeMark";
import { Icon } from "@/components/console/icons";
import { ConfirmButton } from "@/components/console/ConfirmButton";
import { Badge, Button, cx, Status } from "@/components/console/ui";
import { articles } from "@/content/article-copy.mjs";
import {
  explain, logout, request, saveLocks, send, sessionEnded, SignedOut, unreachable, type ListOrder, type LockChanges, type RouteLocks,
} from "@/lib/site-auth";
import { valid } from "../../../workers/site-admin/src/validation.mjs";
import { Access, deviceList } from "./Access";
import { ArticleEditor, revealArticle } from "./ArticleEditor";
import { dateTime, routeKey, snapshotText, timestamp } from "./format";
import { GameEditor } from "./GameEditor";
import { Overview, runs, type Publish } from "./Overview";
import { Pages, type Place } from "./Pages";
import { pageCommands, Palette, shortcut, type Command } from "./Palette";
import { RackEditor } from "./RackEditor";
import { Shortcuts } from "./Shortcuts";
import { load, type Actions, type Health, type Session, type Toast } from "./Studio";

const views = {
  overview: { title: "Overview", icon: "overview" },
  pages: { title: "Pages", icon: "route" },
  access: { title: "Access & Passkeys", icon: "key" },
  articles: { title: "Articles", icon: "article" },
  games: { title: "World Games", icon: "games", group: "World & Media" },
  rack: { title: "CD Rack", icon: "disc" },
} as const;
type View = keyof typeof views;

function subscribe(change: () => void) {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
}

const visit = (hash: string) => { location.hash = hash; };

/** `#pages/fuhdev` is a workspace, and something in it to point at. */
function useHash(): [View, string | undefined] {
  const [view, target] = useSyncExternalStore(subscribe, () => location.hash.slice(1), () => "").split("/");
  if (view === "articles" && target && !Object.hasOwn(articles, target)) return [view, undefined];
  return [Object.hasOwn(views, view) ? view as View : "overview", target];
}

function merge(locks: RouteLocks, [changes, order]: [LockChanges, Partial<ListOrder>?]) {
  const changed = Object.entries(changes).map(([route, change]) => [route, { ...locks.routes[route], ...change }]);
  return { ...locks, routes: { ...locks.routes, ...Object.fromEntries(changed) }, order: { ...locks.order, ...order } };
}

/** Shows what a link points at: the page's row, the article, or the field that names a new passkey. */
function reveal(view: View, target?: string) {
  if (!target) return;
  if (view === "articles") return revealArticle();
  const found = document.getElementById(`${view}/${target}`);
  found?.scrollIntoView({ block: "center" });
  found?.focus({ preventScroll: true });
}

export function workspace(auth: Session["auth"], content: Session["content"], devices: Parameters<typeof deviceList>[0], locks: RouteLocks): Session {
  if (!valid("games", content.games) || !valid("playlists", content.playlistsConfig)
    || content.updatedAt !== null && !timestamp(content.updatedAt)
    || !Object.entries(content.articles).every(([slug, copy]) => valid("articles/" + slug, copy))) throw new Error("Request failed.");
  return { auth, content, devices: deviceList(devices), locks };
}

/** Apply each record only if it hasn't been written since this read started. */
function refreshed(before: Session, current: Session, fresh: Session, written: Set<string>): Partial<Session> {
  const { content } = current;
  const copies = { ...fresh.content.articles };
  for (const slug of written) {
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

/** Arrows, Home and End move between the menu's links, as they do in the palette. */
function step(event: React.KeyboardEvent<HTMLElement>) {
  if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const links = [...event.currentTarget.querySelectorAll("a")];
  const at = links.findIndex(link => link === event.target);
  const steps: Record<string, number> = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: -1 };
  if (!(event.key in steps)) return;
  event.preventDefault();
  links.at(steps[event.key] % links.length)!.focus();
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
export function snapshot({ content, locks }: Session) {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    locks: { updatedAt: locks.updatedAt, routes: locks.routes, order: locks.order },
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

export default function Console({ initial, projects, end, report }: {
  initial: Session; projects: string[]; end(expired: boolean): void; report: React.Dispatch<React.SetStateAction<Toast | undefined>>;
}) {
  const [session, setSession] = useState(initial);
  const [health, check] = useState<Health>({ online: true });
  const active = useRef<Session["auth"] | null>(null);
  const { auth } = session;
  const dialog = useRef<HTMLDialogElement>(null);
  if (initial.auth !== auth) setSession(initial);
  useLayoutEffect(() => {
    active.current = auth;
    return () => { active.current = null; };
  }, [auth]);

  function signOut() {
    if (active.current !== auth) return;
    sessionEnded();
    end(false);
  }

  const run: Actions["run"] = async (task, source = "worker") => {
    try {
      const text = await task();
      if (!text || active.current !== auth) return false;
      report({ text, failed: false });
      if (source === "worker") check(current => current.online ? current : { online: true });
      return true;
    } catch (error) {
      if (active.current !== auth) return false;
      if (error instanceof SignedOut) {
        dialog.current?.close();
        end(true);
      }
      if (source === "worker" && unreachable(error)) check({ online: false });
      report({ text: explain(error), failed: true });
      return false;
    }
  };
  const update: Actions["update"] = patch => {
    setSession(current => current.auth === auth ? { ...current, ...patch(current) } : current);
  };
  // Track writes even if an article was saved and then reset to its original state.
  const latestRefresh = useRef<Set<string> | null>(null);
  async function reread() {
    const written = latestRefresh.current = new Set<string>();
    const loaded = await load(auth).catch(error => {
      if (written === latestRefresh.current) throw error;
    });
    if (!loaded || written !== latestRefresh.current || active.current !== auth) return;
    const fresh = loaded.data;
    latestRefresh.current = null;
    update(current => refreshed(session, current, fresh, written));
    if (!health.online) check({ ...health, online: true });
    return fresh;
  }
  const write: Actions["write"] = async (key, data, apply) => {
    const result = await send("/admin/" + key, data, "PUT");
    if (!timestamp(result?.updatedAt)) throw new Error("Request failed.");
    if (key.startsWith("articles/")) latestRefresh.current?.add(key.slice("articles/".length));
    update(({ content }) => ({ content: { ...apply(content), updatedAt: result.updatedAt } }));
  };
  const actions: Actions = {
    run, update, signOut, write,
    notify(text) {
      if (active.current === auth) report(current => current?.failed ? current : { text, failed: false });
    },
    save: (...args) => run(async () => {
      await write(...args);
      return "Saved. Live within a minute.";
    }),
  };
  return <Workspace {...{ session, projects, actions, health, check, reread, dialog }} />;
}

function Workspace({ session, projects, actions, health, check, reread, dialog }: {
  session: Session; projects: string[]; actions: Actions; health: Health; check(health: Health): void;
  reread(): Promise<Session | undefined>; dialog: React.RefObject<HTMLDialogElement | null>;
}) {
  const [view, target] = useHash();
  const { auth, content, devices, locks } = session;
  const [{ routes, order }, preview] = useOptimistic(locks, merge);
  const [published, setPublished] = useState<Publish>();
  /** The one dialog that is up. */
  const [opened, open] = useState<"palette" | "shortcuts" | "import">();
  const [importer, setImporter] = useState<typeof import("./BackupImport")>();
  // A dialog reports that it closed a moment later, when the other one may be up.
  const closed = (which: typeof opened) => () => open(current => current === which ? undefined : current);
  /** The workspaces that hold a draft. */
  const [drafts, setDrafts] = useState<Partial<Record<View, boolean>>>({});
  const unsaved = Object.values(drafts).some(Boolean);
  const mark = (id: View) => (dirty: boolean) => setDrafts(current => Boolean(current[id]) === dirty ? current : { ...current, [id]: dirty });
  // The article stays picked while another workspace is up.
  const [article, pickArticle] = useState(Object.keys(articles)[0]);
  if (view === "articles" && target && target !== article) pickArticle(target);
  const page = view === "pages" && Object.keys(routes).some(route => routeKey(route) === target) ? target : undefined;

  async function keepLocks(...args: Parameters<typeof saveLocks>) {
    const saved = await saveLocks(...args);
    actions.update(current => ({ locks: { ...saved, routes: { ...current.locks.routes, ...saved.routes } } }));
  }

  const place: Place = (changes, message, order) => new Promise(done => startTransition(async () => {
    preview([changes, order]);
    done(await actions.run(async () => {
      await keepLocks(changes, order);
      return message;
    }));
  }));

  async function publish() {
    const sent = await actions.run(async () => {
      const { configured } = await send("/admin/publish");
      if (typeof configured !== "boolean") throw new Error("Request failed.");
      setPublished(configured ? { tone: "green", text: "Build requested " + dateTime(new Date().toISOString()) }
        : { tone: "amber", text: "The Worker has no GITHUB_PUBLISH_TOKEN, so nothing was built" });
      return configured ? "Site build requested." : "Publishing is not configured. Saved changes are still live.";
    });
    if (!sent) setPublished({ tone: "red", text: "The last request failed" });
  }

  const refresh = () => actions.run(async () => await reread() && "Console data refreshed.");

  const copyDiagnostics = () => actions.run(async () => {
    const text = diagnostics(session, health, view, Object.keys(drafts).filter(id => drafts[id as View]));
    try { await navigator.clipboard.writeText(text); }
    catch { throw new Error("The browser didn’t allow the copy."); }
    return "Diagnostics copied.";
  }, "local");

  const exportSnapshot = () => actions.run(async () => {
    const data = snapshot(session);
    download(`kaush-site-console-snapshot-${data.exportedAt.slice(0, 10)}.json`, snapshotText(data));
    return "Snapshot exported.";
  }, "local");

  /** The dialog and its checks are only fetched when they are asked for. */
  const importBackup = () => actions.run(async () => {
    open("import");
    try { setImporter(await import("./BackupImport")); }
    catch {
      closed("import")();
      throw new Error("Couldn’t load the import. Check your connection and try again.");
    }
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

  const commands: Command[] = opened === "palette" ? [
    ...Object.entries(views).map(([id, { title, icon }]): Command => ({ group: "Go to", icon, label: title,
      ...drafts[id as View] && { hint: "Unsaved", words: "unsaved changes draft" }, run: () => go(id) })),
    { group: "Do", icon: "power", label: "Trigger Site Publish", words: "build deploy", run: () => void publish() },
    { group: "Do", icon: "key", label: "Register a passkey", words: "face id touch id", run: () => go("access/register") },
    { group: "Do", icon: "restart", label: "Refresh console data", words: "reload sync locks passkeys", run: () => void refresh() },
    { group: "Do", icon: "route", label: "Reorder Landing and Work", words: "order sort move projects list default", run: () => go("pages/order") },
    { group: "Do", icon: "copy", label: "Copy diagnostics", words: "debug status worker report", run: () => void copyDiagnostics() },
    { group: "Do", icon: "storage", label: "Export snapshot", words: "backup download json", run: () => void exportSnapshot() },
    { group: "Do", icon: "storage", label: "Import backup…", words: "restore snapshot upload json", run: () => void importBackup() },
    { group: "Do", icon: "keyboard", label: "Show keyboard shortcuts", hint: "?", words: "keys hotkeys help", run: () => open("shortcuts") },
    { group: "Do", icon: "lock", label: "Sign out", words: "log out logout session", confirm: dropping, run: () => void leave() },
    { group: "Open", icon: "out", label: "Open kslop", hint: "/kslop/", words: "games storefront", run: () => { window.open("https://kaushrajesh.com/kslop/", "_blank", "noopener"); } },
    { group: "Open", icon: "out", label: "Open build history", hint: "GitHub", words: "publish deploy actions", run: () => { window.open(runs, "_blank", "noopener"); } },
    ...pageCommands(routes, content.articles, go, place),
    ...devices.map(({ id, label }): Command => ({ group: "Go to", icon: "key", label, quiet: true,
      hint: devices.some(other => other.id !== id && other.label === label) ? "Passkey " + id.slice(0, 8) : "Passkey",
      words: `passkey access device ${id.slice(0, 8)} ${id === auth.credentialId ? "this session" : ""}`, run: () => go("access/" + id) })),
  ] : [];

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

  useLayoutEffect(() => {
    if (dialog.current) dialog.current.requestClose();
    else open(undefined);
  }, [view, target, dialog]);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    // Nothing has the focus, or what had it left with its workspace, so the new one's title takes it.
    const held = document.activeElement;
    if (held === document.body || !held?.getClientRects().length) document.querySelector<HTMLElement>(".pane:not([hidden]) h1")!.focus();
  }, [view]);
  useEffect(() => { reveal(view, target); }, [view, target]);

  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.altKey || event.isComposing) return;
    if (!event.metaKey && !event.ctrlKey) {
      if (event.key === "?" && !event.repeat && !dialog.current &&
        !(event.target as Element).closest("input, textarea, select, [contenteditable]")) open("shortcuts");
      return;
    }
    if (event.shiftKey) return;
    const key = event.key.toLowerCase();
    if (key === "k") {
      event.preventDefault();
      if (event.repeat) return;
      dialog.current?.requestClose();
      if (!dialog.current?.open && opened !== "palette") open("palette");
    } else if (key === "s") {
      // Never the browser's own "save page", whether or not there is anything to save.
      event.preventDefault();
      if (!event.repeat && !dialog.current) document.querySelector<HTMLElement>(".pane:not([hidden]) [data-save]")?.click();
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
      <nav aria-label="Console" onKeyDown={step}>
        {Object.entries(views).map(([id, item]) => <div key={id}>
          {"group" in item && <small>{item.group}</small>}
          <a href={"#" + id} aria-current={view === id ? "page" : undefined}
            onClick={() => document.getElementById("console-nav")!.hidePopover()}>
            <Icon name={item.icon} />{item.title}
            {id === "access" && !devices.length && <i className="todo" title="No passkey yet" />}
            {drafts[id as View] && <i className="todo" role="img" aria-label="Unsaved changes" title="Unsaved changes" />}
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
        <Overview session={session} routes={routes} actions={actions} health={health} publish={publish} published={published} exportSnapshot={exportSnapshot} importBackup={importBackup} />
      </Pane>
      <Pane id="pages" {...pane} note="Where each page is listed and in what order, and which ones are locked or only pictures. A change is live at once.">
        <Pages routes={routes} saved={locks.routes} order={order} projects={projects} edited={content.articles} place={place} target={page} mark={mark("pages")} />
      </Pane>
      <Pane id="access" {...pane} note="Who can sign in, and from which devices.">
        <Access session={session} actions={actions} target={view === "access" && devices.some(({ id }) => id === target) ? target : undefined} />
      </Pane>
      <Pane id="articles" {...pane} note="Saved text replaces the repository copy on the live site.">
        <ArticleEditor slug={article} target={view === "articles" && target === article ? target : undefined} saved={content.articles} routes={routes} place={place} actions={actions} mark={mark("articles")} />
      </Pane>
      <Pane id="games" {...pane} note="The games wall in World.">
        <GameEditor initial={content.games} actions={actions} mark={mark("games")} />
      </Pane>
      <Pane id="rack" {...pane} note="Public Spotify playlists on the listening table.">
        <RackEditor session={session} actions={actions} mark={mark("rack")} />
      </Pane>
    </main>
    {opened === "palette" && <Palette ref={dialog} commands={commands} onClose={closed("palette")} />}
    {opened === "shortcuts" && <Shortcuts ref={dialog} onClose={closed("shortcuts")} />}
    {opened === "import" && importer && <importer.BackupImport ref={dialog} known={locks.routes} online={health.online} actions={actions}
      reread={reread} keepLocks={keepLocks} offline={() => check({ online: false })} onClose={closed("import")} />}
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
