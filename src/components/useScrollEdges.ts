import { type RefObject, useEffect, useState } from "react";

/** Whether a scroller is at its start and at its end. `content` is anything that changes when its contents do. */
export function useScrollEdges(ref: RefObject<HTMLElement | null>, axis: "x" | "y", content?: unknown) {
  const [edges, setEdges] = useState({ start: true, end: false });

  useEffect(() => {
    const el = ref.current!;
    const measure = () => {
      const [at, view, full] = axis === "x"
        ? [el.scrollLeft, el.clientWidth, el.scrollWidth]
        : [el.scrollTop, el.clientHeight, el.scrollHeight];
      const start = at <= 1;
      const end = at + view >= full - 1;
      setEdges((old) => (old.start === start && old.end === end ? old : { start, end }));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [ref, axis, content]);

  return edges;
}
