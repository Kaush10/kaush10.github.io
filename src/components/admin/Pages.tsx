import { useRef, useState, type MouseEvent } from "react";
import { articles } from "@/content/article-copy.mjs";
import { Icon } from "@/components/console/icons";
import { ConfirmButton } from "@/components/console/ConfirmButton";
import { Badge, Button, ButtonLink, Card, Choice, Choices, CopyButton, Count, cx, Input, Search, Status, Switch } from "@/components/console/ui";
import { routeDefaults } from "@/content/locks.mjs";
import { inOrder, lockPath, publicPage, type ListOrder, type Lock, type LockChanges } from "@/lib/site-auth";
import { fits, isHidden, isProject, matches, placesOf, presets, routeKey, routeTitle, standing, writing, type Preset } from "./format";
import { moveItem, Order } from "./Order";
import { useDirty } from "./SaveBar";

type Routes = Record<string, Lock>;
/** Shows the change at once, and takes it back if the Worker refuses it. */
export type Place = (changes: LockChanges, message: string, order?: Partial<ListOrder>) => Promise<boolean>;

const filters = {
  All: () => true,
  Rooms: (route: string) => !isProject(route),
  Work: isProject,
  Public: (route: string, lock: Lock) => !lock.locked && !isHidden(route, lock),
  Hidden: isHidden,
  Locked: (_: string, lock: Lock) => lock.locked,
  Unwritten: (_: string, lock: Lock) => !!lock.unwritten,
  Edited: (route: string, _: Lock, edited: object) => routeKey(route) in edited,
};
type Filter = keyof typeof filters;
const names = Object.keys(filters) as Filter[];

