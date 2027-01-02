"use client";

import dynamic from "next/dynamic";
import { useEffect, useEffectEvent, useState } from "react";
import { usePathname } from "next/navigation";
import { openConsole, savedToken } from "@/lib/site-auth";
import "./entrance.css";

const QuickSheet = dynamic(() => import("./QuickSheet"), { ssr: false });

/** How long a still press takes to open. The ring in entrance.css is drawn over the last 550ms of it. */
const HOLD_MS = 900;
/** Further than this and it was a scroll or a drag. */
const SLOP = 10;
const TAPS = 5;
const TAPS_MS = 2000;
const CORNER = { width: 96, height: 72 };
const tapsKey = "site.taps";

/** The face at the top left of every page, or the empty corner it sits in. Never another control. */
function inZone({ target, clientX, clientY }: PointerEvent) {
  const control = (target as Element).closest("a, button, input, textarea, select, dialog, [contenteditable]");
  return control ? control.matches("[data-home-mark]") : clientX < CORNER.width && clientY < CORNER.height;
}

/** Whether this tap is the fifth in two seconds. The first can load the horizon, so the count is kept in the tab. */
function tapped() {
  try {
    const now = Date.now();
    const recent = [...JSON.parse(sessionStorage.getItem(tapsKey) ?? "[]").filter((time: number) => now - time < TAPS_MS), now];
    if (recent.length < TAPS) sessionStorage.setItem(tapsKey, JSON.stringify(recent));
    else sessionStorage.removeItem(tapsKey);
    return recent.length >= TAPS;
  } catch {
    return false;
  }
}

/**
 * The way into the Site Console from any page: hold the face at the top left, tap it
 * five times, or press Cmd/Ctrl+Shift+Period. It puts nothing on the page until a
 * press has lasted 350ms.
 */
export function SecretAdminEntrance() {
  const path = usePathname();
  const [press, setPress] = useState<{ x: number; y: number }>();
  const [open, setOpen] = useState(false);
  const enter = useEffectEvent(() => {
    if (savedToken()) setOpen(true);
    else openConsole();
  });

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal, capture: true };
    let hold: { id: number; x: number; y: number; touch: boolean; timer: number } | undefined;
    // The click that ends the gesture must not also follow the link.
    let swallow = false;
    function release() {
      clearTimeout(hold?.timer);
      hold = undefined;
      setPress(undefined);
    }
    function trigger() {
      release();
      swallow = true;
      enter();
    }

    window.addEventListener("pointerdown", event => {
      release();
      swallow = false;
      const { pointerId: id, clientX: x, clientY: y, pointerType } = event;
      if (!event.isPrimary || event.button || event.ctrlKey || event.metaKey || event.shiftKey || !inZone(event)) return;
      hold = { id, x, y, touch: pointerType !== "mouse", timer: window.setTimeout(trigger, HOLD_MS) };
      setPress({ x, y });
    }, options);
    window.addEventListener("pointermove", event => {
      if (hold?.id === event.pointerId && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > SLOP) release();
    }, options);
    window.addEventListener("pointerup", event => {
      if (hold?.id !== event.pointerId) return;
      release();
      if (tapped()) trigger();
    }, options);
    window.addEventListener("pointercancel", release, options);
    window.addEventListener("blur", release, { signal: controller.signal });
    window.addEventListener("pagehide", release, options);
    window.addEventListener("site-logout", () => setOpen(false), options);
    window.addEventListener("click", event => {
      if (!swallow) return;
      swallow = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, options);
    // Android opens its link menu halfway through a long press. A mouse asked for one.
    window.addEventListener("contextmenu", event => {
      if (hold?.touch) event.preventDefault();
      else release();
    }, options);
    window.addEventListener("keydown", event => {
      swallow = false;
      if (event.code !== "Period" || !event.shiftKey || event.altKey || !(event.metaKey || event.ctrlKey) || event.repeat) return;
      event.preventDefault();
      enter();
    }, options);
    return () => {
      release();
      controller.abort();
    };
  }, [path]);

  return <>
    {press && <svg className="entrance-ring" viewBox="0 0 72 72" style={{ left: press.x, top: press.y }} aria-hidden>
      <circle cx="36" cy="36" r="34" /><circle cx="36" cy="36" r="34" pathLength="1" />
    </svg>}
    {open && <QuickSheet close={() => setOpen(false)} />}
  </>;
}
