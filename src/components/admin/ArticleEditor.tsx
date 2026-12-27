import { useOptimistic, useState } from "react";
import { articles } from "@/content/article-copy.mjs";
import { Icon } from "@/components/console/icons";
import { Badge, Button, ButtonLink, Card, Choice, Choices, ConfirmButton, Field, Status, Textarea } from "@/components/console/ui";
import { lockPath, publicPage, type Lock } from "@/lib/site-auth";
import { standing, writing } from "./format";
import type { ArticleCopy } from "./github-publish";
import type { Place } from "./Pages";
import { SaveBar, useDirty } from "./SaveBar";
import type { Actions } from "./Studio";

const defaults: Record<string, ArticleCopy> = articles;
const same = (a: ArticleCopy, b: ArticleCopy) => JSON.stringify(a) === JSON.stringify(b);

/** Only headings that are empty in the repository can be saved empty. */
function fields({ title, summary, lead, frames, closing }: ArticleCopy, base: ArticleCopy) {
  const text = (value: string, limit: number, optional = false) => ({ value, limit, optional });
  const section = (part: NonNullable<ArticleCopy["closing"]>, original: typeof part) =>
    [text(part.heading, 300, original.heading === ""), ...part.paragraphs.map(p => text(p, 5000))];
  return [text(title, 200), text(summary, 1500), text(lead, 5000),
    ...frames.flatMap((frame, i) => [text(frame.caption, 1000), ...section(frame, base.frames[i])]),
    ...(closing ? section(closing, base.closing!) : [])];
}

type Props = {
  slug: string; saved: Record<string, ArticleCopy>; routes: Record<string, Lock>; place: Place; actions: Actions; mark(dirty: boolean): void;
};

