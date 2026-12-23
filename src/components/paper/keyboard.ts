import type { KeyboardEvent } from "react";

/** Moves focus through one group of controls and returns the control that took it. */
export function moveFocus(event: KeyboardEvent<HTMLElement>, selector: string, axis: "x" | "y" | "xy") {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>(selector)];
  const index = items.indexOf(event.target as HTMLElement);
  if (index < 0) return;
  const next = {
    Home: 0,
    End: items.length - 1,
    ...axis.includes("x") && { ArrowLeft: index - 1, ArrowRight: index + 1 },
    ...axis.includes("y") && { ArrowUp: index - 1, ArrowDown: index + 1 },
  }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  const item = items.at(next % items.length)!;
  item.focus();
  return item;
}
