import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";
import { articles } from "../src/content/article-copy.mjs";
import games from "../src/content/games.json" with { type: "json" };

register("../scripts/world/ts-loader.mjs", import.meta.url);
process.env.NEXT_PUBLIC_SITE_ADMIN_API_URL = "https://site.example";
process.env.NEXT_PUBLIC_SPOTIFY_API_URL = "https://music.example";
const { fetchWorldContent, fetchPublicPlaylists, mergeArticleCopy, parseWorldContent } = await import("../src/lib/world-data.ts");
const { discsFor, fetchTracks, previewDiscs, requestList } = await import("../src/components/world/catalog.ts");

test("rejects ambiguous library keys, invalid print colors and malformed game media", () => {
  const base = { updatedAt: null, articles: {}, playlistsConfig: { order: [], hidden: [], pinned: [] } };
  for (const change of [
    { id: games[1].id }, { mark: games[1].mark }, { mark: "constructor" }, { mark: "" },
    { ink: "bad" }, { title: " " }, { coverUrl: "//" }, { audioSrc: "not a url" },
  ]) {
    assert.throws(() => parseWorldContent({ ...base, games: [{ ...games[0], ...change }, ...games.slice(1)] }));
  }
  const local = { ...base, games: [{ ...games[0], coverUrl: "//cdn.example/cover.jpg", audioSrc: "/world/audio/song.mp3" }] };
  assert.equal(parseWorldContent(local), local);
});

test("a bad playlist row cannot hide good tracks and a cancelled rack stops fetching", async t => {
  const track = { title: "Song", artist: "Artist" };
  const controller = new AbortController();
  t.mock.method(globalThis, "fetch", async (url, { signal }) => {
    if (url.endsWith("/tracks")) return Response.json({ tracks: [null, {}, track] });
    controller.abort();
    signal.throwIfAborted();
  });
  assert.deepEqual(await fetchTracks("abc", controller.signal), [track]);
  await assert.rejects(fetchPublicPlaylists(controller.signal), { name: "AbortError" });
});

test("leaving a disc cancels the read and ignores a late success", async t => {
  const late = Promise.withResolvers();
  const show = t.mock.fn();
  let request;
  const leave = requestList(signal => {
    request = signal;
    return late.promise;
  }, show);
  leave();
  assert(request.aborted);
  late.resolve([]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(show.mock.callCount(), 0);
});

test("rejects broken game, article and rack records and recovers on the next read", async t => {
  const content = { updatedAt: null, games, articles: {}, playlistsConfig: { order: [], hidden: [], pinned: [] } };
  const replies = [
    { ...content, games: [null] },
    { ...content, articles: { demo: { title: "Title", summary: "", lead: "", frames: [null] } } },
    { ...content, playlistsConfig: { ...content.playlistsConfig, order: "abc" } },
    content,
  ];
  t.mock.method(globalThis, "fetch", async (_, options) => {
    assert.equal(options.cache, "no-store");
    return Response.json(replies.shift());
  });
  for (const field of ["games", "articles", "playlistsConfig"]) await assert.rejects(fetchWorldContent(), /World content unavailable/, field);
  assert.deepEqual(await fetchWorldContent(), content);
});

test("playlist rows must match the public Spotify contract", async t => {
  const list = { id: "abc", name: "Rain", description: "", trackCount: 2, coverUrl: null,
    spotifyUrl: "https://open.spotify.com/playlist/abc" };
  assert.equal(discsFor([list]), previewDiscs);
  assert.equal(discsFor([list], { hidden: ["abc"], pinned: [], order: [] }), previewDiscs);
  assert.equal(discsFor([list], { hidden: [], pinned: [], order: [] })[0].url, list.spotifyUrl);
  const replies = [[null], [{ ...list, spotifyUrl: "javascript:alert(1)" }], [list, list], [list]];
  t.mock.method(globalThis, "fetch", async () => Response.json({ playlists: replies.shift() }));
  await assert.rejects(fetchPublicPlaylists(), /Invalid playlist/);
  await assert.rejects(fetchPublicPlaylists(), /Invalid playlist/);
  await assert.rejects(fetchPublicPlaylists(), /Invalid playlist/);
  assert.deepEqual(await fetchPublicPlaylists(), [list]);
});

test("failed world reads release the unused response stream", async t => {
  const cancel = t.mock.fn();
  t.mock.method(globalThis, "fetch", async () => new Response(new ReadableStream({ cancel }), { status: 503 }));
  await assert.rejects(fetchWorldContent(), /World content unavailable/);
  assert.equal(cancel.mock.callCount(), 1);
});

test("an override saved when an article had fewer frames still applies, and the newer frames keep the repository's words", () => {
  const project = { ...articles.corp, frames: articles.corp.frames.map((frame, i) => ({ ...frame, image: "shot-" + i, alt: "Screen " + i })) };
  assert.equal(project.frames.length, 6);
  const words = { heading: "", caption: "Older caption", paragraphs: ["Older paragraph"] };
  const { links, ...copy } = { ...articles.corp, title: "Older title", summary: "Older summary", lead: "Older lead",
    closing: { heading: "", paragraphs: ["Older closing"] }, frames: [words, { ...words, caption: "Second older caption" }] };
  const merged = mergeArticleCopy(project, copy);
  assert.deepEqual(merged, { ...project, ...copy, links, frames: [
    { ...words, image: "shot-0", alt: "Screen 0" }, { ...words, caption: "Second older caption", image: "shot-1", alt: "Screen 1" }, ...project.frames.slice(2),
  ] });
  assert.equal(mergeArticleCopy(project), project);
});
