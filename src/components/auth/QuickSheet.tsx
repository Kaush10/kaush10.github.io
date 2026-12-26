import { startTransition, useEffect, useOptimistic, useRef, useState, type SyntheticEvent } from "react";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/console/icons";
import { Button, ButtonLink, cx, scope, Status, Switch } from "@/components/console/ui";
import {
  clearSession, explain, lockPath, lockRoute, openConsole, readLocks, savedToken, saveLock, verifySession, type Lock, type SessionInfo,
} from "@/lib/site-auth";
import styles from "./sheet.module.css";

/** The room behind also listens at the window. It must not feel what happens in here. */
const contain = (event: SyntheticEvent) => event.stopPropagation();

export default function QuickSheet({ close }: { close(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const route = lockRoute(usePathname());
  const [token] = useState(savedToken);
  const [session, setSession] = useState<SessionInfo>();
  const [lock, setLock] = useState<Lock>();
  const [error, setError] = useState("");

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    // It would start on Close.
    modal.querySelector("a")!.focus();
    return () => modal.close();
  }, []);
  useEffect(() => {
    let active = true;
    Promise.all([verifySession(token!), readLocks()]).then(([info, { routes }]) => {
      if (!active) return;
      setSession(info);
      if (route) setLock(routes[route]);
    }).catch(failure => {
      if (!active) return;
      // The Worker turned the session away, so this is a sign-in after all.
      if (savedToken()) setError(explain(failure));
      else openConsole();
    });
    return () => { active = false; };
  }, [token, route]);

  return <dialog ref={dialog} className={cx(scope, styles.sheet)} aria-label="Site Console" onClose={close}
    onClick={event => { if (event.target === event.currentTarget) close(); }}
    onPointerDown={contain} onPointerMove={contain} onKeyDown={contain} onWheel={contain}>
    <div className={styles.content}>
      <div className={styles.head}>
        <strong>Site Console</strong>
        <Status tone={error ? "red" : session ? "green" : "off"}>{error ? "Offline" : session ? "Connected" : "Connecting…"}</Status>
        <Button square variant="ghost" aria-label="Close" onClick={close}><Icon name="close" /></Button>
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {route && lock && <RouteLock route={route} lock={lock} token={token!} saved={setLock} fail={setError} />}
      <div className={styles.actions}>
        <ButtonLink href="/admin/" variant="primary">Open Site Console <Icon name="forward" /></ButtonLink>
        <Button onClick={() => { clearSession(); close(); }}>Sign out</Button>
      </div>
      <p className={styles.session}>{!session ? "Checking your session…" : session.method === "passkey"
        ? "Signed in with a passkey until " + new Date(session.expiresAt!).toLocaleDateString("en-US", { month: "short", day: "numeric" })
        : "Signed in with the passphrase, in this tab only"}</p>
    </div>
  </dialog>;
}

function RouteLock({ route, lock, token, saved, fail }: {
  route: string; lock: Lock; token: string; saved(lock: Lock): void; fail(message: string): void;
}) {
  const [locked, flip] = useOptimistic(lock.locked);
  const path = lockPath(route);
  function toggle() {
    startTransition(async () => {
      flip(!locked);
      try {
        saved((await saveLock(token, route, { ...lock, locked: !locked })).routes[route]);
        fail("");
      } catch (failure) {
        fail(explain(failure));
      }
    });
  }
  return <div className={styles.route}>
    <div><span>This page</span><code>{path}</code></div>
    <Status tone={locked ? "amber" : "green"}>{locked ? "Locked" : "Public"}</Status>
    <Switch checked={locked} label={"Lock " + path} onChange={toggle} />
  </div>;
}
