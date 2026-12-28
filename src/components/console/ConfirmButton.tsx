"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { Button } from "./ui";

const DISARM_MS = 4000;

/** Asks once more, in place. It disarms by itself when left alone. */
export function ConfirmButton({ confirm, action, children, ...props }: ComponentProps<typeof Button> & { confirm: string; action: () => Promise<unknown> }) {
  const [armed, arm] = useState(false);
  if (armed && props.disabled) arm(false);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => arm(false), DISARM_MS);
    return () => clearTimeout(timer);
  }, [armed]);
  return <Button variant="danger" {...props} data-armed={armed || undefined} onBlur={() => arm(false)}
    onKeyDown={event => {
      if (event.key === "Enter" && event.repeat) event.preventDefault();
      if (event.key === "Escape") arm(false);
    }}
    onClick={() => arm(true)}
    action={armed ? () => { arm(false); return action(); } : undefined}>{armed ? confirm : children}</Button>;
}
