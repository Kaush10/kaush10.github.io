import { useState } from "react";
import { articles } from "@/content/article-copy.mjs";
import { ceremony, send, type Device, type Lock, type Locks } from "@/lib/site-auth";

type Props = {
  token: string;
  devices: Device[];
  routes: Locks["routes"];
  run(task: () => Promise<string>): Promise<boolean>;
  signOut(): void;
};

const date = (value: string) => new Date(value).toLocaleDateString("en-US", { dateStyle: "medium" });
const titles: Record<string, string> = Object.fromEntries(Object.entries(articles).map(([slug, copy]) => [slug, copy.title]));

export function Access({ token, devices, routes, run, signOut }: Props) {
  const [keys, setKeys] = useState(devices);
  const [label, setLabel] = useState("");
  const [editing, edit] = useState("");

  function change(id: string, name?: string) {
    void run(async () => {
      const result = await send("/admin/passkeys/" + id, token, { label: name }, name === undefined ? "DELETE" : "PATCH");
      setKeys(result.passkeys);
      edit("");
      return name === undefined ? "Passkey revoked." : "Passkey renamed.";
    });
  }

  return <>
    <div className="heading"><h1>Access &amp; Locks</h1></div>
    <div className="columns access">
      <article>
        <h2>Passkeys</h2>
        <form className="connect" onSubmit={event => {
          event.preventDefault();
          void run(async () => {
            setKeys((await ceremony(token, label)).passkeys);
            setLabel("");
            return "Passkey connected.";
          });
        }}>
          <label>Device name (optional)
            <input placeholder="e.g. MacBook" maxLength={64} value={label} onChange={e => setLabel(e.target.value)} />
          </label>
          <button className="primary">Connect passkey</button>
        </form>
        {!keys.length && <p>No passkeys connected yet.</p>}
        {keys.map(key => <div className="device" key={key.id}>
          {editing === key.id ? <form onSubmit={event => {
            event.preventDefault();
            change(key.id, String(new FormData(event.currentTarget).get("name")));
          }}>
            <input name="name" aria-label="Passkey name" required maxLength={64} defaultValue={key.label} />
            <button>Save</button>
            <button type="button" onClick={() => edit("")}>Cancel</button>
          </form> : <>
            <strong>{key.label}</strong><code>{key.id.slice(0, 8)}</code>
            <p>Created {date(key.createdAt)} · Last used {key.lastUsedAt ? date(key.lastUsedAt) : "never"}</p>
            <button onClick={() => edit(key.id)}>Rename</button>
            <button className="danger" onClick={() => {
              if (confirm("Revoke " + key.label + " and its sessions?")) change(key.id);
            }}>Revoke</button>
          </>}
        </div>)}
        <div className="sessions">
          <button onClick={() => {
            if (confirm("End all passkey sessions? Your recovery passphrase will still work.")) void run(async () => {
              await send("/admin/sessions/revoke-all", token);
              signOut();
              return "All passkey sessions ended.";
            });
          }}>Sign out all devices</button>
        </div>
      </article>
      <article>
        <h2>Locked routes</h2>
        <p>Switches save immediately. Notes appear on the locked page.</p>
        {Object.entries(routes).map(([route, lock]) =>
          <Route key={route} route={route} initial={lock} token={token} run={run} />)}
      </article>
    </div>
  </>;
}

function Route({ route, initial, token, run }: Pick<Props, "token" | "run"> & { route: string; initial: Lock }) {
  const [lock, setLock] = useState(initial);
  const [note, setNote] = useState(initial.note);
  const slug = route.split(":")[1];
  const title = slug ? titles[slug] : route[0].toUpperCase() + route.slice(1);
  const path = slug ? "/projects/" + slug + "/" : "/" + route + "/";
  function commit(locked: boolean) {
    void run(async () => {
      const result = await send("/admin/locks", token, { routes: { [route]: { locked, note } } }, "PUT");
      const saved = result.routes[route];
      setLock(saved);
      setNote(saved.note);
      return "Route saved.";
    });
  }
  return <div className="route">
    <div>
      <strong>{title}</strong><a href={path} target="_blank" rel="noreferrer">{path}</a>
      <span data-locked={lock.locked}>{lock.locked ? "Locked" : "Public"}</span>
      <button role="switch" aria-checked={lock.locked} aria-label={"Lock " + title} onClick={() => commit(!lock.locked)} />
    </div>
    {lock.locked && <form onSubmit={event => { event.preventDefault(); commit(true); }}>
      <input aria-label={title + " lock note"} placeholder="Optional note" maxLength={160}
        value={note} onChange={event => setNote(event.target.value)} />
      <button disabled={note === lock.note}>Save</button>
    </form>}
  </div>;
}
