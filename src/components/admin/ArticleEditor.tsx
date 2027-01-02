import { Fragment, memo, useCallback, useId, useMemo, useOptimistic, useState } from "react";
import { articles } from "@/content/article-copy.mjs";
import { validLinks } from "@/content/article-links.mjs";
import { Icon } from "@/components/console/icons";
import { ConfirmButton } from "@/components/console/ConfirmButton";
import { Badge, Button, ButtonLink, Card, Choice, Choices, Count, Field, Search, Status, Textarea } from "@/components/console/ui";
import { lockPath, publicPage, type Lock } from "@/lib/site-auth";
import {
  analyzeArticle, diffMarked, sameArticle, setArticleField, withArticle, withDefaults,
  type ArticleAnalysis, type FieldKey, type MarkedSlices, type TextField,
} from "./article-diff";
import { standing, writing } from "./format";
import type { ArticleCopy, FullArticle } from "./github-publish";
import { LinksEditor } from "./LinksEditor";
import { useNarrow } from "./Narrow";
import { bringIntoView } from "./Order";
import type { Place } from "./Pages";
import { SaveBar, useDirty } from "./SaveBar";
import type { Actions } from "./Studio";

const defaults: Record<string, FullArticle> = articles;
const articleEntries = Object.entries(defaults);

export function revealArticle() {
  const editor = document.getElementById("article")!;
  bringIntoView(editor);
  editor.focus({ preventScroll: true });
}

function MarkedText({ slices }: { slices: MarkedSlices | null }) {
  if (!slices) return <p><i>Empty</i></p>;
  return <p>{slices[0]}<mark>{slices[1]}</mark>{slices[2]}</p>;
}

/** One field, before and after. `from` and `mode` name the two sides. */
export const ChangeRow = memo(function ChangeRow({ label, from = "Repo", repo, value, mode }: { label: string; from?: string; repo: string; value: string; mode: string }) {
  const diff = useMemo(() => diffMarked(repo, value), [repo, value]);
  return <li>
    <h3>{label}</h3>
    <div><small>{from}</small><MarkedText slices={diff.repo} /></div>
    <div><small>{mode}</small><MarkedText slices={diff.draft} /></div>
  </li>;
});

const ChangesPanel = memo(function ChangesPanel({ edited, dirty }: { edited: ArticleAnalysis["edited"]; dirty: boolean }) {
  const [open, setOpen] = useState(false);
  const mode = dirty ? "Draft" : "Live";
  return <details className="changes" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary onClick={event => { event.preventDefault(); setOpen(current => !current); }}>
      <Icon name="down" />Changes vs. repo <Badge>{edited.length}</Badge>
    </summary>
    {open && <ul>{edited.map(({ label, value, repo = "" }) => (
      <ChangeRow key={label} label={label} repo={repo} value={value} mode={mode} />
    ))}</ul>}
  </details>;
});

const ArticleField = memo(function ArticleField({
  label, value, repo, limit, hint, prose, fieldKey, unwritten, onFieldChange,
}: {
  label: string; value: string; repo?: string; limit: number; hint?: string; prose?: boolean;
  fieldKey: FieldKey; unwritten: boolean; onFieldChange(fieldKey: FieldKey, text: string): void;
}) {
  const changed = value !== repo;
  const hintId = useId();
  return <div className="copy">
    <Field label={<>
      {label}{changed && <Badge>Edited</Badge>}{prose && unwritten && <Badge>Not on the page</Badge>}
      <small className="meter" data-tone={value.length > limit ? "red" : value.length >= limit * 0.85 ? "amber" : undefined}>{value.length} / {limit}</small>
    </>}>
      <Textarea aria-label={label} aria-describedby={hint && hintId} rows={Math.max(1, Math.ceil(value.length / 80))} value={value}
        onChange={event => onFieldChange(fieldKey, event.target.value)} />
    </Field>
    {hint && <p className="hint" id={hintId}>{hint}</p>}
    {changed && repo !== undefined && <div className="default">
      <p><span>Default</span>{repo}</p>
      <Button variant="ghost" title={"Revert " + label} onClick={event => {
        // The button leaves with the edit, so a keyboard goes on from the field.
        if (!event.detail) event.currentTarget.closest(".copy")!.querySelector("textarea")!.focus();
        onFieldChange(fieldKey, repo);
      }}>Revert</Button>
    </div>}
  </div>;
});

type Props = {
  slug: string; target?: string; saved: Record<string, ArticleCopy>; routes: Record<string, Lock>; place: Place; actions: Actions; mark(dirty: boolean): void;
};

