import { listProjects } from "@/content/projects";

export const dynamic = "force-static";
export const dynamicParams = false;

const FILE = "index.html";

/** Everything that used to be under /projects/. */
export function generateStaticParams() {
  return [[], ["corp", "demo"], ...listProjects().map(({ slug }) => [slug])].map(page => ({ path: [...page, FILE] }));
}

/** The work moved from /projects/ to /work/. GitHub Pages can't redirect, so each old address is a page that does. */
export async function GET(_: Request, { params }: RouteContext<"/projects/[...path]">) {
  const to = ["/work", ...(await params).path].join("/").slice(0, -FILE.length);
  return new Response(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Moved to ${to}</title>
<link rel="canonical" href="https://kaushrajesh.com${to}">
<script>location.replace("${to}" + location.search + location.hash)</script>
<noscript><meta http-equiv="refresh" content="0; url=${to}"></noscript>
</head>
<body><a href="${to}">${to}</a></body>
</html>
`, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
