import { useLayoutEffect, useRef } from "react";
import { Arrow } from "@/components/Arrow";
import { useLocked, useUnwritten } from "@/components/useShown";

const TYPE_SIZES = ["lead", "text", "note"];

type Props = { slug: string; role: string; scope: string; category: string; year: string; summary: string };

export function ProjectDetails({ slug, role, scope, category, year, summary }: Props) {
  const text = useRef<HTMLDivElement>(null);
  const locked = useLocked(slug);
  const unwritten = useUnwritten(slug);

  useLayoutEffect(() => {
    const body = text.current!;
    const list = body.closest("ol")!;
    let lastW = -1;
    let lastH = -1;
    const fit = () => {
      const w = list.clientWidth;
      const h = list.clientHeight;
      if (w === lastW && h === lastH) return;
      lastW = w;
      lastH = h;
      if (list.hasAttribute("data-overflows")) list.removeAttribute("data-overflows");
      const size = TYPE_SIZES.find((size) => {
        body.dataset.size = size;
        return body.scrollHeight <= body.clientHeight;
      });
      list.toggleAttribute("data-overflows", !size);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(list);
    return () => {
      observer.disconnect();
      list.removeAttribute("data-overflows");
    };
  }, [summary]);

  return (
    <div className="project-details">
      <dl className="project-facts paper-rule">
        <div><dt>Role</dt><dd>{role}</dd></div>
        <div><dt className="sr-only">Category</dt><dd>{category}</dd></div>
        <div><dt>Scope</dt><dd>{scope}</dd></div>
        <div><dt className="sr-only">Year</dt><dd>{year}</dd></div>
      </dl>
      <div ref={text} className="project-summary">
        {summary.trim().split(/\n+/).map((paragraph, i) => <p key={i}>{paragraph}</p>)}
      </div>
      <div className="project-actions paper-rule">
        {locked && (
          <span className="project-lock">
            <svg aria-hidden viewBox="0 0 12 12" fill="none" stroke="currentColor"><path d="M2.5 5.5h7v5h-7zM4 5.5V3.75a2 2 0 0 1 4 0V5.5" /></svg>
            Locked
          </span>
        )}
        <a className="project-open" href={`/work/${slug}/`}>
          <span>{unwritten ? "View project" : "Open article"}</span> <Arrow direction="out" />
        </a>
      </div>
    </div>
  );
}
