"use client";

import { useEffect, useState, type ReactNode } from "react";
import { lockedByDefault } from "@/content/locks.mjs";
import { lockPath, readLocks, savedToken, signIn, verifySession } from "@/lib/site-auth";
import { siteApi } from "@/lib/world-data";
import { AuthCard, type AuthState } from "./AuthCard";
import styles from "./gate.module.css";

type Props = { route: string; title?: string; children: ReactNode };
type State = "open" | { auth: AuthState; note?: string };

async function check(route: string): Promise<State> {
  const token = savedToken();
  const [locks, session] = await Promise.allSettled([readLocks(), token ? verifySession(token) : undefined]);
  if (session.status === "fulfilled" && session.value) return "open";
  const entry = locks.status === "fulfilled" && locks.value.routes?.[route];
  if (!entry || typeof entry.locked !== "boolean") return route in lockedByDefault ? { auth: "offline" } : "open";
  return entry.locked ? { auth: { hasPasskeys: locks.value.hasPasskeys }, note: entry.note || "This page is locked for now." } : "open";
}

export function PasskeyLockGate({ children, ...props }: Props) {
  if (!siteApi) return children;
  return <Gate key={props.route} {...props}>{children}</Gate>;
}

function Gate({ children, route, title }: Props) {
  const [state, setState] = useState<State>({ auth: "checking" });
  const [attempt, retry] = useState(0);

  useEffect(() => {
    let active = true;
    check(route).then(result => { if (active) setState(result); });
    return () => { active = false; };
  }, [route, attempt]);

  if (state === "open") return children;
  if (state.auth === "checking" && !(route in lockedByDefault)) return <div role="status" className={styles.checking}>Checking access…</div>;
  return <AuthCard path={lockPath(route).slice(0, -1)} title={title ?? route[0].toUpperCase() + route.slice(1)} note={state.note}
    state={state.auth} verb="Unlock"
    signIn={async secret => { await signIn(secret); setState("open"); }}
    retry={() => { setState({ auth: "checking" }); retry(attempt + 1); }}
    setup={<a href="/admin/">Open Site Console</a>} />;
}
