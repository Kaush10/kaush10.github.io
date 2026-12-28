import { useEffect, useEffectEvent, useRef, useState } from "react";
import { articles } from "@/content/article-copy.mjs";
import { Icon } from "@/components/console/icons";
import { Badge, Button, ButtonLink, Card, CopyButton, Count, Search, Status, type Tone } from "@/components/console/ui";
import { ceremony, deviceLabel, publicPage, type Lock } from "@/lib/site-auth";
import type { Actions, Health, Session } from "./Studio";
import { deviceList } from "./Access";
import { dateTime, isHidden, matches, placesOf, routeKey, routeTitle, standing } from "./format";

export const runs = "https://github.com/Kaush10/kaush10.github.io/actions/workflows/deploy.yml";
export type Publish = { tone: Tone; text: string };

export function Overview({ session: { content, devices, locks }, routes, actions: { run, update }, health, publish, published, exportSnapshot, importBackup }: {
  session: Session; routes: Record<string, Lock>; actions: Actions; health: Health; publish(): Promise<void>; published?: Publish; exportSnapshot(): Promise<unknown>; importBackup(): Promise<unknown>;
}) {
  const [query, setQuery] = useState("");
  const all = Object.entries(routes);
  const found = all.filter(([route, lock]) => matches(route, lock, query));
  const locked = all.filter(([, lock]) => lock.locked).length;
  const updated = [content.updatedAt, locks.updatedAt].filter(time => time !== null).sort().at(-1);

  return <>
    {!devices.length && <div className="banner">
      <Icon name="key" />
      <div>
        <h2>Set up Face ID / Touch ID</h2>
        <p>No passkey is registered yet. Add one to unlock pages and sign in here without the passphrase.</p>
      </div>
      <Button variant="primary" action={() => run(async () => {
        const passkeys = deviceList(await ceremony(true, deviceLabel()));
        update(() => ({ devices: passkeys }));
        return "Passkey registered. Use it to sign in next time.";
      })}>Register Passkey on This Device</Button>
    </div>}
    <dl className="stats">
      <div><dt>Worker</dt><dd className="when">
        <Status tone={health.online ? "green" : "red"} role="status">{health.online ? "Connected" : "Offline"}</Status>
        {health.ms !== undefined && <small>{health.ms} ms</small>}
      </dd></div>
      <div><dt>Locked routes</dt><dd>{locked}<small>of {all.length}</small></dd></div>
      <div><dt>Passkeys</dt><dd>{devices.length}<small>registered</small></dd></div>
      <div><dt>Content overrides</dt><dd>{Object.keys(content.articles).length}<small>of {Object.keys(articles).length} articles</small></dd></div>
      <div><dt>Last updated</dt><dd className="when">{updated ? dateTime(updated) : "Never"}</dd></div>
    </dl>
    <Card title="Pages" aside={<><Search label="Filter pages" value={query} onChange={setQuery} />
      <Count found={found.length} of={all.length} />
      <a className="more" href="#pages">Manage pages</a></>}>
      <ul className="routes">
        {found.map(([route, lock]) => <li key={route}>
          <a href={"#pages/" + routeKey(route)} title="Change where it shows"><Status tone={standing(route, lock).tone} /><strong>{routeTitle(route)}</strong></a>
          <span className="badges">
            {placesOf(route).map(([place, name]) => lock[place] && <Badge key={place}>{name === "Landing" ? "Home" : name}</Badge>)}
            {isHidden(route, lock) && <Badge>Hidden</Badge>}
            {lock.locked && <Badge>Locked</Badge>}
            {lock.unwritten && <Badge>Pics only</Badge>}
          </span>
          <span className="tools">
            <CopyButton text={publicPage(route)} label={`Copy ${routeTitle(route)} URL`} />
            <ButtonLink square variant="ghost" href={publicPage(route)} target="_blank" rel="noreferrer" aria-label={`Open ${routeTitle(route)}`} title="Open live page"><Icon name="out" /></ButtonLink>
          </span>
        </li>)}
      </ul>
      {!found.length && <p className="empty">No page matches “{query}”.</p>}
    </Card>
    <Services />
    <Card title="Publish" note="Rebuilds the site from main on GitHub Pages. Text, games and locks saved here are already live without it."
      aside={<Button action={publish}>Trigger Site Publish</Button>}>
      <div className="foot">
        <Status tone={published?.tone ?? "off"} role="status">{published?.text ?? "Nothing requested in this session"}</Status>
        <a className="more" href={runs} target="_blank" rel="noreferrer">Build history <Icon name="out" /></a>
      </div>
    </Card>
    <Card title="Backup" note="One JSON file with the locks, Landing and Work order, articles, World games and CD rack saved on the site. No passkeys, no session, and covers and sounds only as links. Importing one shows what changes in each, and restores the ones you pick."
      aside={<><Button action={importBackup}>Import backup…</Button><Button action={exportSnapshot}>Export snapshot</Button></>} />
  </>;
}

