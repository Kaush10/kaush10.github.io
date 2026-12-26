import { useEffect, useRef } from "react";
import { Icon } from "@/components/console/icons";
import { Button, cx, Field, Input, scope } from "@/components/console/ui";
import { repository } from "./github-publish";

type Props = {
  unlock: (value: string) => void;
  close: () => void;
  checking: boolean;
  error: string;
};

export default function AdminUnlockModal({ unlock, close, checking, error }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    input.current?.focus();
    return () => modal.close();
  }, []);

  return (
    <dialog ref={dialog} className={cx(scope, "admin-modal")} aria-labelledby="unlock-title" onCancel={close}>
      <form onSubmit={event => {
        event.preventDefault();
        const field = input.current!;
        if (!checking && field.value.trim()) unlock(field.value.trim());
        field.value = "";
      }}>
        <span className="admin-glyph"><Icon name="lock" /></span>
        <h2 id="unlock-title">Unlock the article editor</h2>
        <p>Use a fine-grained GitHub token for <code>{repository}</code> only, with read and write access to Contents.</p>
        <Field label="Personal access token"><Input ref={input} type="password" autoComplete="off" required disabled={checking} /></Field>
        <p>Saved in this browser until you lock. Only unlock on a trusted device.</p>
        {error && <p role="alert">{error}</p>}
        <div className="admin-actions">
          <Button variant="ghost" onClick={close}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={checking}>{checking ? "Verifying…" : "Unlock editor →"}</Button>
        </div>
      </form>
    </dialog>
  );
}
