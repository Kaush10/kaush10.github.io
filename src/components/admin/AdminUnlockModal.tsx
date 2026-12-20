import { useEffect, useRef } from "react";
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
    <dialog ref={dialog} className="admin-modal" aria-labelledby="unlock-title" onCancel={close}>
      <form onSubmit={event => {
        event.preventDefault();
        const field = input.current!;
        if (!checking && field.value.trim()) unlock(field.value.trim());
        field.value = "";
      }}>
        <small>Kaush Rajesh / Article editor</small>
        <h2 id="unlock-title">Admin unlock</h2>
        <p>Use a fine-grained GitHub token for <strong>{repository}</strong> only, with read and write access to Contents.</p>
        <label>
          Personal access token
          <input ref={input} type="password" autoComplete="off" required disabled={checking} />
        </label>
        <p>Saved in this browser until you lock. Only unlock on a trusted device.</p>
        {error && <p role="alert">{error}</p>}
        <div>
          <button type="button" onClick={close}>Cancel</button>
          <button className="admin-primary" disabled={checking}>{checking ? "Verifying…" : "Unlock editor →"}</button>
        </div>
      </form>
    </dialog>
  );
}