const site = "https://kaushrajesh.com";
/** The Spotify Worker. It tells what is playing at its root and the rack's playlists at `/playlists`, and answers only GET. */
export const spotify = process.env.NEXT_PUBLIC_SPOTIFY_API_URL?.replace(/\/+$/, "");
type Service = { title: string; note?: string; url: string; method?: "GET" | "HEAD"; opaque?: boolean };
const services: Service[] = [
  { title: "kslop", note: "Storefront", url: site + "/kslop/" },
  // It turns away sites it doesn't serve, this one too, so all that can be told from here is that it answered.
  { title: "kslop API", note: "Accounts and saves", url: "https://kslop-api.kaushrajesh.com/auth/session", method: "GET", opaque: true },
  { title: "NIGHTLINE 90", url: site + "/nightline-90/" },
  { title: "Wirt Dash", url: site + "/wirt-dash/" },
  { title: "Fuh You Dev Tycoon", url: site + "/fuhdev/" },
  { title: "Cyberworlds", url: site + "/cyberworlds/" },
  { title: "ThorDDD", url: site + "/ThorDDD/" },
  ...spotify ? [{ title: "Spotify Worker", note: "Now playing and CD Rack", url: spotify, method: "GET" } as const] : [],
];
export type Answer = { tone: Tone; text: string };

export async function reach({ url, method = "HEAD", opaque }: Pick<Service, "url" | "method" | "opaque">, signal: AbortSignal): Promise<Answer> {
  const start = performance.now();
  try {
    const response = await fetch(url, {
      method, mode: opaque ? "no-cors" : "cors",
      credentials: "omit", cache: "no-store", signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    });
    if (!opaque && !response.ok) return { tone: "red", text: String(response.status) };
    return { tone: "green", text: Math.round(performance.now() - start) + " ms" };
  } catch {
    return { tone: "red", text: "No answer" };
  }
}

/** These stand on their own, outside this site's locks. */
function Services() {
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState("");
  const round = useRef<AbortController>(null);
  /** Only the latest round may answer. */
  async function checkAll() {
    round.current?.abort();
    const { signal } = round.current = new AbortController();
    await Promise.all(services.map(async service => {
      const answer = await reach(service, signal);
      if (!signal.aborted) setAnswers(current => ({ ...current, [service.url]: answer }));
    }));
    if (signal.aborted) return;
    setChecking(false);
    setChecked("Checked " + new Date().toLocaleTimeString("en-US", { timeStyle: "short" }));
  }
  const first = useEffectEvent(checkAll);
  useEffect(() => {
    void first();
    return () => round.current?.abort();
  }, []);
  return <Card title="Live services" note="The playable games, kslop and Spotify, checked from this browser. Locks and visibility don’t change them."
    aside={<><small className="checked">{checked}</small><Button aria-label="Check again" aria-busy={checking} onClick={() => {
      setChecking(true);
      void checkAll();
    }}>{checking ? "Checking…" : "Check again"}</Button></>}>
    <ul className="games-up">{services.map(({ title, note, url }) => <li key={url}>
      <a href={url} target="_blank" rel="noreferrer" style={{ outlineOffset: -2 }}>
        <span><strong>{title}</strong><small>{note ?? new URL(url).pathname}</small></span>
        <Status tone={answers[url]?.tone ?? "off"}>{answers[url]?.text ?? "Checking"}</Status><Icon name="out" />
      </a>
    </li>)}</ul>
  </Card>;
}
