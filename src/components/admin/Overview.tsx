import { useState } from "react";
import { articles } from "@/content/article-copy.mjs";
import { Icon } from "@/components/console/icons";
import { Button, Card, Status, type Tone } from "@/components/console/ui";
import { ceremony, deviceLabel, lockPath, send } from "@/lib/site-auth";
import { repository } from "./github-publish";
import type { Actions, Health, Session } from "./Studio";
import { dateTime, routeTitle } from "./format";

const runs = "https://github.com/" + repository + "/actions/workflows/deploy.yml";
type Publish = { tone: Tone; text: string };

export function Overview({ session: { token, content, devices, locks }, actions: { run, update }, health }: {
  session: Session; actions: Actions; health: Health;
}) {
  const [published, setPublished] = useState<Publish>();
  const routes = Object.entries(locks.routes);
  const locked = routes.filter(([, lock]) => lock.locked).length;
  const updated = [content.updatedAt, locks.updatedAt].filter(time => time !== null).sort().at(-1);

  async function publish() {
    const sent = await run(async () => {
      const { configured } = await send("/admin/publish", token);
      setPublished(configured ? { tone: "green", text: "Build requested " + dateTime(new Date().toISOString()) }
        : { tone: "amber", text: "The Worker has no GITHUB_PUBLISH_TOKEN, so nothing was built" });
      return configured ? "Site build requested." : "Publishing is not configured. Saved changes are still live.";
    });
    if (!sent) setPublished({ tone: "red", text: "The last request failed" });
  }

  return <>
    {!devices.length && <div className="banner">
      <Icon name="key" />
      <div>
        <h2>Set up Face ID / Touch ID</h2>
        <p>No passkey is registered yet. Add one to unlock pages and sign in here without the passphrase.</p>
      </div>
      <Button variant="primary" action={() => run(async () => {
        const { passkeys } = await ceremony(token, deviceLabel());
        update(() => ({ devices: passkeys }));
        return "Passkey registered. Use it to sign in next time.";
      })}>Register Passkey on This Device</Button>
    </div>}
    <dl className="stats">
      <div><dt>Worker</dt><dd className="when">
        <Status tone={health.online ? "green" : "red"} role="status">{health.online ? "Connected" : "Offline"}</Status>
        {health.ms !== undefined && <small>{health.ms} ms</small>}
      </dd></div>
      <div><dt>Locked routes</dt><dd>{locked}<small>of {routes.length}</small></dd></div>
      <div><dt>Passkeys</dt><dd>{devices.length}<small>registered</small></dd></div>
      <div><dt>Content overrides</dt><dd>{Object.keys(content.articles).length}<small>of {Object.keys(articles).length} articles</small></dd></div>
      <div><dt>Last updated</dt><dd className="when">{updated ? dateTime(updated) : "Never"}</dd></div>
    </dl>
    <Card title="Routes" aside={<a className="more" href="#access">Manage locks</a>}>
      <ul className="routes">
        {routes.map(([route, lock]) => <li key={route}>
          <a href={lockPath(route)} target="_blank" rel="noreferrer">
            <span><strong>{routeTitle(route)}</strong><code>{lockPath(route)}</code></span>
            <Status tone={lock.locked ? "amber" : "green"}>{lock.locked ? "Locked" : "Public"}</Status>
          </a>
        </li>)}
      </ul>
    </Card>
    <Card title="Publish" note="Rebuilds the site from main on GitHub Pages. Text, games and locks saved here are already live without it."
      aside={<Button action={publish}>Trigger Site Publish</Button>}>
      <div className="foot">
        <Status tone={published?.tone ?? "off"} role="status">{published?.text ?? "Nothing requested in this session"}</Status>
        <a className="more" href={runs} target="_blank" rel="noreferrer">Build history <Icon name="out" /></a>
      </div>
    </Card>
  </>;
}
