"use client";

import { ButtonLink } from "@/components/console/ui";
import { lockPath } from "@/lib/site-auth";
import { AuthCard, AuthFrame, type AuthState } from "./AuthCard";

export type LockViewProps = {
  route: string;
  title?: string;
  auth: AuthState;
  note?: string;
  adminOrigin?: string;
  signIn(secret?: string): Promise<void>;
  retry(): void;
};

export default function LockView({ route, title, auth, note, adminOrigin, signIn, retry }: LockViewProps) {
  const frame = { path: lockPath(route).slice(0, -1), title: title ?? route[0].toUpperCase() + route.slice(1), note };
  if (adminOrigin) {
    return (
      <AuthFrame {...frame} tone="amber" status="Locked">
        <ButtonLink variant="primary" href={adminOrigin + "/admin/"} target="_blank" rel="noreferrer">
          Sign in to Site Console
        </ButtonLink>
      </AuthFrame>
    );
  }
  return (
    <AuthCard
      {...frame}
      state={auth}
      verb="Unlock"
      signIn={signIn}
      retry={retry}
      setup={<a href="/admin/">Open Site Console</a>}
    />
  );
}
