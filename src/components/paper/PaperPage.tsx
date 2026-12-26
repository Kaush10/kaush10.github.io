import type { ReactNode } from "react";
import { HomeMark } from "@/components/HomeMark";
import type { RoomHref } from "@/components/rooms";
import { Rooms } from "./Rooms";

export function PaperFrame({ current, children }: { current: RoomHref; children: ReactNode }) {
  return (
    <div className="paper-page relative mx-auto flex min-h-svh w-full max-w-[1440px] flex-col px-[clamp(16px,2.85vw,48px)]">
      <header className="paper-nav flex items-center justify-between pt-[clamp(16px,2vw,28px)] text-[13px] tracking-[-0.01em]">
        <HomeMark />
        <Rooms current={current} />
      </header>

      {children}
    </div>
  );
}
