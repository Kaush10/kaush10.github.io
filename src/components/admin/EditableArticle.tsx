import { useEffect, useLayoutEffect, useState } from "react";
import { Button, type Tone } from "@/components/console/ui";
import { AdminBar } from "./AdminBar";
import { articleSurface } from "./article";
import {
  Conflict, draftKey, loadCopy, publishCopy, readDraft, repository,
  type Revision,
} from "./github-publish";

type Props = { slug?: string; token: string; lock: () => void };
type Session = {
  surface: ReturnType<typeof articleSurface>;
  base: Revision;
  draft: Revision | null;
  signal: AbortSignal;
};

const github = "https://github.com/" + repository;

export default function EditableArticle({ slug, token, lock }: Props) {
  const [version, setVersion] = useState(0);
  function reset() {
    if (!slug || !confirm("Discard local changes and restore the latest article?")) return;
    localStorage.removeItem(draftKey(slug));
    setVersion(v => v + 1);
  }
  return <ArticleSession key={version} slug={slug} token={token} lock={lock} reset={reset} />;
}

function ArticleSession({ slug, token, lock, reset }: Props & { reset: () => void }) {
  const [session, setSession] = useState<Session>();
  const [error, setError] = useState("");

  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function start(project: string) {
      const surface = articleSurface(document.querySelector("main article")!);
      const base = await loadCopy(project, token, signal) ?? { copy: surface.copy, sha: null };
      if (signal.aborted) return;
      if (!surface.matches(base.copy)) {
        setError("The article layout has changed. Reload after Pages deploys.");
        return;
      }
      const draft = readDraft(localStorage.getItem(draftKey(project)));
      if (draft && !surface.matches(draft.copy)) {
        setError("The saved draft has a different layout. Reset it to edit this version.");
        return;
      }
      setSession({ surface, base, draft, signal });
    }
    start(slug).catch(() => {
      if (!signal.aborted) setError("Could not read the article or local draft. Check access and retry.");
    });
    return () => controller.abort();
  }, [slug, token]);

  if (!slug || !session) return (
    <AdminBar slug={slug} lock={lock} tone={error ? "red" : "off"}
      status={!slug ? "Open a project to edit" : error ? "Unavailable" : "Loading…"} message={error}>
      {error && slug && <>
        <Button onClick={() => location.reload()}>Retry</Button>
        <Button onClick={reset}>Reset Draft</Button>
      </>}
    </AdminBar>
  );
  return <Editor slug={slug} token={token} lock={lock} reset={reset} {...session} />;
}

function Editor({ slug, token, lock, reset, surface, base, draft, signal }: Required<Props> & Session & { reset: () => void }) {
  const initial = draft?.copy ?? base.copy;
  const [original, setOriginal] = useState({ copy: base.copy, sha: draft ? draft.sha : base.sha });
  const [copy, setCopy] = useState(initial);
  const [saved, setSaved] = useState(draft?.copy);
  const [conflict, setConflict] = useState(!!draft && draft.sha !== base.sha);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [commit, setCommit] = useState("");
  const key = draftKey(slug);
  const json = JSON.stringify(copy);
  const changed = json !== JSON.stringify(original.copy);
  const dirty = json !== JSON.stringify(saved ?? original.copy);
  const revision = { copy, sha: original.sha };
  const containsToken = json.includes(token);

  useLayoutEffect(() => surface.edit(initial, setCopy), [surface, initial]);

  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function save() {
    if (containsToken) return;
    try {
      localStorage.setItem(key, JSON.stringify(revision));
      setSaved(copy);
      setError("");
    } catch {
      setError("Draft could not be saved. Check browser storage.");
    }
  }

  async function publish() {
    const sections = [...copy.frames, ...(copy.closing ? [copy.closing] : [])];
    if (!copy.title || !copy.summary || !copy.lead || copy.frames.some(f => !f.caption)
      || sections.some(s => !s.heading || !s.paragraphs.length || s.paragraphs.some(p => !p))) {
      setError("Fill empty fields and keep at least one paragraph per section.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await publishCopy(slug, token, revision, signal);
      if (signal.aborted) return;
      setOriginal({ copy, sha: result.sha });
      setCommit(result.commit);
      setSaved(undefined);
      localStorage.removeItem(key);
    } catch (err) {
      if (err instanceof Conflict) setConflict(true);
      else setError("Publish not confirmed. Check GitHub and your token before retrying.");
    } finally {
      setBusy(false);
    }
  }

  const status = busy ? "Publishing…" : dirty ? "Unsaved changes" : saved ? "Local Draft Saved" : commit ? "Committed" : "Editing";
  const tone: Tone = error || conflict || containsToken ? "red" : dirty || saved ? "amber" : "green";
  const message = containsToken ? "Remove the token from the article." : error || (conflict ? "GitHub changed. Copy your edits before resetting to the latest version."
    : commit ? <>
      <a href={github + "/commit/" + commit} target="_blank" rel="noreferrer">{commit.slice(0, 7)}</a>
      {" · "}<a href={github + "/actions/workflows/deploy.yml"} target="_blank" rel="noreferrer">Pages deployment ↗</a>
      {" · "}<a href={"/projects/" + slug + "/?admin=0"} target="_blank" rel="noreferrer">View article ↗</a>
    </> : !original.sha ? "Using page text. Publishing creates copy.json. Live updates require the copy migration." : null);

  return (
    <AdminBar slug={slug} status={status} tone={tone} message={message} lock={() => { if (dirty) save(); lock(); }}>
      <Button variant="ghost" disabled={busy || (!saved && !changed && !conflict)} onClick={reset}>Reset Draft</Button>
      <Button disabled={busy || containsToken || !dirty} onClick={save}>Save Draft</Button>
      <Button variant="primary" disabled={busy || containsToken || conflict || !changed} onClick={publish}>Publish Live →</Button>
    </AdminBar>
  );
}
