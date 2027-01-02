"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Arrow } from "@/components/Arrow";
import type { ProductScreen } from "@/content/projects";
import { EASE } from "./motion";
import "./gallery-inspector.css";

type InspectorScreen = ProductScreen & { caption: string };

const NARROW = "(max-width: 699px)";
const number = (n: number) => String(n).padStart(2, "0");

function panOffset(start: number, direction: number, visible: number, total: number) {
  const step = Math.max(1, Math.round(visible / 4));
  return Math.max(0, Math.min(total - visible, start + direction * step));
}

export default function GalleryInspector({
  title,
  screens,
  initialIndex,
  trigger,
  onClose,
}: {
  title: string;
  screens: InspectorScreen[];
  initialIndex: number;
  trigger: HTMLButtonElement | null;
  onClose(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const zoomButton = useRef<HTMLButtonElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const indexRef = useRef<number | null>(initialIndex);
  const [index, setIndex] = useState<number>(initialIndex);
  const [step, setStep] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useLayoutEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
    for (const near of [initialIndex - 1, initialIndex + 1]) {
      new window.Image().src = screens[(near + screens.length) % screens.length].image.src;
    }
    if (!sheet.current || reducedMotion()) return;
    const anim = sheet.current.animate(
      [
        { opacity: 0, transform: "scale(0.975)" },
        { opacity: 1, transform: "scale(1)" },
      ],
      { duration: 320, easing: EASE },
    );
    return () => anim.cancel();
  }, [initialIndex, screens]);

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

  useEffect(() => {
    const el = dialog.current!;
    function claim(event: TouchEvent) {
      if (touch.current && Math.abs(event.touches[0].clientX - touch.current.x) > 8) event.preventDefault();
    }
    el.addEventListener("touchmove", claim, { passive: false });
    return () => el.removeEventListener("touchmove", claim);
  }, []);

  function select(next: number) {
    if (indexRef.current === null) return;
    const wrap = (n: number) => (n + screens.length) % screens.length;
    setZoom(null);
    setStep(Math.sign(next - index));
    indexRef.current = wrap(next);
    setIndex(wrap(next));
    for (const near of [next - 1, next + 1]) new window.Image().src = screens[wrap(near)].image.src;
  }

  function toggleZoom(x = 0.5, y = 0.5) {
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
    trigger?.focus({ preventScroll: true });
    onClose();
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

  const screen = screens[index];

  return (
    <dialog
      ref={dialog}
      className="inspector"
      aria-label={`${title} screens`}
      aria-modal="true"
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClose={(event) => { if (!event.currentTarget.open) close(); }}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
      onKeyDown={(event) => {
        if (event.defaultPrevented) return;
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
    </dialog>
  );
}
