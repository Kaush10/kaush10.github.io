"use client";

import { AnimatePresence, motion, useReducedMotion, useScroll } from "motion/react";
import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Project, ProductScreen } from "@/content/projects";
import { DraftCover } from "./DraftCover";
import { glide } from "./motion";

type Props = Pick<Project, "title" | "hero" | "frames" | "lead" | "closing" | "demo"> & { children: ReactNode };

const number = (n: number) => String(n).padStart(2, "0");
const viewport = { once: true, amount: 0.08 };

export function ProjectGallery({ title, hero, frames, lead, closing, demo, children }: Props) {
  const { scrollYProgress } = useScroll();
  const screens = hero ? [{ ...hero, caption: title }, ...frames] : frames;
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const indexRef = useRef<number | null>(null);
  const zoomFrame = useRef<number | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const view = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(false);
  const reduced = useReducedMotion();

  function cancelZoomFrame() {
    if (zoomFrame.current !== null) {
      cancelAnimationFrame(zoomFrame.current);
      zoomFrame.current = null;
    }
  }

  useEffect(() => () => {
    if (zoomFrame.current !== null) {
      cancelAnimationFrame(zoomFrame.current);
      zoomFrame.current = null;
    }
  }, []);

  function select(next: number) {
    cancelZoomFrame();
    setZoom(false);
    if (screens.length === 0) {
      indexRef.current = null;
      setIndex(null);
      return;
    }
    const resolved = ((next % screens.length) + screens.length) % screens.length;
    indexRef.current = resolved;
    setIndex(resolved);
  }

  function open(position: number, button: HTMLButtonElement) {
    if (screens.length === 0) return;
    trigger.current = button;
    select(position);
    if (dialog.current && !dialog.current.open) {
      dialog.current.showModal();
    }
  }

  function toggleZoom(x = .5, y = .5) {
    cancelZoomFrame();
    const nextZoom = !zoom;
    setZoom(nextZoom);
    if (!nextZoom) return;
    const ratioX = Number.isFinite(x) ? x : .5;
    const ratioY = Number.isFinite(y) ? y : .5;
    zoomFrame.current = requestAnimationFrame(() => {
      zoomFrame.current = null;
      const container = view.current;
      if (!container || indexRef.current === null) return;
      container.scrollTo(
        ratioX * container.scrollWidth - container.clientWidth / 2,
        ratioY * container.scrollHeight - container.clientHeight / 2,
      );
    });
  }

  function close() {
    cancelZoomFrame();
    indexRef.current = null;
    setIndex(null);
  }

  const activeIndex = index !== null && index >= 0 && index < screens.length ? index : null;
  const activeScreen = activeIndex !== null ? screens[activeIndex] : null;

  function plate({ image, alt }: ProductScreen, position: number) {
    return (
      <motion.button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Inspect ${title} screen ${position + 1}: ${alt}`}
        className="plate block w-full cursor-zoom-in overflow-hidden border border-ink/20"
        viewport={viewport}
        onViewportEnter={(entry) => entry?.target.classList.add("revealed")}
        onClick={(event) => {
          open(position, event.currentTarget);
        }}
      >
        <Image src={image} alt={alt} unoptimized loading={position ? "lazy" : "eager"} className="h-auto w-full" />
      </motion.button>
    );
  }

  return (
    <>
      <motion.div aria-hidden className="reading-line" style={{ scaleX: scrollYProgress }} />
      {!demo && (hero ? plate(hero, 0) : <DraftCover />)}
      <motion.div
        className="spec-strip paper-rule"
        viewport={viewport}
        onViewportEnter={(entry) => entry?.target.classList.add("revealed")}
      >
        {children}
      </motion.div>
      {lead && <p className="article-lead">{lead}</p>}
      {demo && hero && plate(hero, 0)}
      {[...frames, ...(closing ? [closing] : [])].map((section, i) => (
        <section className="chapter" key={section.heading}>
          <motion.div
            className="chapter-copy"
            viewport={viewport}
            onViewportEnter={entry => entry?.target.classList.add("revealed")}
          >
            <h2><span aria-hidden>{number(i + 1)} / </span>{section.heading}</h2>
            <div className="space-y-5">
              {section.paragraphs.map(text => <p key={text}>{text}</p>)}
            </div>
          </motion.div>
          {frames[i] && (
            <figure>
              {plate(frames[i], hero ? i + 1 : i)}
              <figcaption className="mt-3 text-[13px] text-[#555550] sm:text-sm">{frames[i].caption}</figcaption>
            </figure>
          )}
        </section>
      ))}
      <dialog
        ref={dialog}
        className="inspector"
        aria-label={`${title} screens`}
        aria-modal="true"
        onCancel={(event) => { event.preventDefault(); close(); }}
        onClose={() => { if (indexRef.current !== null) close(); }}
        onClick={(event) => { if (event.target === event.currentTarget) close(); }}
        onKeyDown={(event) => {
          if (activeIndex === null) return;
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            select(activeIndex + (event.key === "ArrowRight" ? 1 : -1));
          }
        }}
      >
        <AnimatePresence onExitComplete={() => {
          if (indexRef.current !== null) return;
          if (dialog.current?.open) dialog.current.close();
          trigger.current?.focus({ preventScroll: true });
        }}>
          {activeScreen !== null && activeIndex !== null && (
            <motion.div
              className="inspector-sheet"
              initial={{ opacity: 0, scale: .975 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: .985 }}
              transition={reduced ? { duration: 0 } : { ...glide, restDelta: .003, restSpeed: .1, opacity: { duration: .32 } }}
              onClick={(event) => { if (event.target === event.currentTarget) close(); }}
            >
              <div className="flex items-center justify-between">
                <span aria-live="polite" className="font-mono text-xs">{number(activeIndex + 1)} / {number(screens.length)}</span>
                <button type="button" autoFocus onClick={close}>Close <span aria-hidden>×</span></button>
              </div>
              <div
                key={activeIndex}
                ref={view}
                className="inspector-view"
                data-zoom={zoom}
                onClick={(event) => {
                  if (!(event.target instanceof HTMLImageElement)) return close();
                  const rect = event.target.getBoundingClientRect();
                  const x = rect.width > 0 ? (event.clientX - rect.left) / rect.width : .5;
                  const y = rect.height > 0 ? (event.clientY - rect.top) / rect.height : .5;
                  toggleZoom(x, y);
                }}
              >
                <Image src={activeScreen.image} alt={activeScreen.alt} loading="eager" unoptimized draggable={false} />
              </div>
              <div className="inspector-bar">
                <p aria-live="polite">{activeScreen.caption}</p>
                <button type="button" onClick={() => toggleZoom()}>{zoom ? "Fit" : "1:1"}</button>
                {screens.length > 1 && (
                  <>
                    <button type="button" aria-label="Previous screen" onClick={() => select(activeIndex - 1)}>←</button>
                    <button type="button" aria-label="Next screen" onClick={() => select(activeIndex + 1)}>→</button>
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </dialog>
    </>
  );
}
