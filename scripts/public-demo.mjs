// Strip host-specific path handling from the upstream markdown and memory views.
export function publicSource(file, source) {
  if (file.endsWith(".css")) return source.replace(/[ \t]+$/gm, "").trimEnd() + "\n";
  // The static snapshot has no worker bundle. Use the existing local canvas renderer.
  if (file === "ds/orb-painter.js") {
    return `let nextId = 0;
export const orbId = () => ++nextId;
export const handOver = () => null;
export const tell = () => {};
export const onPainterFailed = () => {};
`;
  }
  if (file === "static/md.js") {
    return source.replace(/\(\?:[A-Z]:[\\/]+agents[\\/]+\)\?/gi, "");
  }
  if (file === "static/system.js") {
    return source.replace(/const where = file\.startsWith\('memory\/'\).*?;/, "const where = file;");
  }
  return source;
}
