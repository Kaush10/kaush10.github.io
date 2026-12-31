"use client";

import { lazy, Suspense } from "react";
import type { LockViewProps } from "./LockView";
import styles from "./checking.module.css";

const LockView = lazy(() => import("./LockView"));

export function LazyLockView(props: LockViewProps) {
  return (
    <>
      <meta name="robots" content="noindex" />
      <Suspense fallback={<div role="status" className={styles.checking}>Checking access…</div>}>
        <LockView {...props} />
      </Suspense>
    </>
  );
}
