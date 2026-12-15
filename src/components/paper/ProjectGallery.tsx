"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useRef, useState, type ReactNode } from "react";
import type { Project, ProductScreen } from "@/content/projects";
import { DraftCover } from "./DraftCover";
import { glide } from "./motion";

type Props = Pick<Project, "title" | "hero" | "frames"> & { children: ReactNode };

const number = (n: number) => String(n).padStart(2, "0");
const viewport = { once: true, amount: 0.08 };

export function ProjectGallery({ title, hero, frames, children }: Props) {
  const screens = hero ? [{ ...hero, caption: title }, ...frames] : frames;
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState<number | null>(null);
  const view = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(false);
  const reduced = useReducedMotion();

  function select(next: number) {
    setZoom(false);
    setIndex((next + screens.length) % screens.length);
  }

  function toggleZoom(x = .5, y = .5) {
    setZoom(!zoom);
    if (zoom) return;
    requestAnimationFrame(() => {
      const container = view.current;
      if (!container) return;
      container.scrollTo(x * container.scrollWidth - container.clientWidth / 2, y * container.scrollHeight - container.clientHeight / 2);
    });
  }

  function close() {
    setIndex(null);
  }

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
          trigger.current = event.currentTarget;
          select(position);
          dialog.current?.showModal();
        }}
      >
        <Image src={image} alt={alt} unoptimized loading={position ? "lazy" : "eager"} className="h-auto w-full" />
      </motion.button>
    );
  }

  return (
    <>
      {hero ? plate(hero, 0) : <DraftCover />}
      <motion.div
        className="spec-strip paper-rule"
        viewport={viewport}
        onViewportEnter={(entry) => entry?.target.classList.add("revealed")}
      >
        {children}
      </motion.div>
      <div className="mt-10 space-y-10 md:mt-16 md:space-y-16">
        {frames.map((frame, i) => (
          <figure key={frame.image.src}>
            {plate(frame, hero ? i + 1 : i)}
            <figcaption className="mt-3 text-[13px] text-[#555550] sm:text-sm">{frame.caption}</figcaption>
          </figure>
        ))}
      </div>
      <dialog
        ref={dialog}
        className="inspector"
        aria-label={`${title} screens`}
        aria-modal="true"
        onCancel={(event) => { event.preventDefault(); close(); }}
        onKeyDown={(event) => {
          if (index === null) return;
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            select(index + (event.key === "ArrowRight" ? 1 : -1));
          }
        }}
      >
        <AnimatePresence onExitComplete={() => {
          dialog.current?.close();
          trigger.current?.focus({ preventScroll: true });
        }}>
          {index !== null && (
            <motion.div
              className="inspector-sheet"
              initial={{ opacity: 0, scale: .975 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: .985 }}
              transition={reduced ? { duration: 0 } : { ...glide, restDelta: .003, restSpeed: .1, opacity: { duration: .32 } }}
              onClick={(event) => { if (event.target === event.currentTarget) close(); }}
            >
              <div className="flex items-center justify-between">
                <span aria-live="polite" className="font-mono text-xs">{number(index + 1)} / {number(screens.length)}</span>
                <button type="button" autoFocus onClick={close}>Close <span aria-hidden>×</span></button>
              </div>
              <div
                key={index}
                ref={view}
                className="inspector-view"
                data-zoom={zoom}
                onClick={(event) => {
                  if (!(event.target instanceof HTMLImageElement)) return close();
                  const rect = event.target.getBoundingClientRect();
                  toggleZoom((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
                }}
              >
                <Image src={screens[index].image} alt={screens[index].alt} loading="eager" unoptimized draggable={false} />
              </div>
              <div className="inspector-bar">
                <p aria-live="polite">{screens[index].caption}</p>
                <button type="button" onClick={() => toggleZoom()}>{zoom ? "Fit" : "1:1"}</button>
                {screens.length > 1 && (
                  <>
                    <button type="button" aria-label="Previous screen" onClick={() => select(index - 1)}>←</button>
                    <button type="button" aria-label="Next screen" onClick={() => select(index + 1)}>→</button>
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
