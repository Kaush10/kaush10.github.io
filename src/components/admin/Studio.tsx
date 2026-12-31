"use client";

import { Activity, useEffect, useState } from "react";
import { AuthCard, AuthFrame, type AuthState } from "@/components/auth/AuthCard";
import { Icon } from "@/components/console/icons";
import { Button, Status } from "@/components/console/ui";
import { leave } from "@/lib/fade";
import {
  readAdminLocks, readLocks, request, signIn, SignedOut, verifySession,
  type Device, type RouteLocks, type SessionInfo,
} from "@/lib/site-auth";
import { siteApi, type WorldContent } from "@/lib/world-data";

export type Session = { auth: SessionInfo; content: WorldContent; devices: Device[]; locks: RouteLocks };
export type Actions = {
  /** Reports what the task returns, or why it failed. Resolves to whether it worked. */
  run(task: () => Promise<string | void>, source?: "worker" | "local"): Promise<boolean>;
  notify(text: string): void;
  update(patch: (current: Session) => Partial<Session>): void;
  /** Saves one content record. `null` goes back to the copy in the repository. */
  write(key: string, data: unknown, apply: (content: WorldContent) => WorldContent): Promise<void>;
  save(...args: Parameters<Actions["write"]>): Promise<boolean>;
  signOut(): void;
};
export type Health = { online: boolean; ms?: number };
export type Toast = { text: string; failed: boolean };

const TOAST_MS = 5000;
type Loaded = { data: Session; Console: typeof import("./Console").default };

export async function load(auth: SessionInfo): Promise<Loaded> {
  // Fetch the authenticated workspace bundle in parallel with the session data.
  const [content, devices, locks, { default: Console, workspace }] = await Promise.all([
    request("/admin/content"), request("/admin/passkeys"), readAdminLocks(), import("./Console"),
  ]);
  return { Console, data: workspace(auth, content, devices, locks) };
}

async function resume(expired: boolean): Promise<Loaded | AuthState> {
  try {
    const { hasPasskeys, adminOrigin } = await readLocks();
    if (adminOrigin) {
      location.replace(adminOrigin + "/admin/" + location.hash);
      return "checking";
    }
    if (expired) return { hasPasskeys };
    try {
      return await load(await verifySession());
    } catch (error) {
      if (!(error instanceof SignedOut)) throw error;
      return { hasPasskeys };
    }
  } catch {
    return "offline";
  }
}

/** `projects` are the slugs in the site's own order. */
export function Studio({ projects }: { projects: string[] }) {
  const [auth, setAuth] = useState<AuthState>("checking");
  const [session, setSession] = useState<Loaded>();
  const [expired, setExpired] = useState(false);
  const [toast, setToast] = useState<Toast>();

  useEffect(() => {
    if (!siteApi || (session && !expired) || auth !== "checking") return;
    let active = true;
    resume(expired).then(result => {
      if (!active) return;
      if (typeof result === "object" && "Console" in result) setSession(result);
      else setAuth(result);
    });
    return () => { active = false; };
  }, [auth, session, expired]);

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

  function end(expiry: boolean) {
    setExpired(expiry);
    setAuth("checking");
    if (!expiry) {
      setSession(undefined);
      setToast(undefined);
    }
  }

  return <>
    {!siteApi ? <AuthFrame home path="/admin" title="Site Console" tone="off" status="Not connected"
      note="This build has no Worker. Set NEXT_PUBLIC_SITE_ADMIN_API_URL and rebuild." />
      : (!session || expired) && <AuthCard home path="/admin" title="Site Console" note="Locks, passkeys and content for kaushrajesh.com."
        state={auth} verb="Sign in" retry={() => setAuth("checking")}
        signIn={async secret => {
          setSession(await load(await signIn(secret)));
          setExpired(false);
          setToast(undefined);
        }} />}
    {session && <Activity mode={expired ? "hidden" : "visible"}>
      <session.Console initial={session.data} projects={projects} end={end} report={setToast} />
    </Activity>}
    <div className="toast" role="status">{toast && <div data-failed={toast.failed || undefined}>
      <Status tone={toast.failed ? "red" : "green"}>{toast.text}</Status>
      <Button square variant="ghost" aria-label="Dismiss" onClick={() => setToast(undefined)}><Icon name="close" /></Button>
    </div>}</div>
  </>;
}
