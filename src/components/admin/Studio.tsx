"use client";

import { useEffect, useEffectEvent, useState, type FormEvent } from "react";
import { siteApi, type WorldContent } from "@/lib/world-data";
import { clearSession, request, savedToken, send, signIn, type Device, type Locks } from "@/lib/site-auth";
import { Access } from "./Access";
import { GameEditor } from "./GameEditor";
import { ArticleEditor } from "./ArticleEditor";
import { RackEditor } from "./RackEditor";

const sections = ["Games", "Articles", "CD rack", "Access & Locks"] as const;
type Session = { token: string; content: WorldContent };

export type Actions = {
  save(key: string, data: unknown): Promise<boolean>;
  upload(file: File, accept: (url: string) => void): void;
  publish(): void;
};

export function Studio() {
  const [session, setSession] = useState<Session>();
  const [section, select] = useState<typeof sections[number]>("Games");
  const [access, setAccess] = useState<{ devices: Device[]; routes: Locks["routes"] }>();
  const [busy, setBusy] = useState(false);
  const [message, report] = useState("");
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState(siteApi ? "Signed out" : "Worker offline");

  async function run(task: () => Promise<string>) {
    setBusy(true);
    setFailed(false);
    report("Working…");
    try {
      report(await task());
      if (savedToken()) setStatus("Worker connected");
      return true;
    } catch (error) {
      if (session && !savedToken()) signOut();
      if (error instanceof TypeError || error instanceof DOMException) setStatus("Worker offline");
      setFailed(true);
      report(error instanceof Error ? error.message : "Request failed.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function connect(secret?: string, resume = false) {
    void run(async () => {
      const token = resume && secret ? secret : await signIn(secret);
      const content = await request("/admin/content", token);
      setSession({ token, content });
      return "";
    });
  }

  const resume = useEffectEvent((token: string) => connect(token, true));
  useEffect(() => {
    if (!siteApi) return;
    const frame = requestAnimationFrame(() => {
      const saved = savedToken();
      if (saved) resume(saved);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    connect(String(new FormData(event.currentTarget).get("token")).trim());
  }

  function signOut() {
    clearSession();
    select("Games");
    setAccess(undefined);
    setSession(undefined);
    setStatus("Signed out");
    report("");
  }

  return (
    <main>
      <header>
        <strong><i className="logo" aria-hidden />World Studio</strong>
        <span className={status === "Worker connected" ? "online" : ""}>{status}</span>
        {session && <button disabled={busy} onClick={signOut}>Sign out</button>}
      </header>
      <div role="status" className={failed ? "failure" : ""}>{message}</div>
      {!session ? (
        <form className="login" onSubmit={submit}>
          <div className="grooves" aria-hidden><i /></div>
          <small>Kaush Rajesh / Admin</small>
          <h1>World Studio</h1>
          {siteApi ? <>
            <button type="button" className="primary" disabled={busy} onClick={() => connect()}>Sign in with passkey</button>
            <label>Admin passphrase<input name="token" type="password" required autoComplete="current-password" /></label>
            <button disabled={busy}>Sign in →</button>
            <p>Use your passphrase for setup or recovery. It stays in this tab until you sign out or close it.</p>
          </> : <p>Set NEXT_PUBLIC_SITE_ADMIN_API_URL and rebuild to connect the studio.</p>}
        </form>
      ) : <>
        <nav aria-label="Editors">
          {sections.map(name => <button key={name} aria-pressed={section === name} disabled={busy}
            onClick={() => {
              if (name !== "Access & Locks") {
                select(name);
                setAccess(undefined);
                report("");
                return;
              }
              void run(async () => {
                const [{ passkeys }, { routes }] = await Promise.all([
                  request("/admin/passkeys", session.token), request("/admin/locks", session.token),
                ]);
                setAccess({ devices: passkeys, routes });
                select(name);
                return "";
              });
            }}>{name}</button>)}
        </nav>
        <fieldset disabled={busy}>
          <Editors session={session} section={section} run={run} />
          {access && <Access {...access} token={session.token} run={run} signOut={signOut} />}
        </fieldset>
      </>}
    </main>
  );
}

function Editors({ session: { token, content }, section, run }: {
  session: Session;
  section: typeof sections[number];
  run(task: () => Promise<string>): Promise<boolean>;
}) {
  const actions: Actions = {
    save: (key, data) => run(async () => {
      await send("/admin/" + key, token, data, "PUT");
      return "Saved to Cloudflare KV.";
    }),
    upload: (file, accept) => run(async () => {
      if (file.size > 5 * 1024 * 1024) throw new Error("Choose a file up to 5 MiB.");
      const { url } = await request("/admin/media/" + crypto.randomUUID(), token, { method: "PUT", body: file });
      accept(url);
      return "Uploaded. Save the library to keep this clip or cover.";
    }),
    publish: () => run(async () => {
      const { configured } = await send("/admin/publish", token);
      return configured ? "GitHub Pages build requested." : "Publishing is not configured. KV saves still go live.";
    }),
  };
  return <>
    <section hidden={section !== "Games"}><GameEditor initial={content.games} actions={actions} /></section>
    <section hidden={section !== "Articles"}><ArticleEditor initial={content.articles} actions={actions} /></section>
    <section hidden={section !== "CD rack"}><RackEditor initial={content.playlistsConfig} actions={actions} /></section>
  </>;
}