/** `target` is a page that a link pointed at. A filter that would leave it out gives way. `edited` holds the articles whose saved text is live. */
export function Pages({ routes, saved, order, projects: slugs, edited, place: save, target, mark }: {
  routes: Routes; saved: Routes; order: ListOrder; projects: string[]; edited: object; place: Place; target?: string; mark(dirty: boolean): void;
}) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  // An optimistic note can still be refused, or edited again before the save finishes.
  const settled = (route: string, note: string) => note === saved[route].note && note === routes[route].note;
  const drafts = Object.entries(notes).filter(([route, note]) => saved[route] && !settled(route, note));
  useDirty(drafts.some(([route, note]) => !settled(route, note.trim())), mark);
  if (drafts.length !== Object.keys(notes).length) setNotes(Object.fromEntries(drafts));
  const [searching, look] = useState<{ filter: Filter; query: string; kept: string[]; wideAt?: string }>({ filter: "All", query: "", kept: [] });
  const { filter, query, kept, wideAt } = searching;
  const search = useRef<HTMLInputElement>(null);
  const all = Object.keys(routes);

  function narrow(filter: Filter, query: string) {
    look({ filter, query, kept: [] });
    if (target) location.replace("#pages");
  }

  const matching = all.filter(route => kept.includes(route) || (filters[filter](route, routes[route], edited) && matches(route, routes[route], query)));
  const wide = !!target && (target === wideAt || !matching.some(route => routeKey(route) === target));
  const shown = wide ? all : matching;
  const visible = wide ? { filter: "All" as const, query: "" } : { filter, query };
  /** Back from the article returns to this row in the list the user saw. */
  function leave({ metaKey, ctrlKey, shiftKey, altKey }: MouseEvent, key: string) {
    if (metaKey || ctrlKey || shiftKey || altKey) return;
    if (wide) look({ ...searching, wideAt: key });
    location.replace("#pages/" + key);
  }
  // Keep a row under the hand that edits it. Other rows follow refreshes and restores.
  function keep(keys: string[]) {
    look(wide ? { ...searching, wideAt: target }
      : { filter, query, kept: shown.filter(route => kept.includes(route) || keys.includes(route)) });
  }
  function draft(route: string, note: string) {
    if (!kept.includes(route)) keep([route]);
    setNotes(current => ({ ...current, [route]: note }));
  }
  const place: Place = (changes, message) => {
    keep(Object.keys(changes));
    return save(changes, message);
  };
  const count = (test: (route: string, lock: Lock, edited: object) => boolean | undefined) => all.filter(route => test(route, routes[route], edited)).length;
  const projects = count(isProject);
  const tally = [
    [`${count((_, lock) => lock.showOnHome)}/${projects}`, "on Landing"], [`${count((_, lock) => lock.showInProjects)}/${projects}`, "in Work"],
    [`${count((_, lock) => lock.showInNav)}/${all.length - projects}`, "in Nav"], [count(filters.Locked), "Locked"],
    [`${count(filters.Unwritten)}/${projects}`, "Unwritten"],
  ];

  const listed = slugs.filter(slug => routes["project:" + slug]);
  const rows = (title: string, note: string, routesIn: string[]) => {
    const rooms = !isProject(routesIn[0]);
    return <Card title={title} note={note} aside={<>
      {!rooms && <a className="more" href="#pages/order">Change order<Icon name="down" /></a>}
      <Count found={routesIn.length} of={rooms ? all.length - projects : projects} />
    </>}>
      <div className={cx("lanes", rooms ? "rooms" : undefined)} aria-hidden>
        <span>Page</span>{!rooms && <span>Preset</span>}
        <span className="toggles">{placesOf(routesIn[0]).map(([, name]) => <span key={name}>{name}</span>)}<span>Lock</span>{!rooms && <span>Unwritten</span>}</span>
      </div>
      <ul>{routesIn.map(route => <Row key={route} route={route} lock={routes[route]} place={place} current={routeKey(route) === target}
        edited={routeKey(route) in edited} note={notes[route] ?? routes[route].note} draft={draft} leave={leave} />)}</ul>
    </Card>;
  };
  const [found_, foundRooms] = [shown.filter(isProject), shown.filter(route => !isProject(route))];

  return <>
    <div className="finder">
      <Search ref={search} label="Find a page" value={visible.query} onChange={query => narrow(visible.filter, query)} />
      <Count found={shown.length} of={all.length} />
      <Choices label="Filter">{names.map(name => <Choice key={name} pressed={visible.filter === name} onClick={() => narrow(name, visible.query)}>
        {name}<small>{count(filters[name])}</small>
      </Choice>)}</Choices>
    </div>
    <div className="tally">
      <ul aria-label="At a glance">{tally.map(([number, where]) => <li key={where}><strong>{number}</strong>{where}</li>)}</ul>
      <ConfirmButton confirm="Confirm reset" action={() => place(Object.fromEntries(all.map(route => [route, routeDefaults(route)])), "Every page is back to its defaults.")}>
        Reset visibility to defaults
      </ConfirmButton>
    </div>
    {found_.length > 0 && rows("Work", "Landing is the cover row on the front page. Work is every list of projects. Unwritten leaves only the pictures.", found_)}
    {foundRooms.length > 0 && rows("Rooms", "A room out of the nav still opens from its address.", foundRooms)}
    {!shown.length && <p className="none">No {filter === "All" ? "" : filter.toLowerCase() + " "}page matches{query && ` “${query}”`}. <button onClick={() => {
      search.current!.focus();
      narrow("All", "");
    }}>Show all pages</button></p>}
    <div className="orders">
      <ListCard id="pages/order" list="home" note="The cover row on the front page, left to right." {...{ routes, projects: listed, order, save }} />
      <ListCard list="work" note="The list at /work/ before a category is picked." {...{ routes, projects: listed, order, save }} />
    </div>
  </>;
}

const lists = { home: ["Landing", "showOnHome"], work: ["Work", "showInProjects"] } as const;

