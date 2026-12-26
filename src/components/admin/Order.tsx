import type { RefObject } from "react";
import { Icon } from "@/components/console/icons";
import { Button } from "@/components/console/ui";

export function Order({ name, index, count, move }: {
  name: string; index: number; count: number; move(to: number): void;
}) {
  return <div className="order">
    <Button square variant="ghost" disabled={!index} aria-label={`Move ${name} up`} onClick={() => move(index - 1)}><Icon name="up" /></Button>
    <Button square variant="ghost" disabled={index === count - 1} aria-label={`Move ${name} down`} onClick={() => move(index + 1)}><Icon name="down" /></Button>
  </div>;
}

export function moveItem<T>(items: T[], from: number, to: number) {
  const next = items.slice();
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Stacked on a narrow screen, the editor is a long way below the list that picks what it shows. */
export function bringIntoView(editor: RefObject<HTMLElement | null>) {
  if (editor.current!.getBoundingClientRect().top > innerHeight / 2) editor.current!.scrollIntoView();
}
