import type { ComponentProps, ElementType } from "react";
import styles from "./home-mark.module.css";

/** The way home from every room, in the same corner of each. `/about/` passes its own kind of link, and has one more at its foot, with another `face`. */
export function HomeMark({ as: Tag = "a", face = "/brand/face.webp", loading, className = "", children, ...props }: ComponentProps<"a"> & { as?: ElementType; face?: string; loading?: "eager" | "lazy" }) {
  return (
    <Tag href="/" aria-label="Home" data-home-mark {...props} className={`${styles.mark} ${className}`}>
      <img src={face} alt="" width={32} height={32} loading={loading} decoding="async" draggable={false} />
      {children}
    </Tag>
  );
}
