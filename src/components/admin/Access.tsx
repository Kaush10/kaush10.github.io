import { startTransition, useOptimistic, useState } from "react";
import { Icon } from "@/components/console/icons";
import { Badge, Button, Card, ConfirmButton, Field, Input, Status, Switch } from "@/components/console/ui";
import { ceremony, deviceLabel, lockPath, saveLock, send, type Device, type Lock } from "@/lib/site-auth";
import { date, dateTime, routeTitle } from "./format";
import type { Actions, Session } from "./Studio";

export function Access({ session: { token, auth, devices, locks }, actions: { run, update, signOut } }: { session: Session; actions: Actions }) {
  const [label, setLabel] = useState(deviceLabel);
  const current = devices.find(device => device.id === auth.credentialId);

  const change = (id: string, name?: string) => run(async () => {
    const { passkeys } = await send("/admin/passkeys/" + id, token, { label: name }, name === undefined ? "DELETE" : "PATCH");
    // Its own session went with it.
    if (name === undefined && id === auth.credentialId) signOut();
    else update(() => ({ devices: passkeys }));
    return name === undefined ? "Passkey revoked." : "Passkey renamed.";
  });

  return <>
    <Card title="Register a passkey" note="Face ID, Touch ID or a security key on the device you’re holding.">
      <form className="register" action={async () => {
        await run(async () => {
          const { passkeys } = await ceremony(token, label);
          update(() => ({ devices: passkeys }));
          setLabel(deviceLabel());
          return "Passkey registered.";
        });
      }}>
        <Field label="Device name"><Input maxLength={64} value={label} onChange={event => setLabel(event.target.value)} /></Field>
        <Button type="submit" variant="primary">Register Passkey</Button>
      </form>
    </Card>

    <Card title="Passkeys" aside={<Badge>{devices.length}</Badge>}>
      {devices.length ? <>
        <div className="columns" aria-hidden><span>Name</span><span>Created</span><span>Last used</span></div>
        <ul>{devices.map(device => <Passkey key={device.id} device={device} current={device === current} change={change} />)}</ul>
      </> : <p className="empty">No passkeys yet. Register one above, then sign in without the passphrase.</p>}
    </Card>

    <Card title="Session" note={auth.method === "passkey"
      ? `Signed in with ${current?.label ?? "a passkey"} until ${dateTime(auth.expiresAt!)}.`
      : "Signed in with the passphrase. It stays in this tab until you close it or sign out."}
      aside={<ConfirmButton confirm="End every session" variant={undefined} action={() => run(async () => {
        await send("/admin/sessions/revoke-all", token);
        signOut();
        return "All passkey sessions ended. The passphrase still works.";
      })}>Sign out all devices</ConfirmButton>} />

    <Card title="Route locks" note="A switch saves at once. The note shows on the locked page. Locks hide pages, but don’t protect their files.">
      <ul>{Object.entries(locks.routes).map(([route, lock]) => <Route key={route} route={route} lock={lock}
        save={next => run(async () => {
          const saved = await saveLock(token, route, next);
          update(current => ({ locks: { ...saved, routes: { ...current.locks.routes, [route]: saved.routes[route] } } }));
          return routeTitle(route) + (next.locked ? " is locked." : " is public.");
        })} />)}</ul>
    </Card>
  </>;
}

function Passkey({ device: { id, label, createdAt, lastUsedAt }, current, change }: {
  device: Device; current: boolean; change(id: string, name?: string): Promise<boolean>;
}) {
  const [editing, edit] = useState(false);
  if (editing) return <li className="passkey">
    <form action={async data => { if (await change(id, String(data.get("name")))) edit(false); }}>
      <Input name="name" aria-label="Passkey name" required maxLength={64} defaultValue={label} autoFocus />
      <Button type="submit" variant="primary">Save</Button>
      <Button variant="ghost" onClick={() => edit(false)}>Cancel</Button>
    </form>
  </li>;
  return <li className="passkey">
    <div><strong>{label}</strong>{current && <Badge>This session</Badge>}<code>{id.slice(0, 8)}</code></div>
    <time dateTime={createdAt}><span>Created </span>{date(createdAt)}</time>
    {lastUsedAt ? <time dateTime={lastUsedAt}><span>Last used </span>{date(lastUsedAt)}</time> : <span className="never">Never used</span>}
    <div className="tools">
      <Button variant="ghost" onClick={() => edit(true)}>Rename</Button>
      <ConfirmButton confirm="Confirm" action={() => change(id)}>Revoke</ConfirmButton>
    </div>
  </li>;
}

function Route({ route, lock, save }: { route: string; lock: Lock; save(lock: Lock): Promise<boolean> }) {
  const [locked, flip] = useOptimistic(lock.locked);
  const [note, setNote] = useState(lock.note);
  const title = routeTitle(route);
  return <li className="route">
    <div>
      <strong>{title}</strong>
      <a href={lockPath(route)} target="_blank" rel="noreferrer">{lockPath(route)}<Icon name="out" /></a>
    </div>
    <Status tone={locked ? "amber" : "green"}>{locked ? "Locked" : "Public"}</Status>
    <Switch checked={locked} label={"Lock " + title} onChange={() => startTransition(async () => {
      flip(!locked);
      await save({ note, locked: !locked });
    })} />
    {locked && <form action={async () => { await save({ note, locked: true }); }}>
      <Input aria-label={title + " lock note"} placeholder="Add a note for visitors" maxLength={160}
        value={note} onChange={event => setNote(event.target.value)} />
      {note.trim() === lock.note ? <span className="saved">{lock.note && <><Icon name="check" />Saved</>}</span> : <Button type="submit">Save</Button>}
    </form>}
  </li>;
}
