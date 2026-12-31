"use client";

import { usePathname } from "next/navigation";
import type { ComponentProps, ElementType, ReactNode, Ref } from "react";
import { HomeMark } from "./HomeMark";
import { useRooms } from "./useShown";
import "./site-header.css";

type Props = {
  ref?: Ref<HTMLElement>;
  as?: ElementType;
  onHome?: ComponentProps<"a">["onClick"];
  name?: ReactNode;
};

export function SiteHeader({ ref, as: Room = "a", onHome, name }: Props) {
  const [here, below] = usePathname().split("/").filter(Boolean);
  const rooms = useRooms();
  const work = rooms.find(({ href }) => href === "/work/");
  const link = ({ href, label }: (typeof rooms)[number]) => (
    <Room key={href} href={href} aria-current={href !== `/${here}/` ? undefined : below ? "true" : "page"}>
      {label}
    </Room>
  );
  return (
    <header ref={ref} className="site-header">
      <div>
        <HomeMark as={Room} onClick={onHome}>{name}</HomeMark>
      </div>
      <nav aria-label="Rooms">
        {work && link(work)}
        <span>{rooms.filter((room) => room !== work).map(link)}</span>
      </nav>
    </header>
  );
}
