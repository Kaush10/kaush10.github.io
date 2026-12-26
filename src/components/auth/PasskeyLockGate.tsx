"use client";

import { useEffect, useState, type ReactNode } from "react";
import { HomeMark } from "@/components/HomeMark";
import { request, savedToken, signIn, verifySession, type Locks } from "@/lib/site-auth";
import { siteApi } from "@/lib/world-data";
import styles from "./gate.module.css";

type Props = { route: string; title?: string; defaultLocked?: boolean; children: ReactNode };
type State = "checking" | "open" | "offline" | { note: string };

async function check(route: string, defaultLocked = false): Promise<State> {
  const token = savedToken();
  const [locks, session] = await Promise.allSettled([
    request("/locks") as Promise<Locks>, token && verifySession(token),
  ]);
  if (session.status === "fulfilled" && session.value?.authenticated) return "open";
  const entry = locks.status === "fulfilled" && locks.value?.routes?.[route];
  if (!entry || typeof entry.locked !== "boolean") return defaultLocked ? "offline" : "open";
  return entry.locked ? { note: entry.note } : "open";
}

export function PasskeyLockGate({ children, ...props }: Props) {
  if (!siteApi) return children;
  return <Gate key={props.route} {...props}>{children}</Gate>;
}

function Gate({ children, route, title, defaultLocked }: Props) {
  const [state, setState] = useState<State>("checking");
  const [attempt, retry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, report] = useState("");

  useEffect(() => {
    let active = true;
    check(route, defaultLocked).then(result => { if (active) setState(result); });
    return () => { active = false; };
  }, [route, defaultLocked, attempt]);

  async function unlock(secret?: string) {
    setBusy(true);
    report("");
    try {
      await signIn(secret);
      setState("open");
    } catch (error) {
      report(error instanceof Error ? error.message : "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  }

  if (state === "open") return children;
  if (state === "checking" && !defaultLocked) return <div role="status" className={styles.checking}>Checking access…</div>;

  return <div className={styles.screen}>
    <HomeMark className={styles.home} />
    <div className={styles.door}>
      <svg width="36" height="42" viewBox="0 0 36 42" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
        <path d="M9 18v-6a9 9 0 0 1 18 0v6" />
        <rect x="4" y="18" width="28" height="21" rx="5" />
        <path d="M18 27v5" /><circle cx="18" cy="27" r="1.5" fill="currentColor" />
      </svg>
      <h1>{title ?? route[0].toUpperCase() + route.slice(1)}</h1>
      {state === "checking" ? <p role="status">Checking access…</p> : state === "offline" ? <>
        <p role="alert">Couldn’t check access. Check your connection and try again.</p>
        <button onClick={() => { setState("checking"); retry(attempt + 1); }}>Retry</button>
      </> : <>
        {state.note && <p>{state.note}</p>}
        <button disabled={busy} onClick={() => unlock()}>Unlock with passkey</button>
        <details>
          <summary>Use admin passphrase</summary>
          <form onSubmit={event => {
            event.preventDefault();
            unlock(String(new FormData(event.currentTarget).get("secret")).trim());
          }}>
            <input aria-label="Admin passphrase" name="secret" type="password" autoComplete="current-password" required />
            <button disabled={busy}>Unlock</button>
          </form>
        </details>
        {message && <p role="alert">{message}</p>}
      </>}
    </div>
  </div>;
}
