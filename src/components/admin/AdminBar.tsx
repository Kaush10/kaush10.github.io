import type { ReactNode } from "react";
import { Icon } from "@/components/console/icons";
import { Button, cx, scope, Status, type Tone } from "@/components/console/ui";

type Props = {
  slug?: string;
  status: string;
  tone: Tone;
  lock: () => void;
  children?: ReactNode;
  message?: ReactNode;
};

export function AdminBar({ slug, status, tone, lock, children, message }: Props) {
  return (
    <aside className={cx(scope, "admin-bar")} aria-label="Article editor">
      {message && <div className="admin-message" role="status">{message}</div>}
      <div className="admin-tools">
        <div className="admin-state">
          <code>{slug ?? "Article editor"}</code>
          <Status role="status" tone={tone}>{status}</Status>
        </div>
        {children}
        <Button variant="ghost" className="admin-lock" onClick={lock} aria-label="Lock & Clear Token" title="Lock & Clear Token">
          <Icon name="lock" />Lock
        </Button>
      </div>
    </aside>
  );
}
