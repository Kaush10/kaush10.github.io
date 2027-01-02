"use client";

import { useState, type ReactNode } from "react";
import { HomeMark } from "@/components/HomeMark";
import { Icon } from "@/components/console/icons";
import { Button, cx, Input, scope, Status, type Tone } from "@/components/console/ui";
import { explain } from "@/lib/site-auth";
import styles from "./gate.module.css";

type FrameProps = {
  path: string; title: string; note?: ReactNode; tone: Tone; status: string; alert?: boolean;
  /** Sits opposite the status. The card's controls then open below them both. */
  aside?: ReactNode;
  home?: boolean;
  children?: ReactNode;
};

/** The locked door: one card on a hairline grid. Its note and status lines are always there, so nothing that arrives moves anything. */
export function AuthFrame({ path, title, note, tone, status, alert, aside, home, children }: FrameProps) {
  const body = children && <div className={styles.body}>{children}</div>;
  return <div role="main" className={cx(scope, styles.screen)} data-door>
    {home && <HomeMark className={styles.home} />}
    <section className={styles.card} aria-labelledby="auth-title">
      <div className={styles.head}>
        <span className={styles.glyph}><Icon name="lock" /></span>
        <code className={styles.path}>{path}</code>
      </div>
      <h1 id="auth-title">{title}</h1>
      <p className={styles.note}>{note || "\u00a0"}</p>
      {!aside && body}
      <div className={styles.foot}>
        <div role={alert ? "alert" : "status"}><Status tone={tone}>{status}</Status></div>
        {aside}
      </div>
      {aside && body}
    </section>
  </div>;
}

export type AuthState = "checking" | "offline" | { hasPasskeys: boolean };
type Props = Pick<FrameProps, "path" | "title" | "note" | "home"> & {
  state: AuthState;
  verb: "Unlock" | "Sign in";
  signIn(secret?: string): Promise<void>;
  retry(): void;
  /** Offered while no passkey is registered. */
  setup?: ReactNode;
  /** Keeps the controls behind a word in the foot, on a page that visitors see. */
  tucked?: boolean;
  /** Sign-in happens on another origin, so there are no controls here. */
  remote?: boolean;
  /** Opposite the status while the door is locked. */
  links?: ReactNode;
};

/**
 * Asks for whichever credential can work. With a passkey registered that leads,
 * and the passphrase is a disclosure. Without one the passphrase leads.
 */
export function AuthCard({ state, verb, signIn, retry, setup, tucked, remote, links, ...frame }: Props) {
  const [message, report] = useState("");
  const [opened, open] = useState(false);
  async function attempt(secret?: string) {
    report("");
    try {
      await signIn(secret);
    } catch (error) {
      report(explain(error));
    }
  }

  if (state === "checking") return <AuthFrame {...frame} tone="off" status="Checking access…">{!tucked && <i className={styles.waiting} />}</AuthFrame>;
  if (state === "offline") return (
    <AuthFrame {...frame} alert tone="red" status="Couldn’t check access. Check your connection and try again."
      aside={tucked && <button type="button" className={styles.quiet} onClick={retry}>Retry</button>}>
      {!tucked && <Button className={styles.wide} onClick={retry}>Retry</Button>}
    </AuthFrame>
  );

  if (remote) return <AuthFrame {...frame} tone="amber" status="Locked" aside={<div className={styles.links}>{links}</div>} />;

  const passphrase = <form className={styles.form} action={data => attempt(String(data.get("secret")).trim())}>
    <Input aria-label="Admin passphrase" placeholder="Admin passphrase" name="secret" type="password"
      autoComplete="current-password" enterKeyHint="go" required />
    <Button type="submit" variant={state.hasPasskeys ? undefined : "primary"}>{verb}</Button>
  </form>;
  const toggle = tucked && <button type="button" className={styles.quiet} aria-expanded={opened} onClick={() => open(!opened)}>Owner</button>;
  return <AuthFrame {...frame} alert={!!message} tone={message ? "red" : "amber"} status={message || "Locked"}
    aside={links ? <div className={styles.links}>{links}{toggle}</div> : toggle}>
    {(!tucked || opened) && (state.hasPasskeys ? <>
      <Button variant="primary" className={styles.wide} action={() => attempt()}><Icon name="key" />{verb} with Passkey</Button>
      <details>
        <summary>Use admin passphrase</summary>
        {passphrase}
      </details>
    </> : <>
      {passphrase}
      <p className={styles.setup}>No passkey registered yet — sign in with your passphrase to set up Face ID / Touch ID. {setup}</p>
    </>)}
  </AuthFrame>;
}
