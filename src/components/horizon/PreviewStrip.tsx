import { ProjectCover } from "@/components/paper/LiveStages";
import { useEffect, useRef, useState } from "react";
import type { Preview } from "@/content/previews";

export function PreviewStrip({ previews }: { previews: Preview[] }) {
  const list = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const [hovered, setHovered] = useState<string>();
  const [focused, setFocused] = useState<string>();

  useEffect(() => {
    const row = list.current!;
    const measure = () => {
      const start = row.scrollLeft <= 1;
      const end = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1;
      setEdges((old) => (old.start === start && old.end === end ? old : { start, end }));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    row.addEventListener("scroll", measure);
    return () => {
      observer.disconnect();
      row.removeEventListener("scroll", measure);
    };
  }, []);

  function advance(direction: number) {
    const [first, next] = list.current!.children;
    const step = next.getBoundingClientRect().left - first.getBoundingClientRect().left;
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.current!.scrollBy({ left: direction * step, behavior: instant ? "instant" : "smooth" });
  }

  return (
    <div className="preview-space">
      <ul ref={list} className="previews" data-end={edges.end} onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        const links = Array.from(event.currentTarget.querySelectorAll("a"));
        const index = links.findIndex(link => link === event.target);
        if (index < 0) return;
        event.preventDefault();
        links[index + (event.key === "ArrowRight" ? 1 : -1)]?.focus();
      }} aria-label="Selected work">
        {previews.map(({ slug, title }) => (
          <li key={slug}>
            <a
              className="preview-link"
              href={`/projects/${slug}/`}
              onPointerEnter={event => { if (event.pointerType === "mouse") setHovered(slug); }}
              onPointerLeave={() => setHovered(undefined)}
              onFocus={event => {
                if (!event.currentTarget.matches(":focus-visible")) return;
                setHovered(undefined);
                setFocused(slug);
              }}
              onBlur={() => setFocused(undefined)}
            >
              <ProjectCover slug={slug} active={slug === (hovered ?? focused)} eager={false} />
              <span className="preview-caption">
                <span>{title}</span> <span aria-hidden>→</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      {!(edges.start && edges.end) && (
        <div className="preview-controls">
          <button type="button" disabled={edges.start} aria-label="Previous preview" onClick={() => advance(-1)}>←</button>
          <button type="button" disabled={edges.end} aria-label="Next preview" onClick={() => advance(1)}>→</button>
        </div>
      )}
    </div>
  );
}
