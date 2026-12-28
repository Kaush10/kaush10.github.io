import { useEffect, useId, useOptimistic, useRef, useState, useTransition, type RefObject } from "react";
import { Icon } from "@/components/console/icons";
import { Badge, Button, ConfirmButton, cx, Status } from "@/components/console/ui";
import { explain, send, SignedOut, unreachable, verifySession, type Lock, type LockChanges } from "@/lib/site-auth";
import { ChangeRow } from "./ArticleEditor";
import { withArticle } from "./article-diff";
import { compare, fileLimit, parseBackup, type Backup, type Change, type Plan } from "./backup";
import styles from "./BackupImport.module.css";
import { dateTime } from "./format";
import type { Actions, Session } from "./Studio";

type Result = { state: "saving" | "restored" } | { state: "failed"; why: string };

const counted = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;

/** It is mounted while open. Nothing is written before the preview has been confirmed. */
export function BackupImport({ ref, known, online, actions, reread, keepLocks, offline, onClose }: {
  ref: RefObject<HTMLDialogElement | null>; online: boolean; actions: Actions;
  /** The pages a snapshot can name. */
  known: Record<string, Lock>;
  /** What is live right now. Nothing, when a later read took over. */
  reread(): Promise<Session | undefined>;
  keepLocks(changes: LockChanges): Promise<void>;
  /** Tells the Console that the Worker is out of reach. */
  offline(): void;
  onClose(): void;
}) {
  const [backup, setBackup] = useState<{ name: string; data: Backup }>();
  const [plan, setPlan] = useState<Plan>();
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
  }, [ref]);

  /** Says what went wrong here too, as the toast is behind the dialog. */
  const attempt = (task: () => Promise<string | void>) => actions.run(() => task().catch(error => {
    setProblem(explain(error));
    throw error;
  }));

  const review = (data: Backup) => attempt(async () => {
    const live = await reread();
    if (!live) return;
    setProblem(undefined);
    setResults({});
    setPlan(compare(data, live));
  });

  async function read(file: File) {
    try {
      if (file.size > fileLimit) throw new Error("This file is larger than 2 MiB, so it isn’t a console snapshot.");
      const bytes = await file.arrayBuffer();
      let text: string;
      try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
      catch { throw new Error("This file isn’t valid UTF-8."); }
      const data = parseBackup(text, known);
      setBackup({ name: file.name, data });
      setPlan(undefined);
      await review(data);
    } catch (error) {
      setBackup(undefined);
      setPlan(undefined);
      setProblem(explain(error));
    }
  }

  const pending = ({ id }: Change) => results[id]?.state !== "restored";
  const left = plan?.changes.filter(pending) ?? [];
  const restored = plan ? plan.changes.length - left.length : 0;

  async function write(change: Change) {
    if ("route" in change) return keepLocks({ [change.route]: change.lock });
    const { slug, copy } = change;
    const { updatedAt } = await send("/admin/articles/" + slug, copy, "PUT");
    actions.update(({ content }) => ({ content: { ...content, updatedAt, articles: withArticle(content.articles, slug, copy) } }));
  }

  /** One at a time. A refused one is reported and the rest go on, but nothing more is sent once the Worker or the session is gone. */
  const restore = () => {
    setRestoring(true);
    return attempt(async () => {
      await verifySession();
      const live = await reread();
      if (!live) return;
      const current = compare(backup!.data, live);
      if (JSON.stringify(current.changes.filter(pending)) !== JSON.stringify(left)) {
        setPlan(current);
        setResults({});
        setProblem(current.changes.length ? "The site changed. Review the updated preview before restoring." : undefined);
        return;
      }
      setProblem(undefined);
      const failed: string[] = [];
      let done = 0;
      const mark = (change: Change, result: Result) => setResults(current => ({ ...current, [change.id]: result }));
      const stopped = () => `Restored ${done} of ${left.length}, then stopped.`;
      for (const change of left) {
        mark(change, { state: "saving" });
        try {
          await write(change);
          mark(change, { state: "restored" });
          done++;
        } catch (error) {
          if (error instanceof SignedOut) throw new SignedOut(`${stopped()} Sign in again and import the file once more.`);
          mark(change, { state: "failed", why: explain(error) });
          if (unreachable(error)) {
            offline();
            throw new Error(`${stopped()} ${explain(error)}`);
          }
          failed.push(change.title);
        }
      }
      if (failed.length) throw new Error(`Restored ${done} of ${left.length}. Not restored: ${failed.join(", ")}.`);
      return "Backup restored. Live within a minute.";
    });
  };

  const finished = plan && plan.changes.length > 0 && !left.length;
  const standing = reading ? <Status tone="amber">Comparing with the live site…</Status>
    : restoring ? <Status tone="amber">Restored {restored} of {plan!.changes.length}…</Status>
    : problem ? <Status tone="red">{problem}</Status>
    : !online ? <Status tone="red">Offline. Nothing can be restored until the Worker answers.</Status>
    : finished ? <Status tone="green">Backup restored. Live within a minute.</Status>
    : plan && <Status tone={left.length ? "amber" : "green"}>{left.length ? counted(left.length, "change") + " to restore" : "Everything in this file is already live."}</Status>;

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
          Already the same: {counted(plan.same.pages, "page")} and {counted(plan.same.articles, "article")}.
          {plan.absent > 0 && ` Not in the file, so left alone: ${counted(plan.absent, "page")}.`}
          {" "}Games and the rack aren’t restored from here.
        </p>
        <ul>{plan.changes.map(change => <Row key={change.id} change={change} result={results[change.id]} />)}</ul>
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
      {finished ? <Button variant="primary" autoFocus onClick={() => ref.current!.close()}>Done</Button> : <>
        <Button ref={choose} variant={plan ? undefined : "primary"} disabled={restoring} onClick={() => { if (!reading) picker.current!.click(); }}>
          {backup ? "Choose another…" : "Choose file…"}
        </Button>
        {backup && (problem || !online) && <Button disabled={restoring || reading} onClick={() => startReading(async () => { await review(backup.data); })}>Compare again</Button>}
        {left.length > 0 && <ConfirmButton variant={undefined} confirm={`Confirm ${counted(left.length, "change")}`} disabled={!online || reading} action={restore}>
          {`Restore ${counted(left.length, "change")}`}
        </ConfirmButton>}
      </>}
    </footer>
  </dialog>;
}

function Row({ change: { title, path, verdict, settings, texts }, result }: { change: Change; result?: Result }) {
  return <li><details className="changes" open>
    <summary>
      <Icon name="down" /><strong>{title}</strong><code>{path}</code>
      {result?.state === "saving" ? <Status tone="amber">Saving</Status> : result?.state === "restored" ? <Status tone="green">Restored</Status>
        : result ? <Status tone="red">Not restored</Status> : <Badge>{verdict}</Badge>}
    </summary>
    {result?.state === "failed" && <p className={styles.why}>{result.why}</p>}
    {settings.length > 0 && <dl>{settings.map(({ label, live, next }) => <div key={label}><dt>{label}</dt><dd>{live} → {next}</dd></div>)}</dl>}
    {texts.length > 0 && <ul>{texts.map(({ label, live, next }) => <ChangeRow key={label} label={label} from="Live" repo={live} value={next} mode="After restore" />)}</ul>}
  </details></li>;
}
