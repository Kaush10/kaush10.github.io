import { useState } from "react";
import { Badge, Button, Card, ConfirmButton, Field, Input } from "@/components/console/ui";
import { ceremony, deviceLabel, send, type Device } from "@/lib/site-auth";
import { date, dateTime } from "./format";
import type { Actions, Session } from "./Studio";

export function Access({ session: { auth, devices }, actions: { run, update, signOut } }: { session: Session; actions: Actions }) {
  const [label, setLabel] = useState(deviceLabel);
  const current = devices.find(device => device.id === auth.credentialId);

  const change = (id: string, name?: string) => run(async () => {
    const { passkeys } = await send("/admin/passkeys/" + id, { label: name }, name === undefined ? "DELETE" : "PATCH");
    // Its own session went with it.
    if (name === undefined && id === auth.credentialId) signOut();
    else update(() => ({ devices: passkeys }));
    return name === undefined ? "Passkey revoked." : "Passkey renamed.";
  });

  return <>
    <Card title="Register a passkey" note="Face ID, Touch ID or a security key on the device you’re holding.">
      <form className="register" action={async () => {
        await run(async () => {
          const { passkeys } = await ceremony(true, label);
          update(() => ({ devices: passkeys }));
          setLabel(deviceLabel());
          return "Passkey registered.";
        });
      }}>
        <Field label="Device name"><Input id="access/register" maxLength={64} value={label} onChange={event => setLabel(event.target.value)} /></Field>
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
      ? `Signed in with ${current?.label ?? "a passkey"} until ${dateTime(auth.expiresAt)}.`
      : `Signed in with recovery until ${dateTime(auth.expiresAt)}.`}
      aside={<ConfirmButton confirm="End every session" variant={undefined} action={() => run(async () => {
        await send("/admin/sessions/revoke-all");
        signOut();
        return "All sessions ended. The passphrase still works.";
      })}>Sign out all devices</ConfirmButton>} />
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
