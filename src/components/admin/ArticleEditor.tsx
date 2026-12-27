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

type Section = NonNullable<ArticleCopy["closing"]>;
/** `repo` is missing when a saved override has more paragraphs than the repository. `prose` is what an unwritten page leaves out. */
type Text = {
  label: string; value: string; repo?: string; limit: number; optional?: boolean; prose?: boolean;
  edit(copy: ArticleCopy, text: string): void;
};

/** Every text of an article, by section, with what the Worker accepts. Only headings that are empty in the repository can be saved empty. */
function sections(draft: ArticleCopy, base: ArticleCopy): { name?: string; texts: Text[] }[] {
  const section = (name: string, of: (copy: ArticleCopy) => Section, ...caption: Text[]) => {
    const { heading, paragraphs } = of(draft);
    const repo = of(base);
    return { name, texts: [
      { label: name + " heading", value: heading, repo: repo.heading, limit: 300, optional: repo.heading === "", prose: true,
        edit: (copy: ArticleCopy, text: string) => { of(copy).heading = text; } },
      ...caption,
      ...paragraphs.map((value, i) => ({ label: `${name} paragraph ${i + 1}`, value, repo: repo.paragraphs[i], limit: 5000, prose: true,
        edit: (copy: ArticleCopy, text: string) => { of(copy).paragraphs[i] = text; } })),
    ] };
  };
  return [
    { texts: [
      { label: "Headline", value: draft.title, repo: base.title, limit: 200, edit: (copy, text) => { copy.title = text; } },
      { label: "Summary", value: draft.summary, repo: base.summary, limit: 1500, edit: (copy, text) => { copy.summary = text; } },
      { label: "Lead", value: draft.lead, repo: base.lead, limit: 5000, prose: true, edit: (copy, text) => { copy.lead = text; } },
    ] },
    ...draft.frames.map(({ caption }, i) => section("Section " + (i + 1), copy => copy.frames[i],
      { label: `Section ${i + 1} caption`, value: caption, repo: base.frames[i].caption, limit: 1000, edit: (copy, text) => { copy.frames[i].caption = text; } })),
    ...(draft.closing ? [section("Closing", copy => copy.closing!)] : []),
  ];
}

/** A text, marked from the first word that differs from the other one to the last. */
function Marked({ text, other }: { text: string; other: string }) {
  if (!text) return <p><i>Empty</i></p>;
  const [words, others] = [text, other].map(side => side.split(/(\s+)/));
  const shortest = Math.min(words.length, others.length);
  let start = 0;
  while (start < shortest && words[start] === others[start]) start++;
  let end = 0;
  while (end < shortest - start && words.at(-1 - end) === others.at(-1 - end)) end++;
  const last = words.length - end;
  return <p>{words.slice(0, start).join("")}<mark>{words.slice(start, last).join("")}</mark>{words.slice(last).join("")}</p>;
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
  const parts = sections(draft, base);
  const texts = parts.flatMap(part => part.texts);
  const edited = texts.filter(({ value, repo }) => value !== repo);
  const missing = texts.some(({ value, optional }) => !value.trim() && !(optional && value === ""));
  const long = texts.find(({ value, limit }) => value.length > limit);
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

  function field({ label, value, repo, limit, prose, edit }: Text) {
    const changed = value !== repo;
    const change = (text: string) => {
      const next = structuredClone(draft);
      edit(next, text);
      keep(next);
    };
    return <div className="copy" key={label}>
      <Field label={<>
        {label}{changed && <Badge>Edited</Badge>}{prose && unwritten && <Badge>Not on the page</Badge>}
        <small className="meter" data-tone={value.length > limit ? "red" : value.length >= limit * 0.85 ? "amber" : undefined}>{value.length} / {limit}</small>
      </>}>
        <Textarea aria-label={label} rows={Math.max(1, Math.ceil(value.length / 80))} value={value} onChange={event => change(event.target.value)} />
      </Field>
      {changed && repo !== undefined && <div className="default">
        <p><span>Default</span>{repo}</p>
        <Button variant="ghost" title={"Revert " + label} onClick={event => {
          // The button leaves with the edit, so a keyboard goes on from the field.
          if (!event.detail) event.currentTarget.closest(".copy")!.querySelector("textarea")!.focus();
          change(repo);
        }}>Revert</Button>
      </div>}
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
        {edited.length > 0 && <Badge>{edited.length} of {texts.length} fields edited</Badge>}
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
      {edited.length > 0 && <details className="changes">
        <summary><Icon name="down" />Changes vs. repo <Badge>{edited.length}</Badge></summary>
        <ul>{edited.map(({ label, value, repo = "" }) => <li key={label}>
          <h3>{label}</h3>
          <div><small>Repo</small><Marked text={repo} other={value} /></div>
          <div><small>{dirty ? "Draft" : "Live"}</small><Marked text={value} other={repo} /></div>
        </li>)}</ul>
      </details>}
      <div className="copies">
        {parts.map(({ name, texts }) => name ? <fieldset key={name}><legend>{name}</legend>{texts.map(field)}</fieldset> : texts.map(field))}
      </div>
    </Card>
  </div>
  {dirty && <SaveBar verb="Save article" discard={keep} save={save} saving={saving}
    problem={!known ? "Deploy the Worker before saving this article" : missing ? "Fill every required field"
      : !!long && `Shorten the field to ${long.limit} characters`} />}
  </>;
}
