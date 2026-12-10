/** Every room on the site besides the horizon at `/`, in nav order. */
export const ROOMS = [
  { href: "/room/", label: "room" },
  { href: "/notes/", label: "notes" },
  { href: "/links/", label: "links" },
] as const;

export type RoomHref = (typeof ROOMS)[number]["href"];
