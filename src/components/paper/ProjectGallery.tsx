"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { preload } from "react-dom";
import type { Project, ProductScreen } from "@/content/projects";
import { DraftCover } from "./DraftCover";
import { useViewportVideo } from "./motion";

const GalleryInspector = dynamic(() => import("./GalleryInspector"), { ssr: false });

type Props = Pick<Project, "title" | "hero" | "frames" | "plates" | "lead" | "closing" | "demo"> & { unwritten?: boolean; hasStage?: boolean; children?: ReactNode };

const NARROW = "(max-width: 699px)";

const number = (n: number) => String(n).padStart(2, "0");

function inline(text: string) {
  return text.split(/(`[^`]+`|\[[^\]]+\]\(\/work\/[a-z0-9/-]+\))/g).map((part, i) => {
    if (i % 2 === 0) return part;
    if (part.startsWith("`")) return <code key={i}>{part.slice(1, -1)}</code>;
    const [label, href] = part.slice(1, -1).split("](");
    return <a key={i} className="underline" href={href}>{label}</a>;
  });
}

const upright = ({ width, height }: ProductScreen["image"]) => (height > width ? "portrait" : "");

function Clip({ video, image, alt }: ProductScreen) {
  const player = useRef<HTMLVideoElement>(null);
  useViewportVideo(player);
  return (
    <video ref={player} className={`block h-auto w-full ${upright(image)}`} aria-label={alt}
      src={video} poster={image.src} width={image.width} height={image.height}
      muted loop playsInline controls preload="none" />
  );
}

export function ProjectGallery({ title, hero, frames, plates = [], lead, closing, demo, unwritten, hasStage = Boolean(demo), children }: Props) {
  const readingLine = useRef<HTMLDivElement>(null);
  const picturesList = useRef<HTMLUListElement>(null);
  const screens = [...(hero ? [{ ...hero, caption: title }] : []), ...frames, ...plates];
  const leadFirst = demo || closing?.heading === "";
  const [inspect, setInspect] = useState<{ index: number; trigger: HTMLButtonElement } | null>(null);

  useEffect(() => {
    const line = readingLine.current;
    if (!line) return;
    let frame = 0;
    let maxScroll = 0;
    const update = () => {
      frame = 0;
      const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
      line.style.transform = `scaleX(${ratio})`;
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const measure = () => {
      maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      schedule();
    };
    measure();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(document.documentElement);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", measure, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", measure);
    };
  }, [unwritten]);

  useEffect(() => {
    const container = (unwritten ? picturesList.current : readingLine.current)?.parentElement;
    if (!container) return;
    const targets = container.querySelectorAll<HTMLElement>("[data-reveal]");
    if (!targets.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("revealed");
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.08 },
    );
    for (const el of targets) observer.observe(el);
    return () => observer.disconnect();
  }, [unwritten, screens.length]);

  function plate({ image, narrow, alt, video }: ProductScreen, position: number) {
    if (video) return <Clip {...{ video, image, alt }} />;
    const aboveFold = position === 0 && !hasStage;
    if (aboveFold) {
      if (narrow) {
        preload(narrow.src, { as: "image", media: NARROW, fetchPriority: "high" });
        preload(image.src, { as: "image", media: "(min-width: 700px)", fetchPriority: "high" });
      } else {
        preload(image.src, { as: "image", fetchPriority: "high" });
      }
    }
    return (
      <button
        type="button"
        data-reveal
        aria-haspopup="dialog"
        aria-label={`Inspect ${title} screen ${position + 1}: ${alt}`}
        className={`plate block w-full cursor-zoom-in overflow-hidden ${upright(image) || "border border-ink/20"}`}
        onClick={(event) => {
          setInspect({ index: position, trigger: event.currentTarget });
        }}
      >
        <picture>
          {narrow && <source media={NARROW} srcSet={narrow.src} width={narrow.width} height={narrow.height} />}
          <img
            src={image.src}
            width={image.width}
            height={image.height}
            alt={alt}
            loading={aboveFold ? "eager" : "lazy"}
            decoding="async"
            fetchPriority={aboveFold ? "high" : "low"}
            className="h-auto w-full"
          />
        </picture>
      </button>
    );
  }

  const captioned = (screen: (typeof plates)[number]) => (
    <figure key={screen.image.src}>
      {plate(screen, screens.indexOf(screen))}
      <figcaption>{screen.caption}</figcaption>
    </figure>
  );

  const pictures = (
    <>
      {!hero && <DraftCover />}
      <ul ref={picturesList} className="pictures">
        {screens.map((screen, i) => (
          <li key={screen.image.src}>
            <figure>
              {plate(screen, i)}
              {(!hero || i > 0) && <figcaption>{screen.caption}</figcaption>}
            </figure>
          </li>
        ))}
      </ul>
    </>
  );
  const article = (
    <>
      <div ref={readingLine} aria-hidden className="reading-line" style={{ transform: "scaleX(0)" }} />
      {!leadFirst && (hero ? plate(hero, 0) : <DraftCover />)}
      {children && <div data-reveal className="spec-strip paper-rule">{children}</div>}
      {lead?.split("\n\n").map((text, i) => (
        <p key={i} className={i ? "chapter-copy" : "article-lead"}>{inline(text)}</p>
      ))}
      {leadFirst && hero && plate(hero, 0)}
      {[...frames, ...(closing ? [closing] : [])].map((section, i) => (
        <section className="chapter" key={i}>
          <div data-reveal className="chapter-copy">
            {section.heading && <h2><span aria-hidden>{number(i + 1)} / </span>{section.heading}</h2>}
            <div className="space-y-5">
              {section.paragraphs.map((text, j) => <p key={j}>{inline(text)}</p>)}
            </div>
          </div>
          {frames[i] && (
            <figure>
              {plate(frames[i], hero ? i + 1 : i)}
              <figcaption className="mt-3 text-[13px] text-[#555550] sm:text-sm">{frames[i].caption}</figcaption>
            </figure>
          )}
        </section>
      ))}
      {plates.length > 0 && (
        <div className="more-plates">
          {plates.filter(({ video }) => video).map(captioned)}
          <div className="plate-row">{plates.filter(({ video }) => !video).map(captioned)}</div>
        </div>
      )}
    </>
  );

  return (
    <>
      {unwritten ? pictures : article}
      {inspect && (
        <GalleryInspector
          title={title}
          screens={screens}
          initialIndex={inspect.index}
          trigger={inspect.trigger}
          onClose={() => setInspect(null)}
        />
      )}
    </>
  );
}
