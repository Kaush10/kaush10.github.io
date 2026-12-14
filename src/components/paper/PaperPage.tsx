import type { ReactNode } from "react";
import { ROOMS, type RoomHref } from "@/components/rooms";

export function PaperFrame({ current, children }: { current?: RoomHref; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-svh w-full max-w-[1440px] flex-col px-[clamp(16px,2.85vw,48px)]">
      <header className="flex items-center justify-between pt-[clamp(16px,2vw,28px)] text-[13px] tracking-[-0.01em]">
        <a
          href="/"
          className="font-mono text-[10px] tracking-[0.2em] text-ink-soft uppercase transition-colors hover:text-ink"
        >
          ← horizon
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
                  className="text-ink-soft transition-colors hover:text-ink aria-[current=page]:text-ink"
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

export function PaperPage({
  current,
  title,
  subtitle,
  children,
}: {
  current: RoomHref;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <PaperFrame current={current}>
      <main className="flex flex-1 flex-col pt-[clamp(72px,14vh,160px)] pb-16">
        <h1 className="font-serif text-[clamp(2.5rem,4.7vw,4.25rem)] leading-[0.98] font-normal tracking-[-0.025em]">
          {title}
          <span className="block text-ink-soft">{subtitle}</span>
        </h1>
        <div className="mt-[clamp(48px,8vh,96px)] max-w-[640px]">{children}</div>
      </main>
    </PaperFrame>
  );
}
