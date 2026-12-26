import type { ComponentProps, ElementType } from "react";
import styles from "./home-mark.module.css";

/** The way home from every room, in the same corner of each. `/about/` passes its own kind of link. */
export function HomeMark({ as: Tag = "a", className = "", children, ...props }: ComponentProps<"a"> & { as?: ElementType }) {
  return (
    <Tag href="/" aria-label="Home" {...props} className={`${styles.mark} ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/face.webp" alt="" width={32} height={32} draggable={false} />
      {children}
    </Tag>
  );
}
