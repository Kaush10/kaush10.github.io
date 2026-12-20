import { motion, useReducedMotion, useTransform, type MotionValue } from "motion/react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { Preview } from "@/content/previews";

function Print({ title, slug, progress, index }: Preview & { progress: MotionValue<number>; index: number }) {
  const reduced = useReducedMotion();
  const start = .84 + Math.min(3, index) * .014;
  const y = useTransform(progress, [start, start + .11], [22, 0]);
  const opacity = useTransform(progress, [start, start + .09], [0, 1]);

  return (
    <motion.li style={reduced ? undefined : { y, opacity }}>
      <a className="preview-link" href={`/projects/${slug}/`}>
        <span className="preview-print">
          <Image src={`/prints/${slug}.webp`} width={850} height={548} alt="" unoptimized />
          <Image src={`/prints/${slug}-alt.webp`} width={850} height={548} alt="" unoptimized className="preview-alternate" />
        </span>
        <span className="preview-caption">
          <span className="truncate">{title}</span> <span aria-hidden>→</span>
        </span>
      </a>
    </motion.li>
  );
}

export function PreviewStrip({ previews, progress }: { previews: Preview[]; progress: MotionValue<number> }) {
  const list = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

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
        {previews.map((preview, index) => (
          <Print key={preview.slug} {...preview} progress={progress} index={index} />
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
