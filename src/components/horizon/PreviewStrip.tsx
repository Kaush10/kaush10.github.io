import { type MotionValue, useMotionValueEvent } from "motion/react";
import dynamic from "next/dynamic";
import { Arrow } from "@/components/Arrow";
import { useWarmImages } from "@/components/paper/useWarmImages";
import { useCanHover } from "@/components/useCanHover";
import { useScrollEdges } from "@/components/useScrollEdges";
import { useLayoutEffect, useRef, useState } from "react";
import type { Preview } from "@/content/previews";
import { daylightGradient } from "./print-light";

const ProjectStage = dynamic(
  () => import("./PreviewStage").then((m) => m.ProjectStage),
  { ssr: false },
);

/** Every card rests on its print. Its stage from /work/ fades in over it, and plays, while the card is pointed at or has keyboard focus. */
export function PreviewStrip({ previews, progress }: { previews: Preview[]; progress: MotionValue<number> }) {
  const list = useRef<HTMLUListElement>(null);
  const edges = useScrollEdges(list, "x", previews.length);
  const [hovered, setHovered] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const playing = hovered ?? focused;
  // Their light runs on from one to the next, whatever order the Console puts them in.
  const daylight = previews.filter(({ night }) => !night).map(({ slug }) => slug);
  // Scroll snapping follows the card it was on when the order changes, so a row at its start would end up in the middle.
  const order = previews.map(({ slug }) => slug).join();
  useLayoutEffect(() => {
    if (edges.start) list.current!.scrollTo({ left: 0, behavior: "instant" });
  }, [order, edges.start]);

  // The stages come in after the first paint, and never where nothing can point at them.
  const canHover = useCanHover();

  // Leaving Act 3 can hide the strip without firing pointerleave; drop active playback immediately.
  useMotionValueEvent(progress, "change", (p) => {
    if (p <= 0.78 && hovered) setHovered(undefined);
  });

  useWarmImages(list, canHover);

  function advance(direction: number) {
    const [first, next] = list.current!.children;
    const step = next.getBoundingClientRect().left - first.getBoundingClientRect().left;
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.current!.scrollBy({ left: direction * step, behavior: instant ? "instant" : "smooth" });
  }

  return (
    <div className="preview-space">
      <div className="preview-row">
        <div className="preview-heading">
          <h2 id="selected-work" className="horizon-display">Selected work</h2>
          <a href="/work/" aria-label="See more selected work">
            <span>see more</span> <span><Arrow /></span>
          </a>
        </div>
        <ul ref={list} className="previews" data-end={edges.end} onKeyDown={(event) => {
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          const links = Array.from(event.currentTarget.querySelectorAll("a"));
          const index = links.findIndex(link => link === event.target);
          if (index < 0) return;
          event.preventDefault();
          links[index + (event.key === "ArrowRight" ? 1 : -1)]?.focus();
        }} aria-labelledby="selected-work">
          {previews.map(({ slug, title, stageTone, night }) => (
            <li key={slug} data-stage-tone={stageTone}>
              <a
                className="preview-link"
                href={`/work/${slug}/`}
                aria-label={title}
                // Focus can scroll a different card under a stationary pointer.
                onPointerEnter={event => { if (!focused && event.pointerType === "mouse") setHovered(slug); }}
                onPointerMove={event => { if (hovered !== slug && event.pointerType === "mouse") setHovered(slug); }}
                onPointerLeave={() => setHovered(undefined)}
                onFocus={event => {
                  if (!event.currentTarget.matches(":focus-visible")) return;
                  setHovered(undefined);
                  setFocused(slug);
                }}
                onBlur={() => setFocused(undefined)}
              >
                <span className="preview-card" data-active={slug === playing} style={night ? undefined : { background: daylightGradient(daylight.indexOf(slug), daylight.length) }}>
                  <img className="preview-print" src={`/prints/${slug}.webp`} width={850} height={548} alt="" loading="eager" decoding="async" fetchPriority="low" />
                  {canHover && <ProjectStage slug={slug} title={title} active={slug === playing} eager sizes="(orientation: portrait) 74vw, (min-width: 1280px) calc(12vw + 307px), 36vw" />}
                </span>
                <span className="preview-caption">
                  <span>{title}</span> <span><Arrow /></span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
      {previews.length > 1 && !(edges.start && edges.end) && (
        <div className="preview-controls">
          <button type="button" disabled={edges.start} aria-label="Previous preview" onClick={() => advance(-1)}><Arrow direction="left" /></button>
          <button type="button" disabled={edges.end} aria-label="Next preview" onClick={() => advance(1)}><Arrow /></button>
        </div>
      )}
    </div>
  );
}
