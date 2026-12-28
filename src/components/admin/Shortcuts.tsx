import { useEffect, useId, type RefObject } from "react";
import { Icon } from "@/components/console/icons";
import { Badge, Button } from "@/components/console/ui";
import { shortcut } from "./Palette";

/** It is mounted while open. Closing hands the focus back to what had it. */
export function Shortcuts({ ref, onClose }: { ref: RefObject<HTMLDialogElement | null>; onClose(): void }) {
  const id = useId();
  const rows = [
    ["Command palette", shortcut("K")], ["Save active editor", shortcut("S")], ["Sidebar links", "↑", "↓", "Home", "End"],
    ["Open Console from site", shortcut(".", true)], ["Keyboard shortcuts", "?"], ["Close dialog", "Esc"],
  ];

  useEffect(() => { ref.current!.showModal(); }, [ref]);

  return <dialog ref={ref} className="palette shortcuts" aria-labelledby={id} onClose={onClose}
    onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
    <header>
      <h2 id={id}>Keyboard shortcuts</h2>
      <Button square variant="ghost" aria-label="Close" onClick={() => ref.current!.close()}><Icon name="close" /></Button>
    </header>
    <dl>{rows.map(([does, ...keys]) => <div key={does}><dt>{does}</dt><dd>{keys.map(key => <Badge key={key}>{key}</Badge>)}</dd></div>)}</dl>
  </dialog>;
}
