/** Every room on the site besides the horizon at `/`, in nav order. */
export const ROOMS = [
  { href: "/projects/", label: "projects" },
  { href: "/about/", label: "about" },
  { href: "/world/", label: "world" },
  { href: "/links/", label: "links" },
] as const;

export type RoomHref = (typeof ROOMS)[number]["href"];
