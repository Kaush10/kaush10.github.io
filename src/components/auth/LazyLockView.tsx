"use client";

import dynamic from "next/dynamic";
import type { LockViewProps } from "./LockView";
import styles from "./checking.module.css";

const LockView = dynamic(() => import("./LockView"), {
  ssr: false,
  loading: () => <div role="status" className={styles.checking}>Checking access…</div>,
});

export function LazyLockView(props: LockViewProps) {
  return (
    <>
      <meta name="robots" content="noindex" />
      <LockView {...props} />
    </>
  );
}
