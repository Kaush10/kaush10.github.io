import { useRef, useState } from "react";
import { articles } from "@/content/article-copy.mjs";
import { Badge, Button, ButtonLink, Card, Field, Status, Textarea } from "@/components/console/ui";
import { lockPath, publicPage, type Lock } from "@/lib/site-auth";
import type { ArticleCopy } from "./github-publish";
import { bringIntoView } from "./Order";
import type { Actions } from "./Studio";

const defaults: Record<string, ArticleCopy> = articles;
const same = (a: ArticleCopy, b: ArticleCopy) => JSON.stringify(a) === JSON.stringify(b);

type Props = { saved: Record<string, ArticleCopy>; routes: Record<string, Lock>; actions: Actions };

export function ArticleEditor({ saved, routes, actions }: Props) {
  const [slug, select] = useState(Object.keys(defaults)[0]);
  const [drafts, setDrafts] = useState<Record<string, ArticleCopy | undefined>>({});
  /** What a reset took off the site, until the next one. */
  const [removed, setRemoved] = useState<{ slug: string; copy: ArticleCopy }>();
  const editor = useRef<HTMLElement>(null);

  const base = defaults[slug];
  const override = saved[slug];
  // The site ignores an override that no longer has the article's sections.
  const live = override?.frames.length === base.frames.length ? override : base;
  const draft = drafts[slug] ?? live;
  const dirty = !same(draft, live);
  // A Worker deployed before this article was added would refuse it.
  const known = "project:" + slug in routes;

  function keep(copy?: ArticleCopy) {
    setDrafts(current => ({ ...current, [slug]: copy }));
  }

  function write(copy: ArticleCopy | null) {
    return actions.save("articles/" + slug, copy, content => {
      const next = { ...content.articles };
      if (copy) next[slug] = copy;
      else delete next[slug];
      return { ...content, articles: next };
    });
  }

  async function save() {
    if (!await write(same(draft, base) ? null : draft)) return;
    keep();
    setRemoved(undefined);
  }

  async function reset() {
    if (override && !await write(null)) return;
    keep();
    setRemoved(override && { slug, copy: override });
  }

  function field(label: string, original: string, value: string, change: (copy: ArticleCopy, text: string) => void) {
    const edited = value !== original;
    return <div className="copy" key={label}>
      <Field label={<>{label}{edited && <Badge>Edited</Badge>}</>}>
        <Textarea aria-label={label} rows={Math.max(1, Math.ceil(value.length / 80))} value={value} onChange={event => {
          const next = structuredClone(draft);
          change(next, event.target.value);
          keep(next);
        }} />
      </Field>
      {edited && <p><span>Default</span>{original}</p>}
    </div>;
  }

  return <div className="split">
    <Card title="All articles" aside={<Badge>{Object.keys(defaults).length}</Badge>}>
      <ul>{Object.entries(defaults).map(([id, copy]) => <li key={id}>
        <button className="item" aria-pressed={slug === id} onClick={() => { select(id); bringIntoView(editor); }}>
          <span>{copy.title}</span>
          <Status tone={saved[id] ? "green" : "off"}>{saved[id] ? "Live Override" : "Repo Default"}</Status>
        </button>
      </li>)}</ul>
    </Card>
    <Card ref={editor} title={base.title} note={<code>{lockPath("project:" + slug)}</code>}
      aside={<ButtonLink variant="ghost" href={publicPage("project:" + slug)} target="_blank" rel="noreferrer">View page</ButtonLink>}>
      <div className="bar">
        <Status tone={!known ? "red" : dirty ? "amber" : override ? "green" : "off"}>
          {!known ? "The Worker needs a deploy to know this article" : dirty ? "Unsaved changes" : override ? "Live Override" : "Repo Default"}
        </Status>
        {removed?.slug === slug && !dirty && <Button variant="ghost" onClick={() => { keep(removed.copy); setRemoved(undefined); }}>Undo reset</Button>}
        <Button disabled={!override && !dirty} action={reset}>Reset to Default</Button>
        <Button variant="primary" disabled={!known || !dirty} action={save}>Save article</Button>
      </div>
      <div className="copies">
        {field("Headline", base.title, draft.title, (copy, text) => copy.title = text)}
        {field("Summary", base.summary, draft.summary, (copy, text) => copy.summary = text)}
        {field("Lead", base.lead, draft.lead, (copy, text) => copy.lead = text)}
        {[...draft.frames, ...(draft.closing ? [draft.closing] : [])].map((section, i) => {
          const original = base.frames[i] ?? base.closing!;
          const name = draft.frames[i] ? "Section " + (i + 1) : "Closing";
          const part = (copy: ArticleCopy) => copy.frames[i] ?? copy.closing!;
          return <fieldset key={name}>
            <legend>{name}</legend>
            {field(name + " heading", original.heading, section.heading, (copy, text) => part(copy).heading = text)}
            {draft.frames[i] && field(name + " caption", base.frames[i].caption, draft.frames[i].caption,
              (copy, text) => copy.frames[i].caption = text)}
            {section.paragraphs.map((paragraph, j) =>
              field(name + " paragraph " + (j + 1), original.paragraphs[j], paragraph, (copy, text) => part(copy).paragraphs[j] = text))}
          </fieldset>;
        })}
      </div>
    </Card>
  </div>;
}
