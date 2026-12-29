import { useEffect, useRef, type ComponentPropsWithoutRef, type RefObject } from "react";

export function Dialog({ ref, ...props }: ComponentPropsWithoutRef<"dialog"> & { ref: RefObject<HTMLDialogElement | null> }) {
  const backdrop = useRef(false);
  useEffect(() => {
    if (document.activeElement?.closest("#console-nav:popover-open")) {
      document.querySelector<HTMLElement>('[popovertarget="console-nav"]')!.focus();
    }
    ref.current!.showModal();
  }, [ref]);

  return <dialog {...props} ref={ref}
    onPointerDown={event => { backdrop.current = event.target === event.currentTarget; }}
    onPointerUp={event => { backdrop.current &&= event.target === event.currentTarget; }}
    onClick={event => {
      if (backdrop.current && event.target === event.currentTarget) event.currentTarget.requestClose();
    }} />;
}
