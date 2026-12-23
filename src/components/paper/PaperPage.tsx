import type { ReactNode } from "react";
import { ROOMS, type RoomHref } from "@/components/rooms";

export function PaperFrame({ current, children }: { current: RoomHref; children: ReactNode }) {
  return (
    <div className="relative mx-auto flex min-h-svh w-full max-w-[1440px] flex-col px-[clamp(16px,2.85vw,48px)]">
      <header className="paper-nav flex items-center justify-between pt-[clamp(16px,2vw,28px)] text-[13px] tracking-[-0.01em]">
        <a
          href="/"
          className="font-mono text-[10px] tracking-[0.2em] text-[#555550] uppercase"
        >
          <span className="home-arrow">← </span>horizon
        </a>
        <nav aria-label="Rooms">
          <ul className="flex items-center gap-2">
            {ROOMS.map((room, i) => (
              <li key={room.href} className="flex items-center gap-2">
                {i > 0 && (
                  <span aria-hidden className="text-ink-soft/60">
                    ·
                  </span>
                )}
                <a
                  href={room.href}
                  aria-current={room.href === current ? "page" : undefined}
                  className="text-[#555550] aria-[current=page]:text-ink"
                >
                  {room.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      {children}
    </div>
  );
}
