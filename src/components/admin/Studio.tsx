"use client";

import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { HomeMark } from "@/components/HomeMark";
import { AuthCard, AuthFrame, type AuthState } from "@/components/auth/AuthCard";
import { Icon } from "@/components/console/icons";
import { Button, cx, Status } from "@/components/console/ui";
import {
  clearSession, explain, readAdminLocks, request, savedToken, send, signIn, unreachable, verifySession, type Device, type RouteLocks, type SessionInfo,
} from "@/lib/site-auth";
import { siteApi, type WorldContent } from "@/lib/world-data";
import { Access } from "./Access";
import { ArticleEditor } from "./ArticleEditor";
import { GameEditor } from "./GameEditor";
import { Overview } from "./Overview";
import { RackEditor } from "./RackEditor";

const views = {
  overview: { title: "Overview", icon: "overview" },
  access: { title: "Access & Passkeys", icon: "key" },
  articles: { title: "Articles", icon: "article" },
  games: { title: "World Games", icon: "games", group: "World & Media" },
  rack: { title: "CD Rack", icon: "disc" },
} as const;
type View = keyof typeof views;

export type Session = { token: string; auth: SessionInfo; content: WorldContent; devices: Device[]; locks: RouteLocks };
export type Actions = {
  /** Reports what the task returns, or why it failed. Resolves to whether it worked. */
  run(task: () => Promise<string>): Promise<boolean>;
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

function useView(): View {
  const hash = useSyncExternalStore(subscribe, () => location.hash.slice(1), () => "");
  return hash in views ? hash as View : "overview";
}

async function load(token: string): Promise<Session> {
  const [auth, content, { passkeys }, locks] = await Promise.all([
    verifySession(token), request("/admin/content", token), request("/admin/passkeys", token), readAdminLocks(token),
  ]);
  return { token, auth, content, devices: passkeys, locks };
}

/** Picks a saved session up again, or finds out how to sign in. */
async function resume(): Promise<Session | AuthState> {
  const token = savedToken();
  try {
    if (token) return await load(token);
  } catch {
    // Still saved means the Worker never answered. Otherwise it turned the session away.
    if (savedToken()) return "offline";
  }
  try {
    return { hasPasskeys: (await request("/locks")).hasPasskeys };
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
      if (typeof result === "object" && "token" in result) setSession(result);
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
    clearSession();
    setSession(undefined);
    setAuth("checking");
    setToast(undefined);
  }

  async function run(task: () => Promise<string>) {
    try {
      setToast({ text: await task(), failed: false });
      setHealth(current => current.online ? current : { online: true });
      return true;
    } catch (error) {
      if (session && !savedToken()) signOut();
      if (unreachable(error)) setHealth({ online: false });
      setToast({ text: explain(error), failed: true });
      return false;
    }
  }

  function update(patch: (current: Session) => Partial<Session>) {
    setSession(current => current && { ...current, ...patch(current) });
  }

  const actions: Actions = {
    run, update, signOut,
    save: (key, data, apply) => run(async () => {
      const { updatedAt } = await send("/admin/" + key, session!.token, data, "PUT");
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

function Console({ session, actions, health, check }: { session: Session; actions: Actions; health: Health; check(health: Health): void }) {
  const view = useView();
  const { auth, content, devices, locks } = session;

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
  useEffect(() => { window.scrollTo(0, 0); }, [view]);

  // Overview says when all is well. Everywhere else only needs to know when it isn't.
  const offline = !health.online && <Status tone="red">Offline</Status>;
  return <div className="console">
    <div className="topbar">
      <Button square variant="ghost" aria-label="Menu" popoverTarget="console-nav"><Icon name="menu" /></Button>
      <strong>Site Console</strong>
      {offline}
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
          </a>
        </div>)}
      </nav>
      <div className="account">
        {offline}
        <p>{auth.method === "passkey" ? "Signed in with a passkey" : "Signed in with the passphrase"}</p>
        <Button onClick={actions.signOut}>Sign out</Button>
      </div>
    </aside>
    <main>
      {/* All five stay mounted, so moving around never drops an unsaved draft. */}
      <Pane id="overview" view={view} note="What is live on kaushrajesh.com right now.">
        <Overview session={session} actions={actions} health={health} />
      </Pane>
      <Pane id="access" view={view} note="Who can sign in, and which pages are locked.">
        <Access session={session} actions={actions} />
      </Pane>
      <Pane id="articles" view={view} note="Saved text replaces the repository copy on the live site.">
        <ArticleEditor saved={content.articles} routes={locks.routes} actions={actions} />
      </Pane>
      <Pane id="games" view={view} note="The games wall in World.">
        <GameEditor initial={content.games} token={session.token} actions={actions} />
      </Pane>
      <Pane id="rack" view={view} note="Public Spotify playlists on the listening table.">
        <RackEditor initial={content.playlistsConfig} actions={actions} />
      </Pane>
    </main>
  </div>;
}

function Pane({ id, view, note, children }: { id: View; view: View; note: string; children: React.ReactNode }) {
  return <section className={cx("pane", id)} hidden={view !== id}>
    <div className="heading"><h1>{views[id].title}</h1><p>{note}</p></div>
    {children}
  </section>;
}
