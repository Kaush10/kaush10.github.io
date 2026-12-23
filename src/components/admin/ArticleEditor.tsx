import { useState } from "react";
import { articles } from "@/content/article-copy.mjs";
import type { ArticleCopy } from "./github-publish";
import type { Actions } from "./Studio";

const defaults: Record<string, ArticleCopy> = articles;

export function ArticleEditor({ initial, actions }: { initial: Record<string, ArticleCopy>; actions: Actions }) {
  const [slug, select] = useState(Object.keys(defaults)[0]);
  const [drafts, update] = useState(initial);
  const base = defaults[slug];
  const draft = drafts[slug] ?? base;
  const changed = JSON.stringify(draft) !== JSON.stringify(base);

  function edit(change: (copy: ArticleCopy) => void) {
    const next = structuredClone(draft);
    change(next);
    update({ ...drafts, [slug]: next });
  }

  function field(label: string, original: string, value: string, change: (copy: ArticleCopy, text: string) => void) {
    return <div className="compare" data-changed={value !== original} key={label}>
      <label>{label}{value !== original && <em>Edited</em>}
        <textarea aria-label={label} rows={Math.max(2, Math.ceil(value.length / 52))}
          value={value} onChange={e => edit(copy => change(copy, e.target.value))} />
      </label>
      <div><small>Bundled</small><p>{original}</p></div>
    </div>;
  }

  return <>
    <div className="heading">
      <h1>Project copy</h1>
      <button onClick={() => update({ ...drafts, [slug]: base })}>Reset to default</button>
      <button onClick={actions.publish}>Publish</button>
      <button className="primary" onClick={() => actions.save("articles/" + slug, changed ? draft : null)}>Save article</button>
    </div>
    <div className="columns copy">
      <aside>
        <small>Projects / {Object.keys(defaults).length}</small>
        {Object.entries(defaults).map(([id, copy]) =>
          <button aria-pressed={slug === id} key={id} onClick={() => select(id)}>{copy.title}</button>)}
      </aside>
      <article>
        <div className="bar"><small>Live comparison</small><a href={`/projects/${slug}/`} target="_blank" rel="noreferrer">View project ↗</a></div>
        <p>Save to update live text. Publish requests a Pages rebuild from main.</p>
        {field("Headline", base.title, draft.title, (c, text) => c.title = text)}
        {field("Summary", base.summary, draft.summary, (c, text) => c.summary = text)}
        {field("Lead", base.lead, draft.lead, (c, text) => c.lead = text)}
        {[...draft.frames, ...(draft.closing ? [draft.closing] : [])].map((section, i) => {
          const original = base.frames[i] ?? base.closing!;
          const name = draft.frames[i] ? "Section " + (i + 1) : "Closing";
          const part = (copy: ArticleCopy) => copy.frames[i] ?? copy.closing!;
          return <div key={name}>
            {field(name + " heading", original.heading, section.heading, (c, text) => part(c).heading = text)}
            {draft.frames[i] && field(name + " caption", base.frames[i].caption, draft.frames[i].caption,
              (c, text) => c.frames[i].caption = text)}
            {section.paragraphs.map((paragraph, j) =>
              field(name + " paragraph " + (j + 1), original.paragraphs[j], paragraph, (c, text) => part(c).paragraphs[j] = text))}
          </div>;
        })}
      </article>
    </div>
  </>;
}