export function ArticleEditor({ slug, saved, routes, place, actions, mark }: Props) {
  const [drafts, setDrafts] = useState<Record<string, ArticleCopy | undefined>>({});
  const [saving, setSaving] = useOptimistic(false);
  /** What a reset took off the site, until the next one. */
  const [removed, setRemoved] = useState<{ slug: string; copy: ArticleCopy }>();

  const base = defaults[slug];
  const override = saved[slug];
  // The site ignores an override that no longer has the article's sections.
  const liveCopy = (id: string) => saved[id]?.frames.length === defaults[id].frames.length ? saved[id] : defaults[id];
  const unsaved = (id: string) => !!drafts[id] && !same(drafts[id], liveCopy(id));
  const live = liveCopy(slug);
  const draft = drafts[slug] ?? live;
  const dirty = unsaved(slug);
  useDirty(Object.keys(drafts).some(unsaved), mark);
  if (drafts[slug] && !dirty && !saving) setDrafts({ ...drafts, [slug]: undefined });
  const original = fields(base, base);
  const current = fields(draft, base);
  const edited = current.filter(({ value }, i) => value !== original[i]?.value).length;
  const missing = current.some(({ value, optional }) => !value.trim() && !(optional && value === ""));
  const long = current.find(({ value, limit }) => value.length > limit);
  // A Worker deployed before this article was added would refuse it.
  const known = "project:" + slug in routes;
  const unwritten = !!routes["project:" + slug]?.unwritten;

  function show(unwritten: boolean) {
    const { change, message } = writing("project:" + slug, unwritten);
    return place(change, message);
  }

  function keep(copy?: ArticleCopy) {
    setDrafts(current => ({ ...current, [slug]: copy }));
  }

  function write(copy: ArticleCopy | null) {
    setSaving(true);
    return actions.save("articles/" + slug, copy, content => {
      const next = { ...content.articles };
      if (copy) next[slug] = copy;
      else delete next[slug];
      return { ...content, articles: next };
    });
  }

  async function save() {
    if (!await write(same(draft, base) ? null : draft)) return;
    // What was typed while it saved is a draft of its own.
    setDrafts(current => current[slug] === draft ? { ...current, [slug]: undefined } : current);
    setRemoved(undefined);
  }

  async function reset() {
    if (override && !await write(null)) return;
    setDrafts(current => current[slug] === drafts[slug] ? { ...current, [slug]: undefined } : current);
    setRemoved(override && { slug, copy: override });
  }

  /** `prose` is what an unwritten page leaves out. */
  function field(label: string, repo: string, value: string, change: (copy: ArticleCopy, text: string) => void, prose = false) {
    const changed = value !== repo;
    return <div className="copy" key={label}>
      <Field label={<>{label}{changed && <Badge>Edited</Badge>}{prose && unwritten && <Badge>Not on the page</Badge>}</>}>
        <Textarea aria-label={label} rows={Math.max(1, Math.ceil(value.length / 80))} value={value} onChange={event => {
          const next = structuredClone(draft);
          change(next, event.target.value);
          keep(next);
        }} />
      </Field>
      {changed && <p><span>Default</span>{repo}</p>}
    </div>;
  }

  const visibility = known && standing("project:" + slug, routes["project:" + slug]);
  return <><div className="split">
    <Card title="All articles" aside={<Badge>{Object.keys(defaults).length}</Badge>}>
      <ul>{Object.entries(defaults).map(([id, copy]) => <li key={id}>
        <button className="item" aria-pressed={slug === id} onClick={() => location.replace("#articles/" + id)}>
          <span>{copy.title}</span>
          {routes["project:" + id]?.unwritten && <Badge>Pics only</Badge>}
          <Status tone={unsaved(id) ? "amber" : saved[id] ? "green" : "off"}>{unsaved(id) ? "Unsaved" : saved[id] ? "Live Override" : "Repo Default"}</Status>
        </button>
      </li>)}</ul>
    </Card>
    <Card id="article" title={base.title} note={<code>{lockPath("project:" + slug)}</code>}
      aside={<>
        {visibility && <a className="more" href={"#pages/" + slug} title="Change where it shows"><Status tone={visibility.tone}>{visibility.text}</Status></a>}
        <ButtonLink variant="ghost" href={publicPage("project:" + slug)} target="_blank" rel="noreferrer">Open live page <Icon name="out" /></ButtonLink>
      </>}>
      <div className="bar">
        <Status tone={!known ? "red" : dirty ? "amber" : override ? "green" : "off"}>
          {!known ? "The Worker needs a deploy to know this article" : dirty ? "Unsaved changes" : override ? "Live Override" : "Repo Default"}
        </Status>
        {edited > 0 && <Badge>{edited} of {original.length} fields edited</Badge>}
        {removed?.slug === slug && !dirty && <Button variant="ghost" onClick={() => { keep(removed.copy); setRemoved(undefined); }}>Undo reset</Button>}
        <ConfirmButton confirm="Confirm reset" disabled={saving || (!override && !dirty)} action={reset}>Reset to Default</ConfirmButton>
      </div>
      {known && <div className="mode" data-unwritten={unwritten || undefined}>
        <div>
          <strong>{unwritten ? "Unwritten (Pics only)" : "Article"}</strong>
          <p>{unwritten ? "The live page shows the headline, summary, pictures and captions. Everything else you save here waits for the article."
            : "The live page shows everything below."}</p>
        </div>
        <Choices label="What the live page shows">
          <Choice pressed={!unwritten} onClick={() => show(false)}>Article</Choice>
          <Choice pressed={unwritten} onClick={() => show(true)}>Pics only</Choice>
        </Choices>
      </div>}
      <div className="copies">
        {field("Headline", base.title, draft.title, (copy, text) => copy.title = text)}
        {field("Summary", base.summary, draft.summary, (copy, text) => copy.summary = text)}
        {field("Lead", base.lead, draft.lead, (copy, text) => copy.lead = text, true)}
        {[...draft.frames, ...(draft.closing ? [draft.closing] : [])].map((section, i) => {
          const repo = base.frames[i] ?? base.closing!;
          const name = draft.frames[i] ? "Section " + (i + 1) : "Closing";
          const part = (copy: ArticleCopy) => copy.frames[i] ?? copy.closing!;
          return <fieldset key={name}>
            <legend>{name}</legend>
            {field(name + " heading", repo.heading, section.heading, (copy, text) => part(copy).heading = text, true)}
            {draft.frames[i] && field(name + " caption", base.frames[i].caption, draft.frames[i].caption,
              (copy, text) => copy.frames[i].caption = text)}
            {section.paragraphs.map((paragraph, j) =>
              field(name + " paragraph " + (j + 1), repo.paragraphs[j], paragraph, (copy, text) => part(copy).paragraphs[j] = text, true))}
          </fieldset>;
        })}
      </div>
    </Card>
  </div>
  {dirty && <SaveBar verb="Save article" discard={keep} save={save} saving={saving}
    problem={!known ? "Deploy the Worker before saving this article" : missing ? "Fill every required field"
      : !!long && `Shorten the field to ${long.limit} characters`} />}
  </>;
}
