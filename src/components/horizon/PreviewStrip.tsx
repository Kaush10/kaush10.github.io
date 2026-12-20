import { motion, useReducedMotion, useTransform, type MotionValue } from "motion/react";
import { ProjectCover } from "@/components/paper/LiveStages";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Preview } from "@/content/previews";

function Print({ children, progress, index }: { children: ReactNode; progress: MotionValue<number>; index: number }) {
  const reduced = useReducedMotion();
  const start = .84 + Math.min(3, index) * .014;
  const y = useTransform(progress, [start, start + .11], [reduced ? 0 : 22, 0]);
  const opacity = useTransform(progress, [start, start + .09], [reduced ? 1 : 0, 1]);

  return <motion.li style={{ y, opacity }}>{children}</motion.li>;
}

export function PreviewStrip({ previews, progress }: { previews: Preview[]; progress: MotionValue<number> }) {
  const list = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const [hovered, setHovered] = useState<string>();
  const [focused, setFocused] = useState<string>();

  useEffect(() => {
    const row = list.current;
    if (!row || previews.length < 2) return;

    const measure = () => {
      const start = row.scrollLeft <= 1;
      const end = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1;
      setEdges((old) => old.start === start && old.end === end ? old : { start, end });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    row.addEventListener("scroll", measure);
    return () => {
      observer.disconnect();
      row.removeEventListener("scroll", measure);
    };
  }, [previews.length]);

  function advance(direction: number, keyboard: boolean) {
    const row = list.current;
    if (!row || row.children.length < 2) return;
    const [first, next] = row.children;
    const step = next.getBoundingClientRect().left - first.getBoundingClientRect().left;
    const instant = keyboard || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollBy({ left: direction * step, behavior: instant ? "instant" : "smooth" });
  }

  return (
    <div className="preview-space">
      <ul ref={list} className="previews" onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        const links = Array.from(event.currentTarget.querySelectorAll("a"));
        const index = links.findIndex(link => link === event.target);
        if (index < 0) return;
        event.preventDefault();
        links[index + (event.key === "ArrowRight" ? 1 : -1)]?.focus();
      }} aria-label="Selected work">
        {previews.map(({ slug, title }, index) => (
          <Print key={slug} progress={progress} index={index}>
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
                <span className="truncate">{title}</span> <span aria-hidden>→</span>
              </span>
            </a>
          </Print>
        ))}
      </ul>
      {previews.length > 1 && !(edges.start && edges.end) && (
        <div className="preview-controls">
          <button type="button" disabled={edges.start} aria-label="Previous preview" onClick={(e) => advance(-1, e.detail === 0)}>←</button>
          <button type="button" disabled={edges.end} aria-label="Next preview" onClick={(e) => advance(1, e.detail === 0)}>→</button>
        </div>
      )}
    </div>
  );
}
