"use client";

import { useEffect, useEffectEvent, useState, type FormEvent } from "react";
import { siteApi, type WorldContent } from "@/lib/world-data";
import { GameEditor } from "./GameEditor";
import { ArticleEditor } from "./ArticleEditor";
import { RackEditor } from "./RackEditor";

const storageKey = "world.studio";
const sections = ["Games", "Articles", "CD rack"] as const;
type Session = { token: string; content: WorldContent };

async function request(token: string, path: string, options: RequestInit = {}) {
  const response = await fetch(siteApi + "/admin/" + path, {
    ...options, headers: { Authorization: "Bearer " + token, ...options.headers },
    redirect: "error", signal: AbortSignal.timeout(30000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

export type Actions = {
  save(key: string, data: unknown): Promise<boolean>;
  upload(file: File, accept: (url: string) => void): void;
  publish(): void;
};

export function Studio() {
  const [session, setSession] = useState<Session>();
  const [section, select] = useState<typeof sections[number]>("Games");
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
      setStatus("Worker connected");
      return true;
    } catch (error) {
      if (error instanceof TypeError || error instanceof DOMException) setStatus("Worker offline");
      setFailed(true);
      report(error instanceof Error ? error.message : "Request failed.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function connect(token: string) {
    void run(async () => {
      await request(token, "session");
      const content = await request(token, "content");
      sessionStorage.setItem(storageKey, token);
      setSession({ token, content });
      return "";
    });
  }

  const resume = useEffectEvent(connect);
  useEffect(() => {
    if (!siteApi) return;
    const frame = requestAnimationFrame(() => {
      try {
        const saved = sessionStorage.getItem(storageKey);
        if (saved) resume(saved);
      } catch {
        report("Allow session storage to sign in.");
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    connect(String(new FormData(event.currentTarget).get("token")).trim());
  }

  function signOut() {
    sessionStorage.removeItem(storageKey);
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
        <form className="login" onSubmit={signIn}>
          <div className="grooves" aria-hidden><i /></div>
          <small>Kaush Rajesh / Admin</small>
          <h1>World Studio</h1>
          {siteApi ? <>
            <label>Admin token<input name="token" type="password" required autoComplete="off" /></label>
            <button className="primary" disabled={busy}>Sign in →</button>
            <p>Your token stays in this tab until you sign out or close it.</p>
          </> : <p>Set NEXT_PUBLIC_SITE_ADMIN_API_URL and rebuild to connect the studio.</p>}
        </form>
      ) : <>
        <nav aria-label="Editors">
          {sections.map(name => <button key={name} aria-pressed={section === name} disabled={busy}
            onClick={() => { select(name); report(""); }}>{name}</button>)}
        </nav>
        <fieldset disabled={busy}>
          <Editors session={session} section={section} run={run} />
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
      await request(token, key, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      return "Saved to Cloudflare KV.";
    }),
    upload: (file, accept) => run(async () => {
      if (file.size > 5 * 1024 * 1024) throw new Error("Choose a file up to 5 MiB.");
      const { url } = await request(token, "media/" + crypto.randomUUID(), { method: "PUT", body: file });
      accept(url);
      return "Uploaded. Save the library to keep this clip or cover.";
    }),
    publish: () => run(async () => {
      const { configured } = await request(token, "publish", { method: "POST" });
      return configured ? "GitHub Pages build requested." : "Publishing is not configured. KV saves still go live.";
    }),
  };
  return <>
    <section hidden={section !== "Games"}><GameEditor initial={content.games} actions={actions} /></section>
    <section hidden={section !== "Articles"}><ArticleEditor initial={content.articles} actions={actions} /></section>
    <section hidden={section !== "CD rack"}><RackEditor initial={content.playlistsConfig} actions={actions} /></section>
  </>;
}
