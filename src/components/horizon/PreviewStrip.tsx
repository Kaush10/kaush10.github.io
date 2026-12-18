import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { Preview } from "@/content/previews";

const phases = ["rise", "eclipse", "set"];

export function PreviewStrip({ previews }: { previews: Preview[] }) {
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
      <ul ref={list} className="previews" aria-label="Selected work">
        {previews.map(({ href, title, image, hoverImage }) => (
          <li key={href}>
            <a className="preview-link" href={href}>
              <span className="preview-print">
                <Image src={image} alt="" unoptimized />
                {hoverImage && <Image src={hoverImage} alt="" unoptimized className="preview-alternate" />}
              </span>
              <span className="preview-caption">
                <span className="truncate">{title}</span> <span aria-hidden>{href.startsWith("https:") ? "↗" : "→"}</span>
              </span>
            </a>
          </li>
        ))}
        {phases.slice(0, Math.max(0, 4 - previews.length)).map((phase) => (
          <li key={phase} aria-hidden="true">
            <span className={`preview-print proof proof-${phase}`} />
          </li>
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
