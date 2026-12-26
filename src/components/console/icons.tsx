const paths = {
  lock: "M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.5 7h9a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z",
  key: "M6.9 9.1 13.5 2.5M11 5l2 2M8 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  overview: "M2.5 2.5h4.5v4.5H2.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5H2.5zM9 9h4.5v4.5H9z",
  article: "M4 1.5h5.5L13 5v9.5H4zM9.5 1.5V5H13M6.5 8.5h4M6.5 11h4",
  games: "M5 4.5h6a3.5 3.5 0 0 1 0 7c-1 0-1.6-1-3-1s-2 1-3 1a3.5 3.5 0 0 1 0-7ZM5.5 6.8v2.4M4.3 8h2.4M10.8 7.2v0M11.6 8.8v0",
  disc: "M14.5 8a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM9.5 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z",
  menu: "M2.5 5h11M2.5 11h11",
  close: "m4 4 8 8M12 4l-8 8",
  check: "m3 8.5 3.2 3L13 4.5",
  up: "m4 9.5 4-4 4 4",
  down: "m4 6.5 4 4 4-4",
  out: "M5 11 11 5M6 5h5v5",
  forward: "M3 8h10M9 4l4 4-4 4",
  back: "M13 8H3M7 4 3 8l4 4",
} as const;

export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={paths[name]} /></svg>;
}
