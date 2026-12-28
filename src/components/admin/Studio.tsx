"use client";

import { lazy, Suspense, useEffect, useState } from "react";
import { AuthCard, AuthFrame, type AuthState } from "@/components/auth/AuthCard";
import { Icon } from "@/components/console/icons";
import { Button, Status } from "@/components/console/ui";
import { leave } from "@/lib/fade";
import {
  explain, readAdminLocks, readLocks, request, send, sessionEnded, signIn, SignedOut, unreachable, verifySession,
  type Device, type RouteLocks, type SessionInfo,
} from "@/lib/site-auth";
import { siteApi, type WorldContent } from "@/lib/world-data";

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
const loadConsole = () => import("./Console");
const Console = lazy(loadConsole);

async function load(auth: SessionInfo): Promise<Session> {
  const [content, { passkeys }, locks] = await Promise.all([
    request("/admin/content"), request("/admin/passkeys"), readAdminLocks(),
  ]);
  return { auth, content, devices: passkeys, locks };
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
    if (!auth) return { hasPasskeys };
    // Fetch the authenticated workspace bundle in parallel with the initial session data.
    const [loaded] = await Promise.all([load(auth), loadConsole()]);
    return loaded;
  } catch {
    return "offline";
  }
}

/** `projects` are the slugs in the site's own order. */
export function Studio({ projects }: { projects: string[] }) {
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

  // The Console's own origin sends `/` on to the public site, and no browser cross-fades between origins.
  // Signed in, an unsaved draft can stop the page from leaving, so that link is left alone.
  useEffect(() => {
    if (session) return;
    function home(event: MouseEvent) {
      if (!(event.target as Element).closest('a[href="/"]') || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      leave("/");
    }
    document.addEventListener("click", home);
    return () => document.removeEventListener("click", home);
  }, [session]);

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
        signIn={async secret => {
          const authSession = await signIn(secret);
          const [loaded] = await Promise.all([load(authSession), loadConsole()]);
          setSession(loaded);
        }} />
      : <Suspense fallback={null}><Console session={session} projects={projects} actions={actions} health={health} check={setHealth} /></Suspense>}
    <div className="toast" role="status">{toast && <div data-failed={toast.failed || undefined}>
      <Status tone={toast.failed ? "red" : "green"}>{toast.text}</Status>
      <Button square variant="ghost" aria-label="Dismiss" onClick={() => setToast(undefined)}><Icon name="close" /></Button>
    </div>}</div>
  </>;
}
