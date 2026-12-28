import { useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { ConfirmButton } from "@/components/console/ConfirmButton";
import { Button, Card, Count, Field, Input, Search, Status } from "@/components/console/ui";
import { ceremony, deviceLabel, send, type Device } from "@/lib/site-auth";
import { date, dateTime, timestamp } from "./format";
import type { Actions, Session } from "./Studio";

export function deviceList(response: { passkeys?: Device[] }): Device[] {
  const list = response?.passkeys;
  if (!Array.isArray(list) || list.some(item => typeof item?.id !== "string" || !/^[\w-]+$/.test(item.id)
    || typeof item.label !== "string" || !timestamp(item.createdAt) || item.lastUsedAt !== null && !timestamp(item.lastUsedAt))
    || new Set(list.map(item => item.id)).size !== list.length) throw new Error("Request failed.");
  return list;
}

/** `target` is a passkey that a link pointed at. It shows whatever the filter says. */
export function Access({ session: { auth, devices }, actions: { run, update, signOut }, target }: { session: Session; actions: Actions; target?: string }) {
  const [label, setLabel] = useState(deviceLabel);
  const [typed, setTyped] = useState("");
  const query = target ? "" : typed;
  const current = devices.find(device => device.id === auth.credentialId);

  const found = devices.filter(device => [device.label, device.id.slice(0, 8), device === current && "This session", !device.lastUsedAt && "Never used"]
    .filter(Boolean).join(" ").toLowerCase().includes(query.trim().toLowerCase()));

  function narrow(query: string) {
    setTyped(query);
    if (target) location.replace("#access");
  }

  const change = (id: string, name?: string) => run(async () => {
    const passkeys = deviceList(await send("/admin/passkeys/" + id, { label: name }, name === undefined ? "DELETE" : "PATCH"));
    if (name === undefined && location.hash === "#access/" + id) location.replace("#access");
    // Its own session went with it.
    if (name === undefined && id === auth.credentialId) signOut();
    else update(current => ({ devices: current.devices === devices ? passkeys : current.devices.flatMap(device =>
      device.id === id ? passkeys.filter(item => item.id === id) : device) }));
    return name === undefined ? "Passkey revoked." : "Passkey renamed.";
  });

  return <>
    <Card title="Register a passkey" note="Face ID, Touch ID or a security key on the device you’re holding.">
      <form className="register" action={async () => {
        await run(async () => {
          const passkeys = deviceList(await ceremony(true, label));
          update(() => ({ devices: passkeys }));
          setLabel(deviceLabel());
          return "Passkey registered.";
        });
      }}>
        <Field label="Device name"><Input id="access/register" maxLength={64} value={label} onChange={event => setLabel(event.target.value)} /></Field>
        <Button type="submit" variant="primary">Register Passkey</Button>
      </form>
    </Card>

    <Card title="Passkeys" aside={devices.length > 0 && <>
      <Search label="Find a passkey" value={query} onChange={narrow} />
      <Count found={found.length} of={devices.length} />
    </>}>
      {found.length ? <>
        <div className="columns" aria-hidden><span>Name</span><span>Created</span><span>Last used</span></div>
        <ul>{found.map(device => <Passkey key={device.id} device={device} current={device === current} aimed={device.id === target} change={change} />)}</ul>
      </> : devices.length ? <p className="empty">No passkey matches “{query}”.</p>
        : <p className="empty">No passkeys yet. Register one above, then sign in without the passphrase.</p>}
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

function Passkey({ device: { id, label, createdAt, lastUsedAt }, current, aimed, change }: {
  device: Device; current: boolean; aimed: boolean; change(id: string, name?: string): Promise<boolean>;
}) {
  const [draft, edit] = useState<{ name: string }>();
  const rename = useRef<HTMLButtonElement>(null);

  function close() {
    flushSync(() => edit(current => current === draft ? undefined : current));
    // A slow save can end after the focus went somewhere else, or after the row did.
    if (document.activeElement === document.body) rename.current?.focus({ preventScroll: true });
  }

  function key(event: KeyboardEvent) {
    // The Enter that ended a rename may still be down, and would start another.
    if (event.key === "Enter" && event.repeat) event.preventDefault();
    if (!draft || event.key !== "Escape" || event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    close();
  }

  if (draft) return <li className="passkey" onKeyDown={key}>
    <form action={async () => { if (await change(id, draft.name)) close(); }}>
      <Input aria-label="Passkey name" required maxLength={64} value={draft.name} onChange={event => edit({ name: event.target.value })} autoFocus />
      <Button type="submit" variant="primary">Save</Button>
      <Button variant="ghost" onClick={close}>Cancel</Button>
    </form>
  </li>;
  return <li className="passkey" id={"access/" + id} tabIndex={-1} data-current={aimed || undefined} onKeyDown={key}>
    <div><strong>{label}</strong>{current && <Status tone="green">This session</Status>}<code>{id.slice(0, 8)}</code></div>
    <time dateTime={createdAt}><span>Created </span>{date(createdAt)}</time>
    {lastUsedAt ? <time dateTime={lastUsedAt}><span>Last used </span>{date(lastUsedAt)}</time> : <span className="never">Never used</span>}
    <div className="tools">
      <Button ref={rename} variant="ghost" onClick={() => edit({ name: label })}>Rename</Button>
      <ConfirmButton confirm="Confirm" action={() => change(id)}>Revoke</ConfirmButton>
    </div>
  </li>;
}
