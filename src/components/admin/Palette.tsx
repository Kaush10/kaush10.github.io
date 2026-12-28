import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { articles } from "@/content/article-copy.mjs";
import { Icon, type IconName } from "@/components/console/icons";
import { Badge, Button } from "@/components/console/ui";
import { lockPath, publicPage, type Lock, type LockChanges } from "@/lib/site-auth";
import { fits, isProject, presets, routeKey, routeTitle, standing, state, writing, type Preset } from "./format";

/** Only for what renders after sign-in: the exported page can't know the keyboard. */
export const shortcut = (key: string, shift = false) =>
  (/Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘" + (shift ? "⇧" : "") : "Ctrl " + (shift ? "Shift " : "")) + key;

export type Command = {
  group: "Go to" | "Do" | "Open"; icon: IconName; label: string; hint?: string;
  /** What else it answers to. */
  words?: string;
  /** One of many alike, so it waits until something is typed. */
  quiet?: boolean;
  /** Asks once more, in these words, before it runs. */
  confirm?: string;
  run(): void;
};

/** Everything that a page can be asked to do. */
export function pageCommands(routes: Record<string, Lock>, edited: object, go: (hash: string) => void,
  place: (changes: LockChanges, message: string) => void): Command[] {
  return Object.entries(routes).flatMap(([route, lock]) => {
    const title = routeTitle(route);
    const key = routeKey(route);
    const shared = { hint: standing(route, lock).text, words: `${key} ${lockPath(route)} page settings visibility`, quiet: true };
    const turned = writing(route, !lock.unwritten);
    const verbs: [string, Partial<Lock>, string][] = isProject(route)
      ? (["Private", "Public"] as Preset[]).filter(name => !fits(lock, name))
        .map(name => [`Make ${title} ${name.toLowerCase()}`, presets[name], `${title} is ${name.toLowerCase()}.`])
      : [lock.locked ? [`Unlock ${title}`, { locked: false }, `${title} is unlocked.`] : [`Lock ${title}`, { locked: true }, `${title} is locked.`]];
    return [
      { ...shared, group: "Go to", icon: isProject(route) ? "archive" : "route", label: title, words: `${shared.words} ${state(route, lock)}`, run: () => go("pages/" + key) },
      ...(key in articles ? [{ ...shared, group: "Go to", icon: "article", label: `Edit ${title} article`,
        ...key in edited ? { hint: "Edited", words: shared.words + " edited" } : { hint: undefined }, run: () => go("articles/" + key) } as const] : []),
      ...verbs.map(([label, change, message]) =>
        ({ ...shared, group: "Do", icon: "lock", label, words: `${shared.words} ${change.locked ? "lock" : "unlock"}`, run: () => place({ [route]: change }, message) }) as const),
      ...(isProject(route) ? [{ ...shared, group: "Do", icon: "archive", hint: undefined, words: `${shared.words} unwritten pics only pictures article`,
        label: lock.unwritten ? `Show the ${title} article` : `Make ${title} unwritten`, run: () => place(turned.change, turned.message) } as const] : []),
      { ...shared, group: "Open", icon: "out", label: `Open ${title}`, hint: lockPath(route), run: () => { window.open(publicPage(route), "_blank", "noopener"); } },
    ] satisfies Command[];
  });
}

/** How far a command is from what was typed, or nothing when a word of it isn't there: at the start of a word, inside one, or with letters skipped. */
function distance({ label, words = "" }: Command, typed: string[]) {
  const text = ` ${label} ${words}`.toLowerCase();
  let total = 0;
  for (const word of typed) {
    if (text.includes(" " + word)) continue;
    if (word === "edited") return;
    if (text.includes(word)) { total += 1; continue; }
    const letters = [...word].map(letter => letter.replace(/\W/, "\\$&")).join(".{0,6}?");
    const loose = word.length > 1 && text.match(letters);
    if (!loose) return;
    total += 1 + loose[0].length / word.length;
  }
  return total;
}

const groups = ["Go to", "Do", "Open"] as const;

function find(commands: Command[], query: string) {
  const typed = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = commands.flatMap(command => {
    const at = distance(command, typed);
    return at === undefined || (!typed.length && command.quiet) ? [] : [{ command, at }];
  }).sort((a, b) => a.at - b.at);
  return groups.map(group => ({ group, found: found.filter(({ command }) => command.group === group) }))
    .filter(({ found }) => found.length)
    .sort((a, b) => a.found[0].at - b.found[0].at)
    .map(({ group, found }) => ({ group, commands: found.map(({ command }) => command) }));
}

/** It is mounted while open. Closing hands the focus back before the command runs, as the command may move it. */
export function Palette({ ref, commands, onClose }: { ref: RefObject<HTMLDialogElement | null>; commands: Command[]; onClose(): void }) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState(0);
  const [armed, arm] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const pointer = useRef<MouseEvent>(null);
  const id = useId();
  const results = find(commands, query);
  const flat = results.flatMap(group => group.commands);
  if (picked && picked >= flat.length) pick(0);

  useEffect(() => { ref.current!.showModal(); }, [ref]);

  function pick(index: number) {
    setPicked(index);
    arm(false);
  }

  function run(index: number) {
    const command = flat[index];
    if (command.confirm && (!armed || picked !== index)) {
      setPicked(index);
      return arm(true);
    }
    ref.current!.close();
    command.run();
  }

  function key(event: KeyboardEvent) {
    const steps: Record<string, number> = { ArrowDown: picked + 1, ArrowUp: picked - 1, Home: 0, End: flat.length - 1 };
    if (event.nativeEvent.isComposing || !flat.length) return;
    if (event.key === "Enter" && !event.repeat) run(picked);
    else if (event.key in steps) {
      const index = (steps[event.key] + flat.length) % flat.length;
      pick(index);
      list.current!.querySelectorAll('[role="option"]')[index].scrollIntoView({ block: "nearest" });
    } else return;
    event.preventDefault();
  }

  return <dialog ref={ref} className="palette" aria-label="Go to or do" onClose={onClose}
    onMouseMove={event => { pointer.current = event.nativeEvent; }}
    onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
    <div className="query">
      <Icon name="search" />
      <input role="combobox" aria-label="Go to or do" aria-expanded aria-autocomplete="list" aria-controls={id}
        aria-activedescendant={flat.length ? `${id}-${picked}` : undefined} placeholder="Go to or do" autoFocus
        autoComplete="off" autoCapitalize="off" spellCheck={false} enterKeyHint="go"
        value={query} onChange={event => { setQuery(event.target.value); pick(0); list.current!.scrollTop = 0; }} onKeyDown={key} onBlur={() => arm(false)} />
      <small role="status">{query.trim() && `${flat.length} found`}</small>
      <Button square variant="ghost" aria-label="Close" onClick={() => ref.current!.close()}><Icon name="close" /></Button>
    </div>
    <div ref={list} role="listbox" id={id} aria-label="Commands" onMouseDown={event => event.preventDefault()}>
      {results.map(({ group, commands }) => <div role="group" aria-label={group} key={group}>
        <small aria-hidden>{group}</small>
        {commands.map(command => {
          const index = flat.indexOf(command);
          return <div role="option" id={`${id}-${index}`} key={index} aria-selected={index === picked}
            data-armed={(armed && index === picked) || undefined}
            onMouseMove={event => {
              // WebKit sends mousemove when a keyboard scroll moves the list under a stationary pointer.
              const last = pointer.current;
              const moved = last ? last.clientX !== event.clientX || last.clientY !== event.clientY : event.movementX || event.movementY;
              if (moved && index !== picked) pick(index);
            }} onClick={() => run(index)}>
            <Icon name={command.icon} /><span>{armed && index === picked ? command.confirm : command.label}</span>
            {command.hint && <code>{command.hint}</code>}
            {index === picked && <Badge>↵</Badge>}
          </div>;
        })}
      </div>)}
      {!flat.length && <p>Nothing matches “{query}”.</p>}
    </div>
    <footer aria-hidden><span><Badge>↑↓</Badge>Move</span><span><Badge>↵</Badge>Run</span><span><Badge>esc</Badge>Close</span></footer>
  </dialog>;
}
