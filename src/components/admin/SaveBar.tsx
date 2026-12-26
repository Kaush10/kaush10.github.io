import { useEffect, useEffectEvent } from "react";
import { Button, ConfirmButton, Status } from "@/components/console/ui";
import { shortcut } from "./Palette";

/** Tells the Console that a workspace holds a draft: for its dot in the menu, and for the warning before the tab closes. */
export function useDirty(dirty: boolean, mark: (dirty: boolean) => void) {
  const tell = useEffectEvent(mark);
  useEffect(() => { tell(dirty); }, [dirty]);
}

/** Stands at the bottom of a workspace while its draft differs from what is saved. ⌘S presses its Save. */
export function SaveBar({ verb, problem, discard, save }: {
  verb: string; problem?: string | false; discard(): void; save(): Promise<unknown>;
}) {
  return <div className="savebar" role="group" aria-label="Unsaved changes">
    <Status tone={problem ? "red" : "amber"} role={problem ? "alert" : undefined}>{problem || "Unsaved changes"}</Status>
    <ConfirmButton confirm="Confirm discard" action={async () => discard()}>Discard</ConfirmButton>
    <Button variant="primary" data-save disabled={!!problem} action={save}>{verb}<kbd aria-hidden>{shortcut("S")}</kbd></Button>
  </div>;
}
