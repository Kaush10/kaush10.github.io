/** The site's arrow in a 16px box, for a canvas to draw too. Its head is a right angle, as heavy as its shaft. */
export const ARROW = { size: 16, stroke: 1.5, right: "M2 8h11M8.75 3.75 13 8l-4.25 4.25", left: "M14 8H3M7.25 3.75 3 8l4.25 4.25", out: "M4 12l7.5-7.5M5.5 4.5h6v6" };

/** As big as the type it stands in, and centred on its letters. `out` leaves the site. */
export function Arrow({ direction = "right" }: { direction?: "right" | "left" | "out" }) {
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${ARROW.size} ${ARROW.size}`}
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth={ARROW.stroke}
      style={{ display: "inline-block", verticalAlign: "-0.16em" }}
    >
      <path d={ARROW[direction]} />
    </svg>
  );
}
