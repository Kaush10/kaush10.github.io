import { useRef } from "react";
import { flushSync } from "react-dom";
import { linkLimits, validHref } from "@/content/article-links.mjs";
import { Icon } from "@/components/console/icons";
import { Badge, Button, Field, Input } from "@/components/console/ui";
import { linkText, sameLinks } from "./article-diff";
import type { ArticleLink } from "./github-publish";
import { moveItem, Order } from "./Order";

/** What is wrong with a link first, and in which of its fields. */
function problemWith({ label, href }: ArticleLink): { field: keyof ArticleLink; text: string } | undefined {
  if (!label.trim()) return { field: "label", text: "Add a label" };
  if (label.length > linkLimits.label) return { field: "label", text: `Shorten the label to ${linkLimits.label} characters` };
  if (!href) return { field: "href", text: "Add a URL" };
  if (href.length > linkLimits.href) return { field: "href", text: `Shorten the URL to ${linkLimits.href} characters` };
  if (!validHref(href)) return { field: "href", text: "Use an https:// address, or a path on this site that starts with /" };
}

export function LinksEditor({ links, repo, onChange }: {
  links: ArticleLink[]; repo: ArticleLink[]; onChange(links: ArticleLink[]): void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const edited = !sameLinks(links, repo);

  /** The rows have no ids, so the keyboard is taken to where its link went. */
  function change(next: ArticleLink[], follow: string, at = 0) {
    flushSync(() => onChange(next));
    [...box.current!.querySelectorAll<HTMLElement>(follow)].at(at)!.focus();
  }

  const edit = (index: number, patch: Partial<ArticleLink>) =>
    onChange(links.map((link, i) => i === index ? { ...link, ...patch } : link));

  return <div className="links" role="group" aria-label="Links" ref={box}>
    <p>Links{edited && <Badge>Edited</Badge>}<small className="meter">{links.length} / {linkLimits.count}</small></p>
    {links.length > 0 && <ul>{links.map((link, i) => {
      const name = `link ${i + 1}`;
      const problem = problemWith(link);
      const check = (field: keyof ArticleLink) => problem?.field === field && { "aria-invalid": true, "aria-describedby": `link-${i}-problem` };
      return <li key={i}>
        <Field label="Label">
          <Input aria-label={`Label of ${name}`} value={link.label} {...check("label")}
            onChange={event => edit(i, { label: event.target.value })} />
        </Field>
        <Field label="URL">
          <Input aria-label={`URL of ${name}`} value={link.href} {...check("href")} placeholder="https://"
            inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            onChange={event => edit(i, { href: event.target.value.trim() })} />
        </Field>
        <div className="tools">
          <Order name={name} index={i} count={links.length}
            move={to => change(moveItem(links, i, to), `li:nth-child(${to + 1}) .order button:enabled`, to < i ? 0 : -1)} />
          <Button square variant="ghost" aria-label={`Remove ${name}`} title="Remove"
            onClick={() => change(links.filter((_, at) => at !== i), "[data-add]")}><Icon name="close" /></Button>
        </div>
        {problem && <small id={`link-${i}-problem`}>{problem.text}</small>}
      </li>;
    })}</ul>}
    <Button data-add disabled={links.length === linkLimits.count}
      onClick={() => change([...links, { label: "", href: "" }], "li:last-child input")}><Icon name="plus" />Add link</Button>
    {edited && <div className="default">
      <p><span>Default</span>{linkText(repo) || "No links"}</p>
      <Button variant="ghost" title="Revert Links" onClick={() => change(repo, "[data-add]")}>Revert</Button>
    </div>}
  </div>;
}
