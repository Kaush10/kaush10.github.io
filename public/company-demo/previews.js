// Static artwork for the three sample apps. The export has no shots service.
const screens = {
  "field-notes": ["#f3eedf", "#284635", "#9a581f", "FIELD NOTES", "Estuary survey", [
    ["07:15", "Tide marks on the south bank"],
    ["09:30", "Reed beds beyond the footbridge"],
    ["11:45", "Heron tracks near the inlet"],
  ]],
  northline: ["#101f34", "#ebf3ff", "#83e1bf", "NORTHLINE   /   CENTRAL", "Next departures", [
    ["23:52", "Harbour    ·    Platform 2"],
    ["00:08", "Union Square    ·    Platform 4"],
    ["00:21", "Harbour    ·    Platform 2"],
  ]],
  "reading-room": ["#ede9f4", "#292139", "#794170", "READING ROOM", "Recently opened", [
    ["84%", "A Map of Quiet Streets"],
    ["52%", "The Observatory Log"],
    ["16%", "Folding Light"],
  ]],
};

export function preview(key) {
  const [paper, ink, accent, app, title, rows] = screens[key];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="460" viewBox="0 0 800 460">
    <rect width="800" height="460" fill="${paper}"/>
    <g font-family="system-ui" font-size="25" fill="${ink}">
      <circle cx="62" cy="52" r="12" fill="${accent}"/>
      <text x="90" y="60" font-size="21" letter-spacing="4">${app}</text>
      <text x="50" y="143" font-family="Georgia" font-size="58">${title}</text>
      ${rows.map(([meta, label], i) => `<g transform="translate(50 ${186 + i * 80})">
        <path d="M0 0h700" stroke="${ink}" opacity=".24"/>
        <text y="50" fill="${accent}" font-weight="600">${meta}</text>
        <text x="130" y="50">${label}</text>
        <path d="M680 31l9 9-9 9" fill="none" stroke="${accent}" stroke-width="3"/>
      </g>`).join("")}
    </g></svg>`;
  return "data:image/svg+xml," + encodeURIComponent(svg).replaceAll("'", "%27");
}
