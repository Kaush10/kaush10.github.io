"use client";

import { useEffect, useState, type ReactNode } from "react";
import { routeDefaults } from "@/content/locks.mjs";
import { ButtonLink } from "@/components/console/ui";
import { lockPath, readLocks, request, signIn, verifySession } from "@/lib/site-auth";
import { siteApi } from "@/lib/world-data";
import { AuthCard, AuthFrame, type AuthState } from "./AuthCard";
import styles from "./gate.module.css";

type Props = { route: string; title?: string; children: ReactNode };
type State = "open" | { auth: AuthState; note?: string; adminOrigin?: string };

async function check(route: string): Promise<State> {
  const locks = await readLocks().catch(() => undefined);
  const entry = locks?.routes?.[route];
  if (!locks || typeof entry?.locked !== "boolean") return routeDefaults(route).locked ? { auth: "offline" } : "open";
  if (!entry.locked) return "open";
  const session = locks.adminOrigin ? request("/auth/session") : verifySession();
  if ((await session.catch(() => undefined))?.authenticated === true) return "open";
  return {
    auth: { hasPasskeys: locks.hasPasskeys }, note: entry.note || "This page is locked for now.", adminOrigin: locks.adminOrigin,
  };
}

export function watchAccess(route: string, update: (state: State) => void) {
  let revision = 0;
  async function refresh() {
    const current = ++revision;
    const result = await check(route);
    if (current === revision) update(result);
  }
  const visible = () => { if (!document.hidden) void refresh(); };
  void refresh();
  document.addEventListener("visibilitychange", visible);
  window.addEventListener("site-logout", refresh);
  return () => {
    revision++;
    document.removeEventListener("visibilitychange", visible);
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
  const frame = { path: lockPath(route).slice(0, -1), title: title ?? route[0].toUpperCase() + route.slice(1), note: state.note };
  if (state.adminOrigin) return <AuthFrame {...frame} tone="amber" status="Locked">
    <ButtonLink variant="primary" href={state.adminOrigin + "/admin/"} target="_blank" rel="noreferrer">Sign in to Site Console</ButtonLink>
  </AuthFrame>;
  return <AuthCard {...frame} state={state.auth} verb="Unlock"
    signIn={async secret => { await signIn(secret); setState("open"); }}
    retry={() => { setState({ auth: "checking" }); retry(attempt + 1); }}
    setup={<a href="/admin/">Open Site Console</a>} />;
}
