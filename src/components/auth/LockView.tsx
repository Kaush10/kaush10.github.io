"use client";

import { Icon } from "@/components/console/icons";
import { lockPath } from "@/lib/site-auth";
import { AuthCard, type AuthState } from "./AuthCard";
import styles from "./gate.module.css";

export type LockViewProps = {
  route: string;
  title?: string;
  auth: AuthState;
  note?: string;
  adminOrigin?: string;
  signIn(secret?: string): Promise<void>;
  retry(): void;
};

/** What a visitor meets on a locked page. The owner's way in is one quiet word in its foot. */
export default function LockView({ route, title, auth, note, adminOrigin, signIn, retry }: LockViewProps) {
  return (
    <AuthCard
      path={lockPath(route).slice(0, -1)}
      title={title ?? route[0].toUpperCase() + route.slice(1)}
      note={note}
      tucked
      state={auth}
      verb="Unlock"
      signIn={signIn}
      retry={retry}
      setup={<a href="/admin/">Open Site Console</a>}
      elsewhere={adminOrigin && <a className={styles.quiet} href={adminOrigin + "/admin/"} target="_blank" rel="noreferrer">Site Console<Icon name="out" /></a>}
    />
  );
}
