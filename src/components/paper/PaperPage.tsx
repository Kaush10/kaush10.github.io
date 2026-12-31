import type { ReactNode } from "react";

export function PaperFrame({ children }: { children: ReactNode }) {
  return (
    <div className="paper-page relative mx-auto flex min-h-svh w-full max-w-[1440px] flex-col px-[var(--m)]">
      {children}
    </div>
  );
}
