"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { routeDefaults } from "@/content/locks.mjs";
import { appear } from "@/lib/fade";
import { invalidateLocks, liveRoutes, readLocks, request, signIn, SignedOut, verifySession } from "@/lib/site-auth";
import { siteApi } from "@/lib/world-data";
import type { ArticleLink } from "@/components/admin/github-publish";
import type { AuthState } from "./AuthCard";
import { LazyLockView } from "./LazyLockView";
import styles from "./checking.module.css";

type Props = { route: string; title?: string; links?: ArticleLink[]; children: ReactNode };
type State = "open" | { auth: AuthState; note?: string; adminOrigin?: string };

const lockedNote = (route: string) => route.startsWith("project:")
  ? "This article is locked or unwritten for now." : "This page is locked for now.";

export function watchAccess(route: string, update: (state: State) => void) {
  let revision = 0;
  let locked = liveRoutes()?.[route]?.locked ?? routeDefaults(route).locked;
  let timer: ReturnType<typeof setTimeout> | undefined;
  async function refresh() {
    clearTimeout(timer);
    const current = ++revision;
    const locks = await readLocks().catch(() => undefined);
    if (current !== revision) return;
    const entry = liveRoutes()?.[route];
    if (entry) locked = entry.locked;
    if (!locked) return update("open");
    if (!locks || !entry) return update({ auth: "offline" });
    const session = locks.adminOrigin ? request("/auth/session") : verifySession();
    const info = await session.catch(error => error instanceof SignedOut ? { authenticated: false } : undefined);
    if (current !== revision) return;
    if (!info) return update({ auth: "offline" });
    if (info.authenticated !== true) return update({
      auth: { hasPasskeys: locks.hasPasskeys }, note: entry.note?.trim() || lockedNote(route), adminOrigin: locks.adminOrigin,
    });
    // The Console can revoke the cookie from a different origin while this tab stays visible.
    timer = setTimeout(visible, 60_000);
    update("open");
  }
  const visible = () => {
    if (!document.hidden) return void refresh();
    revision++;
    invalidateLocks();
  };
  void refresh();
  document.addEventListener("visibilitychange", visible);
  window.addEventListener("focus", visible);
  window.addEventListener("pageshow", visible);
  window.addEventListener("site-logout", refresh);
  return () => {
    revision++;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", visible);
    window.removeEventListener("focus", visible);
    window.removeEventListener("pageshow", visible);
    window.removeEventListener("site-logout", refresh);
  };
}

export function PasskeyLockGate({ children, ...props }: Props) {
  if (!siteApi) return children;
  return <Gate key={props.route} {...props}>{children}</Gate>;
}

function Gate({ children, route, title, links }: Props) {
  const [state, setState] = useState<State>({ auth: "checking" });
  const [attempt, retry] = useState(0);

  const checking = state !== "open" && state.auth === "checking" && !routeDefaults(route).locked;
  /** The room fades in where a door was. With only a check before it, it makes its own entrance. */
  const open = () => {
    if (state !== "open" && !checking) appear();
    setState("open");
  };
  const update = useEffectEvent((next: State) => { if (next === "open") open(); else setState(next); });

  const stop = useRef<() => void>(null);
  useEffect(() => {
    stop.current = watchAccess(route, next => update(next));
    return stop.current;
  }, [route, attempt]);

  if (state === "open") return children;
  if (checking) return <div role="status" className={styles.checking}>Checking access…</div>;
  return (
    <LazyLockView
      route={route}
      title={title}
      links={links}
      auth={state.auth}
      note={state.note}
      adminOrigin={state.adminOrigin}
      signIn={async secret => {
        // Returning focus from a credential prompt must not check the old
        // session. Stop synchronously, before the form transition commits.
        stop.current?.();
        try {
          await signIn(secret);
          open();
        } finally {
          retry(n => n + 1);
        }
      }}
      retry={() => { setState({ auth: "checking" }); retry(attempt + 1); }}
    />
  );
}
