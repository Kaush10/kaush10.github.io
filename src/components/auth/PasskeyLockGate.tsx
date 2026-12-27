"use client";

import { useEffect, useState, type ReactNode } from "react";
import { routeDefaults } from "@/content/locks.mjs";
import { liveRoutes, readLocks, request, signIn, verifySession } from "@/lib/site-auth";
import { siteApi } from "@/lib/world-data";
import type { AuthState } from "./AuthCard";
import { LazyLockView } from "./LazyLockView";
import styles from "./checking.module.css";

type Props = { route: string; title?: string; children: ReactNode };
type State = "open" | { auth: AuthState; note?: string; adminOrigin?: string };

export function watchAccess(route: string, update: (state: State) => void) {
  let revision = 0;
  let locked = liveRoutes()?.[route]?.locked ?? routeDefaults(route).locked;
  let timer: ReturnType<typeof setTimeout> | undefined;
  async function refresh() {
    clearTimeout(timer);
    const current = ++revision;
    const locks = await readLocks().catch(() => undefined);
    if (current !== revision) return;
    const entry = locks?.routes?.[route];
    if (!locks || typeof entry?.locked !== "boolean") return update(locked ? { auth: "offline" } : "open");
    locked = entry.locked;
    if (!locked) return update("open");
    const session = locks.adminOrigin ? request("/auth/session") : verifySession();
    const info = await session.catch(() => undefined);
    if (current !== revision) return;
    if (info?.authenticated !== true) return update({
      auth: { hasPasskeys: locks.hasPasskeys }, note: entry.note || "This page is locked for now.", adminOrigin: locks.adminOrigin,
    });
    // The Console can revoke the cookie from a different origin while this tab stays visible.
    timer = setTimeout(visible, 60_000);
    update("open");
  }
  const visible = () => { if (!document.hidden) void refresh(); };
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

function Gate({ children, route, title }: Props) {
  const [state, setState] = useState<State>({ auth: "checking" });
  const [attempt, retry] = useState(0);

  const signingIn = state !== "open" && typeof state.auth === "object" && !state.adminOrigin;
  useEffect(() => {
    if (!signingIn) return watchAccess(route, setState);
  }, [route, attempt, signingIn]);

  if (state === "open") return children;
  if (state.auth === "checking" && !routeDefaults(route).locked) return <div role="status" className={styles.checking}>Checking access…</div>;
  return (
    <LazyLockView
      route={route}
      title={title}
      auth={state.auth}
      note={state.note}
      adminOrigin={state.adminOrigin}
      signIn={async secret => { await signIn(secret); setState("open"); }}
      retry={() => { setState({ auth: "checking" }); retry(attempt + 1); }}
    />
  );
}
