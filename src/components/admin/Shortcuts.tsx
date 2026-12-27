import { useEffect, useId, type RefObject } from "react";
import { Icon } from "@/components/console/icons";
import { Badge, Button } from "@/components/console/ui";
import { shortcut } from "./Palette";

/** It is mounted while open. Closing hands the focus back to what had it. */
export function Shortcuts({ ref, onClose }: { ref: RefObject<HTMLDialogElement | null>; onClose(): void }) {
  const id = useId();
  const keys = [["Command palette", shortcut("K")], ["Save active editor", shortcut("S")], ["Keyboard shortcuts", "?"], ["Close dialog", "Esc"]];

  useEffect(() => { ref.current!.showModal(); }, [ref]);

  return <dialog ref={ref} className="palette shortcuts" aria-labelledby={id} onClose={onClose}
    onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
    <header>
      <h2 id={id}>Keyboard shortcuts</h2>
      <Button square variant="ghost" aria-label="Close" onClick={() => ref.current!.close()}><Icon name="close" /></Button>
    </header>
    <dl>{keys.map(([does, key]) => <div key={does}><dt>{does}</dt><dd><Badge>{key}</Badge></dd></div>)}</dl>
  </dialog>;
}