/** One list of projects, first to last. A hidden one keeps its place for when it shows again. */
function ListCard({ id, list, note, routes, projects, order, save }: {
  id?: string; list: keyof ListOrder; note: string; routes: Routes; projects: string[]; order: ListOrder; save: Place;
}) {
  const [name, place] = lists[list];
  const slugs = inOrder(projects.map(slug => ({ slug })), order[list]).map(({ slug }) => slug);
  const shown = slugs.filter(slug => routes["project:" + slug][place]);

  function move(from: number, to: number) {
    const next = moveItem(slugs, from, to);
    // Back in the site's own order it is saved as that, so a new project takes its own place in it.
    save({}, `${name} order saved.`, { [list]: next.join() === projects.join() ? [] : next });
  }

  return <Card id={id} tabIndex={-1} title={name + " order"} note={note} aside={<ConfirmButton confirm="Confirm reset" disabled={!order[list].length}
    action={() => save({}, `${name} is back to its default order.`, { [list]: [] })}>Reset {name} order</ConfirmButton>}>
    <ol>{slugs.map((slug, i) => {
      const lock = routes["project:" + slug];
      const title = routeTitle("project:" + slug);
      return <li key={slug} data-hidden={!lock[place] || undefined}>
        <code>{lock[place] ? String(shown.indexOf(slug) + 1).padStart(2, "0") : "–"}</code>
        <div><strong>{title}</strong><span>{!lock[place] && <Badge>Hidden</Badge>} {lock.locked && <Badge>Locked</Badge>}</span></div>
        <Order name={`${title} in ${name}`} index={i} count={slugs.length} move={to => move(i, to)} />
      </li>;
    })}</ol>
  </Card>;
}

function Row({ route, lock, place, current, edited, note, draft, leave }: {
  route: string; lock: Lock; place: Place; current: boolean; edited: boolean; note: string; draft(route: string, value: string): void;
  leave(event: MouseEvent, key: string): void;
}) {
  const title = routeTitle(route);
  const key = routeKey(route);
  const { tone, text } = standing(route, lock);
  const turned = writing(route, !lock.unwritten);
  const set = (change: Partial<Lock>, message: string) => place({ [route]: change }, message);

  return <li className={cx("route", isProject(route) ? undefined : "rooms")} id={"pages/" + key} tabIndex={-1} data-current={current || undefined}>
    <div className="name">
      <strong>{title}{lock.unwritten && <Badge>Pics only</Badge>}{edited && <Badge>Edited</Badge>}</strong>
      <span><Status tone={tone}>{text}</Status><code>{lockPath(route)}</code></span>
    </div>
    {isProject(route) && <Choices label={title + " preset"}>{(Object.keys(presets) as Preset[]).map(name =>
      <Choice key={name} pressed={fits(lock, name)} onClick={() => set(presets[name], `${title} is ${name.toLowerCase()}.`)}>{name}</Choice>)}</Choices>}
    <div className="toggles">
      {placesOf(route).map(([setting, name]) => <label key={setting}><span>{name}</span>
        <Switch checked={!!lock[setting]} label={`Show ${title} in ${name}`} onChange={() => set({ [setting]: !lock[setting] },
          lock[setting] ? `${title} is hidden from ${name}.` : `${title} shows in ${name}.`)} /></label>)}
      <label><span>Lock</span>
        <Switch checked={lock.locked} label={"Lock " + title} onChange={() => set({ locked: !lock.locked }, title + (lock.locked ? " is unlocked." : " is locked."))} /></label>
      {isProject(route) && <label><span>Unwritten</span>
        <Switch checked={!!lock.unwritten} label={title + " is unwritten (pics only)"} onChange={() => place(turned.change, turned.message)} /></label>}
    </div>
    <div className="tools">
      {key in articles && <ButtonLink square variant="ghost" href={"#articles/" + key} onClick={event => leave(event, key)} aria-label={`Edit ${title} article`} title="Edit article"><Icon name="article" /></ButtonLink>}
      <CopyButton text={publicPage(route)} label={`Copy ${title} URL`} />
      <ButtonLink square variant="ghost" href={publicPage(route)} target="_blank" rel="noreferrer" aria-label={`Open ${title}`} title="Open live page"><Icon name="out" /></ButtonLink>
    </div>
    {lock.locked && <form action={async () => { await set({ note }, "Lock note saved."); }}>
      <Input aria-label={title + " lock note"} placeholder="Add a note for visitors" maxLength={160}
        value={note} onChange={event => draft(route, event.target.value)}
        onBlur={() => { if (note !== note.trim()) draft(route, note.trim()); }} />
      {note.trim() === lock.note ? <span className="saved">{lock.note && <><Icon name="check" />Saved</>}</span> : <Button type="submit">Save</Button>}
    </form>}
  </li>;
}
