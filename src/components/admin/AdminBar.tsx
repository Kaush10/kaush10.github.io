import type { ReactNode } from "react";

type Props = {
  slug?: string;
  status: string;
  lock: () => void;
  children?: ReactNode;
  message?: ReactNode;
};

export function AdminBar({ slug, status, lock, children, message }: Props) {
  return (
    <aside className="admin-bar" aria-label="Article editor">
      {message && <div className="admin-message" role="status">{message}</div>}
      <div className="admin-tools">
        <div className="admin-state">
          <strong>{slug ?? "Admin mode"}</strong>
          <span role="status">{status}</span>
        </div>
        {children}
        <button className="admin-lock" onClick={lock} aria-label="Lock & Clear Token" title="Lock & Clear Token">
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" aria-hidden>
            <rect x="2.5" y="7" width="11" height="8" rx="2" />
            <path d="M5 7V4a3 3 0 0 1 6 0v3" />
          </svg>
          Lock
        </button>
      </div>
    </aside>
  );
}