/** `target` is the article that the address names, until the list is narrowed. */
export function ArticleEditor({ slug, target, saved, routes, place, actions, mark }: Props) {
  const [drafts, setDrafts] = useState<Record<string, FullArticle | undefined>>({});
  const [saving, setSaving] = useOptimistic(false);
  /** What a reset took off the site, until the next one. */
  const [removed, setRemoved] = useState<{ slug: string; copy: FullArticle }>();

  const base = defaults[slug];
  const lives = useMemo(() => Object.fromEntries(articleEntries.map(([id, base]) =>
    [id, saved[id] ? withDefaults(saved[id], base) : base])), [saved]);
  const override = saved[slug];
  const live = lives[slug];
  const draft = drafts[slug] ?? live;
  const dirty = !!drafts[slug] && !sameArticle(drafts[slug], live);

  const unsavedSlugs = useMemo(() => {
    const set = new Set<string>();
    for (const [id, copy] of Object.entries(drafts)) {
      if (copy && !sameArticle(copy, lives[id])) set.add(id);
    }
    return set;
  }, [drafts, lives]);

  useDirty(unsavedSlugs.size > 0, mark);
  if (!saving && unsavedSlugs.size !== Object.keys(drafts).length) {
    setDrafts(Object.fromEntries([...unsavedSlugs].map(id => [id, drafts[id]])));
  }

  const list = useNarrow(articleEntries, {
    active: slug,
    idOf: ([id]) => id,
    words: ([id, copy]) => `${copy.title} ${id}`,
    filters: {
      Edited: ([id]) => !!saved[id],
      Unsaved: ([id]) => unsavedSlugs.has(id),
      "Pics only": ([id]) => !!routes["project:" + id]?.unwritten,
    },
    onNarrow() { if (target) location.replace("#articles"); },
  });
  const listed = list.found.some(([id]) => id === slug);
  const [seen, see] = useState(target);
  if (target !== seen) {
    see(target);
    // A link beats a filter that leaves its article out.
    if (target && !listed) list.widen();
  }
  if (listed && !list.kept.includes(slug)) list.keep(slug);

  const { sections: parts, totalFields, edited, missing, overLimit: long } = useMemo(
    () => analyzeArticle(draft, base),
    [draft, base],
  );
  // A Worker deployed before this article was added would refuse it.
  const known = "project:" + slug in routes;
  const unwritten = !!routes["project:" + slug]?.unwritten;

  function show(unwritten: boolean) {
    const { change, message } = writing("project:" + slug, unwritten);
    return place(change, message);
  }

  function keep(copy?: FullArticle) {
    setDrafts(current => ({ ...current, [slug]: copy }));
  }

  const onFieldChange = useCallback((fieldKey: FieldKey, text: string) => {
    setDrafts(current => {
      const active = current[slug] ?? live;
      const next = setArticleField(active, fieldKey, text);
      return next === active ? current : { ...current, [slug]: next };
    });
  }, [slug, live]);

  function write(copy: ArticleCopy | null) {
    setSaving(true);
    return actions.save("articles/" + slug, copy, content => ({ ...content, articles: withArticle(content.articles, slug, copy) }));
  }

  async function save() {
    if (!await write(sameArticle(draft, base) ? null : draft)) return;
    // What was typed while it saved is a draft of its own.
    setDrafts(current => current[slug] === draft ? { ...current, [slug]: undefined } : current);
    setRemoved(undefined);
  }

  async function reset() {
    if (override && !await write(null)) return;
    setDrafts(current => current[slug] === drafts[slug] ? { ...current, [slug]: undefined } : current);
    setRemoved(override && { slug, copy: withDefaults(override, base) });
  }

  const renderField = (item: TextField) => (
    <ArticleField key={item.label} label={item.label} value={item.value} repo={item.repo}
      limit={item.limit} hint={item.hint} prose={item.prose} fieldKey={item.fieldKey} unwritten={unwritten} onFieldChange={onFieldChange} />
  );

  const visibility = known && standing("project:" + slug, routes["project:" + slug]);
  return <><div className="split">
    <Card title="All articles" aside={<Count found={list.found.length} of={articleEntries.length} />}>
      <div className="within"><Search label="Find an article" value={list.query} onChange={list.search} />{list.pills}</div>
      <ul>{list.found.map(([id, copy]) => {
        const hasUnsaved = unsavedSlugs.has(id);
        return <li key={id}>
          <button className="item" aria-pressed={slug === id} onClick={() => {
            if (target === id) revealArticle();
            else location.replace("#articles/" + id);
          }}>
            <span>{copy.title}</span>
            {routes["project:" + id]?.unwritten && <Badge>Pics only</Badge>}
            <Status tone={hasUnsaved ? "amber" : saved[id] ? "green" : "off"}>{hasUnsaved ? "Unsaved" : saved[id] ? "Live Override" : "Repo Default"}</Status>
          </button>
        </li>;
      })}</ul>
      {!list.found.length && <p className="empty">{list.none("article")}</p>}
    </Card>
    <Card id="article" tabIndex={-1} title={base.title} note={<code>{lockPath("project:" + slug)}</code>}
      aside={<>
        {visibility && <a className="more" href={"#pages/" + slug} title="Change where it shows"><Status tone={visibility.tone}>{visibility.text}</Status></a>}
        <ButtonLink variant="ghost" href={publicPage("project:" + slug)} target="_blank" rel="noreferrer">Open live page <Icon name="out" /></ButtonLink>
      </>}>
      <div className="bar">
        <Status tone={!known ? "red" : dirty ? "amber" : override ? "green" : "off"}>
          {!known ? "The Worker needs a deploy to know this article" : dirty ? "Unsaved changes" : override ? "Live Override" : "Repo Default"}
        </Status>
        {edited.length > 0 && <Badge>{edited.length} of {totalFields} fields edited</Badge>}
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
      {edited.length > 0 && <ChangesPanel edited={edited} dirty={dirty} />}
      <div className="copies">
        {parts.map(({ name, texts }) => name ? <fieldset key={name}><legend>{name}</legend>{texts.map(renderField)}</fieldset> : texts.map(item => <Fragment key={item.fieldKey}>
          {item.fieldKey === "lead" && <LinksEditor links={draft.links} repo={base.links} onChange={links => keep({ ...draft, links })} />}
          {renderField(item)}
        </Fragment>))}
      </div>
    </Card>
  </div>
  {dirty && <SaveBar verb="Save article" discard={keep} save={save} saving={saving}
    problem={!known ? "Deploy the Worker before saving this article" : missing ? "Fill every required field"
      : !validLinks(draft.links) ? "Fix the links"
      : !!long && `Shorten the field to ${long.limit} characters`} />}
  </>;
}
