import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { moveFocus } from "./keyboard";

type Option<T extends string> = { value: T; count: number };

/** The current category and a chevron, set beside the page's title. It opens a menu of the rest. */
export function CategoryMenu<T extends string>({ options, value, onPick }: {
  options: readonly Option<T>[];
  value: T;
  onPick: (value: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) menu.current!.querySelector<HTMLElement>("[aria-checked=true]")!.focus();
  }, [open]);

  /** Focus goes back to the trigger. After a press it goes quietly: browsers would ring it, as if a key had put it there. */
  const close = (pressed = false) => {
    setOpen(false);
    trigger.current!.toggleAttribute("data-pressed", pressed);
    trigger.current!.focus({ preventScroll: true });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") return close();
    if (moveFocus(event, "button", "y") || event.key.length > 1 || event.key === " " || event.metaKey || event.ctrlKey || event.altKey) return;
    // A letter goes to the next option that starts with it.
    const items = [...event.currentTarget.querySelectorAll("button")];
    const from = items.indexOf(event.target as HTMLButtonElement) + 1;
    [...items.slice(from), ...items.slice(0, from)]
      .find((item) => item.textContent!.toLowerCase().startsWith(event.key.toLowerCase()))?.focus();
  };

  return (
    <div
      className="category"
      // Focus stays inside while it is open. Once it leaves, by Tab or by a press anywhere else, the menu closes.
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      // Safari doesn't focus a button that is pressed, so the press would read as leaving.
      onMouseDown={(event) => event.preventDefault()}
    >
      <button
        ref={trigger}
        type="button"
        className="category-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        onKeyDown={(event) => {
          event.currentTarget.removeAttribute("data-pressed");
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          setOpen(true);
        }}
      >
        <span className="sr-only">Category: </span>
        <span>{value}</span>
        <svg aria-hidden viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="m2 4.25 4 4 4-4" />
        </svg>
      </button>
      <div ref={menu} id={id} role="menu" aria-label="Category" data-open={open} className="category-menu" onKeyDown={onKeyDown}>
        {options.map(({ value: option, count }) => (
          <button
            key={option}
            type="button"
            role="menuitemradio"
            aria-checked={option === value}
            tabIndex={-1}
            onPointerMove={(event) => { if (event.pointerType === "mouse") event.currentTarget.focus({ preventScroll: true }); }}
            onClick={(event) => {
              onPick(option);
              close(event.detail > 0);
            }}
          >
            {option}
            <span aria-hidden>{String(count).padStart(2, "0")}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
