"use client";

import type { RoomHref } from "@/components/rooms";
import { useRooms } from "@/components/useShown";

export function Rooms({ current }: { current: RoomHref }) {
  return (
    <nav aria-label="Rooms">
      <ul className="flex items-center gap-2">
        {useRooms().map((room, i) => (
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
  );
}
