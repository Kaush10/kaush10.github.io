import { useEffect, useId, useOptimistic, useRef, useState, useTransition, type RefObject } from "react";
import { Icon } from "@/components/console/icons";
import { ConfirmButton } from "@/components/console/ConfirmButton";
import { Badge, Button, cx, Status } from "@/components/console/ui";
import { explain, SignedOut, unreachable, verifySession, type Lock, type saveLocks } from "@/lib/site-auth";
import { readPlaylists } from "./RackEditor";
import { ChangeRow } from "./ArticleEditor";
import { compare, counted, parseBackup, sections, type Backup, type Change, type Row, type Section } from "./backup";
import styles from "./BackupImport.module.css";
import { dateTime, fileLimit } from "./format";
import type { Actions, Session } from "./Studio";

type Result = { state: "saving" | "restored" | "previous" } | { state: "failed"; why: string };
const completed = (result?: Result) => result?.state === "restored" || result?.state === "previous";

/** How many rows show these changes, which is what the dialog counts. */
const size = (changes: Change[]) => changes.reduce((sum, { rows }) => sum + rows.length, 0);
const listed = new Intl.ListFormat("en");
class Changed extends Error {}

/** It is mounted while open. Nothing is written before the preview has been confirmed. */
export function BackupImport({ ref, known, online, actions, reread, keepLocks, offline, onClose }: {
  ref: RefObject<HTMLDialogElement | null>; online: boolean; actions: Actions;
  /** The pages a snapshot can name. */
  known: Record<string, Lock>;
  /** What is live right now. Nothing, when a later read took over. */
  reread(): Promise<Session | undefined>;
  keepLocks(...args: Parameters<typeof saveLocks>): Promise<void>;
  /** Tells the Console that the Worker is out of reach. */
  offline(): void;
  onClose(): void;
}) {
  const [backup, setBackup] = useState<{ name: string; data: Backup }>();
  /** What was live when the preview was made. */
  const [live, setLive] = useState<Session>();
  const [names, setNames] = useState(new Map<string, string>());
  /** The sections that stay as they are. */
  const [skipped, skip] = useState<Section[]>([]);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [problem, setProblem] = useState<string>();
  const [reading, startReading] = useTransition();
  const [restoring, setRestoring] = useOptimistic(false);
  const picker = useRef<HTMLInputElement>(null);
  const choose = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    ref.current!.showModal();
    choose.current!.focus();
    // Without their names the playlists go by their ids.
    const lookup = new AbortController();
    readPlaylists(lookup.signal).then(lists => setNames(new Map(lists.map(({ id, name }) => [id, name]))), () => {});
    return () => lookup.abort();
  }, [ref]);

  /** Says what went wrong here too, as the toast is behind the dialog. */
  const attempt = (task: () => Promise<string | void>) => actions.run(() => task().catch(error => {
    setProblem(explain(error));
    throw error;
  }));

  // A retry must leave completed writes alone, even if another tab has since edited them.
  function preview(fresh: Session) {
    setLive(fresh);
    setResults(current => Object.fromEntries(Object.keys(current)
      .filter(id => completed(current[id])).map(id => [id, { state: "previous" }])));
  }

  const review = () => attempt(async () => {
    const fresh = await reread();
    if (!fresh) return;
    setProblem(undefined);
    preview(fresh);
  });

  async function read(file: File) {
    try {
      if (file.size > fileLimit) throw new Error("This file is too large to be a console snapshot.");
      const bytes = await file.arrayBuffer();
      let text: string;
      try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
      catch { throw new Error("This file isn’t valid UTF-8."); }
      const data = parseBackup(text, known);
      setBackup({ name: file.name, data });
      setLive(undefined);
      setResults({});
      skip([]);
      await review();
    } catch (error) {
      setBackup(undefined);
      setLive(undefined);
      setProblem(explain(error));
    }
  }

  const pending = ({ id }: Change) => !completed(results[id]);
  const toRestore = (change: Change) => pending(change) && !skipped.includes(change.section);
  const plan = backup && live && compare(backup.data, live, names);
  const left = plan?.changes.filter(toRestore) ?? [];
  const written = ({ id }: Change) => results[id]?.state === "restored";
  const restored = size(plan?.changes.filter(written) ?? []);
  const total = size(left);
  const success = `${plan?.changes.every(change => written(change) || toRestore(change)) ? "Backup" : "Selected sections"} restored. Live within a minute.`;

  async function write(change: Change) {
    if ("data" in change) return actions.write(change.id, change.data, change.apply);
    const routes = "route" in change ? { [change.route]: change.lock } : {};
    return keepLocks(routes, "order" in change ? change.order : undefined, locks => {
      const latest = compare(backup!.data, { ...live!, locks }, names).changes.find(item => item.id === change.id);
      if (JSON.stringify(latest) !== JSON.stringify(change)) throw new Changed();
    });
  }

  /** One at a time. A refused one is reported and the rest go on, but nothing more is sent once the Worker or the session is gone. */
  const restore = () => {
    setRestoring(true);
    return attempt(async () => {
      await verifySession();
      const fresh = await reread();
      if (!fresh) return;
      const current = compare(backup!.data, fresh, names);
      if (JSON.stringify(current.changes.filter(toRestore)) !== JSON.stringify(left)) {
        preview(fresh);
        setProblem(current.changes.length ? "The site changed. Review the updated preview before restoring." : undefined);
        return;
      }
      setProblem(undefined);
      const failed: string[] = [];
      let done = 0;
      const mark = (change: Change, result: Result) => setResults(current => ({ ...current, [change.id]: result }));
      const stopped = () => `Restored ${done} of ${total}, then stopped.`;
      for (const change of left) {
        mark(change, { state: "saving" });
        try {
          await write(change);
          mark(change, { state: "restored" });
          done += change.rows.length;
        } catch (error) {
          if (error instanceof SignedOut) throw new SignedOut(`${stopped()} Sign in again and import the file once more.`);
          if (error instanceof Changed) {
            const fresh = await reread();
            if (fresh) preview(fresh);
            setProblem("The site changed. Review the updated preview before restoring.");
            return;
          }
          mark(change, { state: "failed", why: explain(error) });
          if (unreachable(error)) {
            offline();
            throw new Error(`${stopped()} ${explain(error)}`);
          }
          failed.push(change.title);
        }
      }
      if (failed.length) throw new Error(`Restored ${done} of ${total}. Not restored: ${failed.join(", ")}.`);
      return success;
    });
  };

  const finished = restored > 0 && !total;
  const changed = (Object.keys(sections) as Section[]).map(section => ({ section, changes: plan?.changes.filter(change => change.section === section) ?? [] }))
    .filter(({ changes }) => changes.length);
  const standing = reading ? <Status tone="amber">Comparing with the live site…</Status>
    : restoring ? <Status tone="amber">Restored {restored} of {restored + total}…</Status>
    : problem ? <Status tone="red">{problem}</Status>
    : !online ? <Status tone="red">Offline. Nothing can be restored until the Worker answers.</Status>
    : finished ? <Status tone="green">{success}</Status>
    : plan && (total ? <Status tone="amber">{counted(total, "change")} to restore</Status>
      : changed.length ? <Status tone="off">{plan.changes.some(pending) ? "Nothing selected. Check a section to restore it." : "Only changes made since restore remain."}</Status>
      : <Status tone="green">Everything in this file is already live.</Status>);

  return <dialog ref={ref} className={cx("palette shortcuts", styles.dialog)} aria-labelledby={id} onClose={onClose}
    onCancel={event => { if (restoring) event.preventDefault(); }}
    onClick={event => { if (event.target === event.currentTarget && !restoring) event.currentTarget.close(); }}>
    <header>
      <h2 id={id}>Import backup</h2>
      <Button square variant="ghost" aria-label="Close" disabled={restoring} onClick={() => ref.current!.close()}><Icon name="close" /></Button>
    </header>
    <div className={styles.body} tabIndex={plan ? 0 : undefined} role="region" aria-label="What changes">
      {backup ? <p className={styles.file}><code>{backup.name}</code><span>Exported {dateTime(backup.data.exportedAt)}</span></p>
        : <p>Choose a snapshot that this console exported. It is checked, compared with the live site and shown here before anything is saved.</p>}
      {plan && <>
        <p className={styles.same}>
          Already the same: {listed.format([counted(plan.same.pages, "page"), counted(plan.same.articles, "article"), counted(plan.same.games, "game"), ...plan.same.rack ? ["the CD rack"] : []])}.
          {plan.absent > 0 && ` Not in the file, so left alone: ${counted(plan.absent, "page")}.`}
        </p>
        {changed.map(({ section, changes }) => {
          const on = !skipped.includes(section);
          return <section key={section} aria-label={sections[section]}>
            <label className={styles.section} data-off={!on || undefined}>
              <input type="checkbox" checked={on} disabled={restoring || reading || !changes.some(pending)}
                onChange={() => skip(current => on ? [...current, section] : current.filter(other => other !== section))} />
              <strong>{sections[section]}</strong><span>{on ? counted(size(changes), "change") : "Left as it is"}</span>
            </label>
            {on && <ul>{changes.flatMap(({ id, rows }) => rows.map((row, i) => <Preview key={id + i} row={row} result={results[id]} />))}</ul>}
          </section>;
        })}
      </>}
    </div>
    <footer className={styles.foot}>
      <div role="status">{standing}</div>
      <input ref={picker} type="file" accept=".json,application/json" hidden aria-label="Snapshot file" onChange={event => {
        const file = event.target.files![0];
        // The same file can be picked again once it has been fixed.
        event.target.value = "";
        if (file) startReading(() => read(file));
      }} />
      {finished ? <Button variant="primary" ref={takeOver} onClick={() => ref.current!.close()}>Done</Button> : <>
        <Button ref={choose} variant={plan ? undefined : "primary"} disabled={restoring} onClick={() => { if (!reading) picker.current!.click(); }}>
          {backup ? "Choose another…" : "Choose file…"}
        </Button>
        {backup && (problem || !online) && <Button disabled={restoring || reading} onClick={() => startReading(async () => { await review(); })}>Compare again</Button>}
        {/* Another selection has to be confirmed again. */}
        {changed.length > 0 && <ConfirmButton key={skipped.join()} variant={undefined} confirm={`Confirm ${counted(total, "change")}`} disabled={!online || reading || !total} action={restore}>
          {`Restore ${counted(total, "change")}`}
        </ConfirmButton>}
      </>}
    </footer>
  </dialog>;
}

/** The button that had the focus is gone. A checkbox that has it keeps it. */
function takeOver(button: HTMLButtonElement | null) {
  if (document.activeElement === document.body) button?.focus();
}

function Preview({ row: { title, path, verdict, settings, texts }, result }: { row: Row; result?: Result }) {
  return <li><details className="changes" open>
    <summary>
      <Icon name="down" /><strong>{title}</strong><code>{path}</code>
      {result?.state === "saving" ? <Status tone="amber">Saving</Status> : result?.state === "restored" ? <Status tone="green">Restored</Status>
        : result?.state === "previous" ? <Status tone="amber">Changed since restore</Status>
        : result ? <Status tone="red">Not restored</Status> : <Badge>{verdict}</Badge>}
    </summary>
    {result?.state === "failed" && <p className={styles.why}>{result.why}</p>}
    {settings.length > 0 && <dl>{settings.map(({ label, live, next }, i) => <div key={i}><dt>{label}</dt><dd>{[live, next].filter(Boolean).join(" → ")}</dd></div>)}</dl>}
    {texts.length > 0 && <ul>{texts.map(({ label, live, next }) => <ChangeRow key={label} label={label} from="Live" repo={live} value={next} mode="After restore" />)}</ul>}
  </details></li>;
}
