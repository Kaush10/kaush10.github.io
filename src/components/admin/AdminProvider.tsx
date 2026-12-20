"use client";

import { lazy, Suspense, useEffect, useEffectEvent, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { tokenKey, verifyToken } from "./github-publish";
import "./admin.css";

const AdminUnlockModal = lazy(() => import("./AdminUnlockModal"));
const EditableArticle = lazy(() => import("./EditableArticle"));

export function AdminProvider() {
  const pathname = usePathname();
  const [token, setToken] = useState("");
  const [open, setOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);

  function close() {
    pending.current?.abort();
    setOpen(false);
    setChecking(false);
    setError("");
  }

  function lock() {
    close();
    setToken("");
    localStorage.removeItem(tokenKey);
  }

  async function unlock(value: string) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setError("");
    setChecking(true);
    try {
      await verifyToken(value, controller.signal);
      if (controller.signal.aborted) return;
      localStorage.setItem(tokenKey, value);
      setToken(value);
      close();
    } catch {
      if (controller.signal.aborted) return;
      setChecking(false);
      setOpen(true);
      setError("Unlock failed. Check GitHub access, your connection and browser storage.");
      try { localStorage.removeItem(tokenKey); } catch { /* Storage is unavailable. */ }
    }
  }

  const resume = useEffectEvent(() => {
    const url = new URL(location.href);
    if (url.searchParams.get("admin") === "0") return;
    if (url.searchParams.get("admin") === "1") {
      url.searchParams.delete("admin");
      history.replaceState(history.state, "", url);
      setOpen(true);
    }
    try {
      const saved = localStorage.getItem(tokenKey);
      if (saved) void unlock(saved);
    } catch { /* Private browsing may disable storage. */ }
  });

  const restore = useEffectEvent((event: PageTransitionEvent) => {
    // Another tab can lock the editor while this document is in the back/forward cache.
    if (event.persisted && token && localStorage.getItem(tokenKey) !== token) setToken("");
  });

  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === "e") {
        event.preventDefault();
        setOpen(true);
      }
    }
    function sync(event: StorageEvent) {
      if (event.key === null || event.key === tokenKey) {
        close();
        setToken("");
      }
    }
    window.addEventListener("keydown", keydown);
    window.addEventListener("storage", sync);
    window.addEventListener("pageshow", restore);
    const frame = requestAnimationFrame(() => resume());
    return () => {
      cancelAnimationFrame(frame);
      pending.current?.abort();
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("storage", sync);
      window.removeEventListener("pageshow", restore);
    };
  }, []);

  const slug = /^\/projects\/([a-z0-9-]+)\/?$/.exec(pathname)?.[1];
  return (
    <Suspense fallback={null}>
      {token ? (
        <EditableArticle key={pathname} slug={slug} token={token} lock={lock} />
      ) : open && (
        <AdminUnlockModal unlock={unlock} close={close} checking={checking} error={error} />
      )}
    </Suspense>
  );
}
