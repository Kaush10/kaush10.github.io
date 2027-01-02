"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { preload } from "react-dom";
import { Arrow } from "@/components/Arrow";
import type { Project, ProductScreen } from "@/content/projects";
import { DraftCover } from "./DraftCover";
import { EASE, useViewportVideo } from "./motion";

type Props = Pick<Project, "title" | "hero" | "frames" | "plates" | "lead" | "closing" | "demo"> & { unwritten?: boolean; children?: ReactNode };

/** Where a picture that has a `narrow` one shows it. */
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

function panOffset(start: number, direction: number, visible: number, total: number) {
  const step = Math.max(1, Math.round(visible / 4));
  return Math.max(0, Math.min(total - visible, start + direction * step));
}

export function ProjectGallery({ title, hero, frames, plates = [], lead, closing, demo, unwritten, children }: Props) {
  const readingLine = useRef<HTMLDivElement>(null);
  const screens = [...(hero ? [{ ...hero, caption: title }] : []), ...frames, ...plates];
  const leadFirst = demo || closing?.heading === "";
  const dialog = useRef<HTMLDialogElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const indexRef = useRef<number | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const [step, setStep] = useState(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const view = useRef<HTMLDivElement>(null);
  const zoomButton = useRef<HTMLButtonElement>(null);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Reading progress bar, updated on scroll without React re-renders.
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

  // Reveal plates, spec strip and chapters once as they enter the viewport.
  useEffect(() => {
    const container = dialog.current?.parentElement;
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

  useLayoutEffect(() => {
    const container = view.current;
    if (!zoom || !container) return;
    container.focus({ preventScroll: true });
    const frame = requestAnimationFrame(() => {
      container.scrollTo(
        zoom.x * container.scrollWidth - container.clientWidth / 2,
        zoom.y * container.scrollHeight - container.clientHeight / 2,
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [zoom]);

  // Animate the inspector sheet on open (skipped for reduced motion).
  const opened = index !== null;
  useLayoutEffect(() => {
    if (!opened || !sheet.current || reducedMotion()) return;
    const anim = sheet.current.animate(
      [
        { opacity: 0, transform: "scale(0.975)" },
        { opacity: 1, transform: "scale(1)" },
      ],
      { duration: 320, easing: EASE },
    );
    return () => anim.cancel();
  }, [opened]);

  // Claim a swipe, or Chrome also goes back a page. React's own touchmove listener is passive.
  useEffect(() => {
    const el = dialog.current!;
    function claim(event: TouchEvent) {
      if (touch.current && Math.abs(event.touches[0].clientX - touch.current.x) > 8) event.preventDefault();
    }
    el.addEventListener("touchmove", claim, { passive: false });
    return () => el.removeEventListener("touchmove", claim);
  }, []);

  function select(next: number) {
    // The dialog still receives keys and swipes during its closing animation.
    if (index !== null && indexRef.current === null) return;
    const wrap = (n: number) => (n + screens.length) % screens.length;
    setZoom(null);
    setStep(index === null ? 0 : Math.sign(next - index));
    indexRef.current = wrap(next);
    setIndex(wrap(next));
    // The page loads its screens lazily, so have the neighbors ready to slide in.
    for (const near of [next - 1, next + 1]) new window.Image().src = screens[wrap(near)].image.src;
  }

  function open(position: number, button: HTMLButtonElement) {
    trigger.current = button;
    select(position);
    if (dialog.current && !dialog.current.open) {
      dialog.current.showModal();
    }
  }

  function toggleZoom(x = .5, y = .5) {
    if (zoom) {
      setZoom(null);
      zoomButton.current?.focus({ preventScroll: true });
      return;
    }
    setZoom({ x, y });
  }

  function finishClose() {
    if (indexRef.current !== null) return;
    if (dialog.current?.open) dialog.current.close();
    setZoom(null);
    setIndex(null);
    trigger.current?.focus({ preventScroll: true });
  }

  function close() {
    if (indexRef.current === null) return;
    indexRef.current = null;
    const panel = sheet.current;
    if (!panel || reducedMotion()) return finishClose();
    const anim = panel.animate(
      [
        { opacity: 1, transform: "scale(1)" },
        { opacity: 0, transform: "scale(0.985)" },
      ],
      { duration: 220, easing: EASE, fill: "forwards" },
    );
    void anim.finished.then(finishClose, finishClose);
  }

  const screen = index === null ? null : screens[index];

  function plate({ image, narrow, alt, video }: ProductScreen, position: number) {
    if (video) return <Clip {...{ video, image, alt }} />;
    const aboveFold = position === 0 && !demo;
    if (aboveFold && !narrow) preload(image.src, { as: "image", fetchPriority: "high" });
    return (
      <button
        type="button"
        data-reveal
        aria-haspopup="dialog"
        aria-label={`Inspect ${title} screen ${position + 1}: ${alt}`}
        className={`plate block w-full cursor-zoom-in overflow-hidden ${upright(image) || "border border-ink/20"}`}
        onClick={(event) => {
          open(position, event.currentTarget);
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
      <ul className="pictures">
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
      <dialog
        ref={dialog}
        className="inspector"
        aria-label={`${title} screens`}
        aria-modal="true"
        onCancel={(event) => { event.preventDefault(); close(); }}
        onClose={event => { if (!event.currentTarget.open) close(); }}
        onClick={(event) => { if (event.target === event.currentTarget) close(); }}
        onKeyDown={(event) => {
          if (index === null || event.defaultPrevented) return;
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
          const dx = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
          const dy = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
          if (!dx && !dy) return;

          const container = view.current;
          if (zoom && container && event.target === container) {
            event.preventDefault();
            container.scrollTo({
              left: panOffset(container.scrollLeft, dx, container.clientWidth, container.scrollWidth),
              top: panOffset(container.scrollTop, dy, container.clientHeight, container.scrollHeight),
              behavior: reducedMotion() || event.repeat ? "instant" : "smooth",
            });
          } else if (dx) {
            event.preventDefault();
            select(index + dx);
          }
        }}
      >
        {screen && index !== null && (
          <div
            ref={sheet}
            className="inspector-sheet"
            onClick={(event) => { if (event.target === event.currentTarget) close(); }}
          >
            <div className="flex items-center justify-between">
              <span aria-live="polite" className="font-mono text-xs">{number(index + 1)} / {number(screens.length)}</span>
              <button type="button" autoFocus onClick={close}>Close <span aria-hidden>×</span></button>
            </div>
            <div
              key={index}
              ref={view}
              className="inspector-view focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
              data-zoom={!!zoom}
              data-step={step}
              tabIndex={zoom ? 0 : undefined}
              role={zoom ? "region" : undefined}
              aria-label={zoom ? "Zoomed screenshot. Use arrow keys to pan." : undefined}
              onClick={(event) => {
                if (!(event.target instanceof HTMLImageElement)) return close();
                const rect = event.target.getBoundingClientRect();
                toggleZoom((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
              }}
              onTouchStart={({ touches }) => {
                // A second finger, 1:1 or a pinched page makes the gesture a pan.
                const swipe = touches.length === 1 && !zoom && window.visualViewport!.scale === 1;
                touch.current = swipe ? { x: touches[0].clientX, y: touches[0].clientY } : null;
              }}
              onTouchCancel={() => { touch.current = null; }}
              onTouchEnd={({ changedTouches }) => {
                if (!touch.current) return;
                const dx = changedTouches[0].clientX - touch.current.x;
                const dy = changedTouches[0].clientY - touch.current.y;
                touch.current = null;
                if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) select(index - Math.sign(dx));
              }}
            >
              <picture className="contents">
                {screen.narrow && <source media={NARROW} srcSet={screen.narrow.src} width={screen.narrow.width} height={screen.narrow.height} />}
                <img src={screen.image.src} width={screen.image.width} height={screen.image.height} alt={screen.alt} loading="eager" decoding="async" draggable={false} />
              </picture>
            </div>
            <div className="inspector-bar">
              <p aria-live="polite">{screen.caption}</p>
              <button ref={zoomButton} type="button" onClick={() => toggleZoom()}>{zoom ? "Fit" : "1:1"}</button>
              {screens.length > 1 && (
                <>
                  <button type="button" aria-label="Previous screen" onClick={() => select(index - 1)}><Arrow direction="left" /></button>
                  <button type="button" aria-label="Next screen" onClick={() => select(index + 1)}><Arrow /></button>
                </>
              )}
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
