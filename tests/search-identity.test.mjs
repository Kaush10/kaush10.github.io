import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { articles } from "../src/content/article-copy.mjs";

const SITE = "https://kaushrajesh.com";
const out = resolve(import.meta.dirname, "../out");
const read = path => readFileSync(resolve(out, "." + path, "index.html"), "utf8");
const find = (html, pattern) => [...html.matchAll(pattern)].map(match => match[1]);
const canonicals = html => find(html, /<link rel="canonical" href="([^"]*)"/g);
const hidden = html => /<meta name="robots" content="noindex/.test(html);
const data = html => find(html, /<script type="application\/ld\+json">(.*?)<\/script>/g).map(json => JSON.parse(json));
const listed = find(readFileSync(resolve(out, "sitemap.xml"), "utf8"), /<loc>(.*?)<\/loc>/g);

test("the front page is Kaushal Rajesh's before any script runs", () => {
  const html = read("/");
  assert.deepEqual(find(html, /<title>(.*?)<\/title>/g), ["Kaushal Rajesh"]);
  const heading = html.match(/<h1.*?<\/h1>/s)[0].replace(/<!-- -->|<[^>]*>/g, "");
  assert.ok(heading.startsWith("Kaush Rajesh (Kaushal Rajesh)"), heading);
});

test("the front page and About describe the same person", () => {
  const [{ "@context": context, ...person }, ...others] = data(read("/"));
  assert.deepEqual(others, []);
  assert.deepEqual([context, person["@type"], person.name, person.alternateName], ["https://schema.org", "Person", "Kaushal Rajesh", "Kaush Rajesh"]);
  assert.ok(person.sameAs.includes("https://github.com/Kaush10"));
  assert.deepEqual(data(read("/about/")), [{ "@context": context, "@type": "ProfilePage", url: SITE + "/about/", mainEntity: person }]);
});

test("each page names its own address", () => {
  for (const path of ["/", "/about/", "/links/", "/work/", "/world/", ...Object.keys(articles).map(slug => `/work/${slug}/`)]) {
    assert.deepEqual(canonicals(read(path)), [SITE + path], path);
  }
});

test("the sitemap lists the open rooms, and nothing locked or kept out of search", () => {
  assert.deepEqual(listed.toSorted(), ["/", "/about/", "/links/", "/work/"].map(path => SITE + path));
  for (const url of listed) {
    const html = read(url.slice(SITE.length));
    assert.ok(!hidden(html) && canonicals(html)[0] === url, url);
  }
  for (const path of ["/admin/", "/work/corp/demo/", "/company-demo/", "/keyboard/"]) assert.ok(hidden(read(path)), path);
});

test("robots.txt leads to the sitemap and blocks nothing", () => {
  const robots = readFileSync(resolve(out, "robots.txt"), "utf8");
  assert.match(robots, new RegExp(`^Sitemap: ${SITE}/sitemap\\.xml$`, "m"));
  assert.doesNotMatch(robots, /^Disallow: *\S/m);
});
