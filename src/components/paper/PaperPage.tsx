import type { ReactNode } from "react";
import { ROOMS, type RoomHref } from "@/components/rooms";

export function PaperFrame({ current, children }: { current: RoomHref; children: ReactNode }) {
  return (
    <div className="relative mx-auto flex min-h-svh w-full max-w-[1440px] flex-col px-[clamp(16px,2.85vw,48px)]">
      <style>{`
        .paper-nav:has(+ main .article-header) { justify-content: flex-end; gap: 8px; }
        .paper-nav:has(+ main .article-header) :is(li:first-child, .home-arrow) { display: none; }
        .paper-nav:has(+ main .article-header) > a { font: inherit; letter-spacing: inherit; text-transform: none; }
        .article-header a[href="/projects/"] {
          position: absolute;
          left: clamp(16px, 2.85vw, 48px);
          top: clamp(16px, 2vw, 28px);
          padding-block: 8px;
          margin: -8px 0;
          font-size: 13px;
        }
        article:has(#demo) .article-header a:is([href="/projects/corp/demo/"], [href="/wirt-dash/"]),
        .article-header a[href="https://vinskal.com/#/demo"] ~ a[href="https://vinskal.com"],
        article:has(#demo) .article-header div:has(> a[href="/wirt-dash/"]:only-child) { display: none; }
      `}</style>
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
      <main className="flex flex-1 flex-col pt-[clamp(72px,9vh,160px)] pb-16">
        <h1 className="paper-title font-serif text-[clamp(2.5rem,4.7vw,4.25rem)] leading-[0.98] font-normal tracking-[-0.025em]">
          <span>{title}</span>
          <span className="block text-ink-soft">{subtitle}</span>
        </h1>
        <div className="mt-[clamp(48px,8vh,96px)] max-w-[1120px]">{children}</div>
      </main>
    </PaperFrame>
  );
}
