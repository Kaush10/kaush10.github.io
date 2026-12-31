// Exercise the production export made by npm run build.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { register } from "node:module";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import { launchChrome } from "../scripts/launch-chrome.mjs";
import { missingInk } from "../scripts/print-ink.mjs";
import { serve } from "../scripts/serve-export.mjs";

register("../scripts/world/ts-loader.mjs", import.meta.url);
const { daylightGradient } = await import("../src/components/horizon/print-light.ts");

/** What the lists show. Fuh You Dev Tycoon stays out of them until the Console says otherwise. */
const slugs = ["vinskal", "corp", "ridu-station", "thorddd", "rr-custom-homes", "thock-co", "seoulwalk", "cyberworlds", "nightline-90", "wirt-dash", "kslop"];
/** The covers that keep their own dark light. The strip lights the rest. */
const night = ["cyberworlds", "nightline-90", "wirt-dash", "kslop", "fuhdev"];
const out = resolve(import.meta.dirname, "../out");
let browser, server;
before(async () => {
  browser = await launchChrome();
  server = await serve(out);
});
after(async () => {
  await browser?.close();
  server?.close();
});

// Stages already show their still, so an article's poster is a wasted download.
const secondStills = requests => requests.filter(path => path.endsWith("-alt.webp"));
const still = ".stage-device img, .stage-scene img";

async function open(t, path, options = {}, requests = []) {
  const page = await browser.newPage(options);
  t.after(() => page.close());
  page.setDefaultTimeout(8000);
  page.on("request", request => requests.push(new URL(request.url()).pathname));
  await page.goto(`http://127.0.0.1:${server.address().port}${path}`, { waitUntil: "networkidle" });
  return page;
}

const games = ["cyberworlds", "nightline-90", "wirt-dash"];
const stageFilm = slug => `/stages/${slug}${games.includes(slug) ? "-1200" : ""}.mp4`;

/** In seconds. Most films are a glimpse. Vinskal's and Corp's walk through the product. */
const longest = src => (["/stages/vinskal.mp4", "/stages/corp.mp4"].includes(src) ? 18 : 12);

async function checkPlayback(video, src) {
  await video.page().waitForFunction(v => v.currentTime > 0 && !v.paused && getComputedStyle(v).opacity === "1",
    await video.elementHandle());
  assert.ok(await video.evaluate((v, [src, longest]) =>
    v.muted && v.loop && v.playsInline && v.preload === (v.poster ? "none" : "metadata") &&
    new URL(v.currentSrc).pathname === src &&
    v.duration >= 4 && v.duration <= longest && Math.max(v.videoWidth, v.videoHeight) >= 1200, [src, longest(src)]), src);
}

test("the stages on the index play only the selected film", async t => {
  const requests = [];
  const page = await open(t, "/work/", {}, requests);
  const covers = page.locator(".specimens .project-cover");
  assert.equal(await covers.count(), slugs.length);
  // Every stage is in before anyone points at it.
  assert.ok(await covers.locator("img").evaluateAll(images => images.every(img => img.complete && img.naturalWidth > 0)));
  assert.equal(await covers.locator("video[src]").count(), 0);
  for (const [i, slug] of slugs.entries()) {
    const cover = covers.nth(i);
    assert.match(await cover.locator(still).evaluate(img => new URL(img.currentSrc).pathname), new RegExp(`^/stages/${slug}(-1000|-1200)?\\.webp$`));
    await page.locator(".specimen-label").nth(i).hover();
    if (slug === "thorddd") {
      assert.equal(await cover.locator("video").count(), 0);
      continue;
    }
    const movie = readFileSync(out + stageFilm(slug));
    assert.ok(movie.length < (games.includes(slug) ? 5_000_000 : 3_000_000) && movie.includes("avc1"), slug);
    assert.ok(movie.indexOf("moov") > 0 && movie.indexOf("moov") < movie.indexOf("mdat"), slug);
    await checkPlayback(cover.locator("video"), stageFilm(slug));
    assert.equal(await page.locator('video[data-playing="true"]').count(), 1);
  }
  await page.mouse.move(1, 1);
  await page.waitForFunction(() => [...document.querySelectorAll("video")].every(v => v.paused));
  assert.deepEqual(secondStills(requests), []);
});

test("a game's film and picture are as sharp as a sharp display, and start on the same frame", async t => {
  const page = await open(t, "/work/", { viewport: { width: 1512, height: 898 }, deviceScaleFactor: 2 });
  for (const slug of games) {
    assert.ok(readFileSync(`${out}/stages/${slug}.mp4`).length < 16_000_000, slug);
    const label = page.locator(`.specimen-label[href="/work/${slug}/"]`);
    const cover = page.locator(".specimens li", { has: label }).locator(".project-cover");
    await label.hover();
    await checkPlayback(cover.locator("video"), `/stages/${slug}.mp4`);
    assert.match(await cover.locator(still).evaluate(img => img.currentSrc), new RegExp(`/stages/${slug}\\.webp$`));
    const { stretch, apart } = await cover.evaluate(async cover => {
      const [video, image] = [cover.querySelector("video"), cover.querySelector(".stage-scene img")];
      const read = source => {
        const [whole, small] = [[1920, 1792], [48, 45]].map(size => new OffscreenCanvas(...size).getContext("2d"));
        whole.drawImage(source, 0, 0, 1920, 1792);
        small.imageSmoothingQuality = "high";
        small.drawImage(whole.canvas, 0, 0, 48, 45);
        return small.getImageData(0, 0, 48, 45).data;
      };
      video.pause();
      const shown = new Promise(done => {
        const look = (_, { mediaTime }) => (mediaTime < 0.01 ? done() : video.requestVideoFrameCallback(look));
        video.requestVideoFrameCallback(look);
      });
      video.currentTime = 0;
      await shown;
      const [first, picture] = [read(video), read(image)];
      return {
        stretch: Math.max(cover.clientWidth / video.videoWidth, cover.clientHeight / video.videoHeight) * devicePixelRatio,
        apart: first.reduce((sum, value, i) => sum + Math.abs(value - picture[i]), 0) / first.length,
      };
    });
    assert.ok(stretch <= 1.01, `${slug} is drawn ${stretch.toFixed(2)} times its size`);
    assert.ok(apart < 2, `${slug} starts ${apart.toFixed(2)} levels off its picture`);
  }
});

test("a focused index film releases its decoder in the narrow layout and resumes on return", async t => {
  const page = await open(t, "/work/");
  await page.locator(".specimen-label").first().focus();
  const video = page.locator(".specimens video").first();
  await checkPlayback(video, "/stages/vinskal.mp4");
  await page.locator(".specimen-label").nth(1).hover();
  await checkPlayback(page.locator(".specimens video").nth(1), "/stages/corp.mp4");
  await page.setViewportSize({ width: 640, height: 900 });
  await page.waitForFunction(() => !document.querySelector(".specimens video[src]"));
  await page.mouse.move(1, 1);
  await page.setViewportSize({ width: 1280, height: 900 });
  await checkPlayback(video, "/stages/vinskal.mp4");
  assert.ok(await video.evaluate(v => v.closest("li").dataset.active === "true"));
});

test("the Experiments category keeps project numbers and plays game previews from the keyboard", async t => {
  const requests = [];
  const page = await open(t, "/work/", {}, requests);
  const listed = page.locator(".specimens li[aria-hidden=false]");
  const covers = listed.locator(".project-cover");
  await page.getByRole("button", { name: "Category: All" }).press("ArrowDown");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelectorAll(".specimens li[aria-hidden=false]").length === 4);
  assert.equal(await listed.locator(".specimen-number").first().textContent(), "02");
  await page.keyboard.press("Tab");
  await checkPlayback(covers.first().locator("video"), "/stages/corp.mp4");
  await page.keyboard.press("ArrowDown");
  await checkPlayback(covers.nth(1).locator("video"), stageFilm("cyberworlds"));
  await page.keyboard.press("ArrowDown");
  await checkPlayback(covers.nth(2).locator("video"), stageFilm("nightline-90"));
  assert.deepEqual(secondStills(requests), []);
});

/** How much of each card's stage shows over its print. */
const stagesUp = page => page.locator(".preview-link .project-cover").evaluateAll(stages => stages.map(stage => getComputedStyle(stage).opacity));
const only = slug => slugs.map(other => (other === slug ? "1" : "0"));

test("every published project has a print for the strip and a stage for the index", async t => {
  const published = readdirSync(resolve(out, "work"), { withFileTypes: true })
    .filter(entry => entry.isDirectory() && existsSync(resolve(out, "work", entry.name, "index.html"))).map(entry => entry.name);
  assert.ok(published.length >= slugs.length);
  const page = await open(t, "/links/");
  for (const slug of published) {
    assert.ok(existsSync(resolve(import.meta.dirname, `../scripts/prints/${slug}.svg`)), `scripts/prints/${slug}.svg`);
    assert.ok(existsSync(resolve(out, `stages/${slug}.webp`)), `stages/${slug}.webp`);
    assert.ok(existsSync(resolve(out, `prints/${slug}.webp`)), `prints/${slug}.webp`);
    assert.deepEqual(await page.evaluate(async src => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }, `/prints/${slug}.webp`), [1700, 1096], slug);
    assert.deepEqual(await missingInk(page, `/prints/${slug}.webp`), [], `${slug}'s print has parts missing`);
    // The top left is always empty, so there it is the ground that shows.
    const { corner, clearest } = await page.evaluate(async src => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const context = new OffscreenCanvas(image.width, image.height).getContext("2d");
      context.drawImage(image, 0, 0);
      const alphas = (width, height) => context.getImageData(0, 0, width, height).data.filter((_, i) => i % 4 === 3);
      return { corner: Math.max(...alphas(100, 100)), clearest: alphas(image.width, image.height).reduce((a, b) => Math.min(a, b)) };
    }, `/prints/${slug}.webp`);
    if (night.includes(slug)) assert.equal(clearest, 255, `${slug} keeps its own light`);
    else assert.equal(corner, 0, `${slug} is lit by the strip`);
  }
  // Only the light, as a print once went out.
  const light = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 1700, height: 1096 });
    const context = canvas.getContext("2d");
    context.fillStyle = context.createLinearGradient(0, 0, 1700, 200);
    context.fillStyle.addColorStop(0, "#fdebcd");
    context.fillStyle.addColorStop(1, "#fccf90");
    context.fillRect(0, 0, 1700, 1096);
    return canvas.toDataURL();
  });
  assert.deepEqual(await missingInk(page, light), ["wordmark", "drawing"]);
  const clear = await page.evaluate(() => Object.assign(document.createElement("canvas"), { width: 1700, height: 1096 }).toDataURL());
  assert.deepEqual(await missingInk(page, clear), ["wordmark", "drawing"]);
});

/** The strip as it stands: each card's project, the light it is given, and the light it should have in that place. */
async function lights(page) {
  const cards = await page.locator(".preview-link").evaluateAll(links => links.map(link =>
    ({ slug: link.getAttribute("href").split("/")[2], light: link.querySelector(".preview-card").style.background })));
  const daylight = cards.filter(({ slug }) => !night.includes(slug));
  const wanted = await page.evaluate(gradients => gradients.map(background =>
    Object.assign(document.createElement("i").style, { background }).background), daylight.map((_, i) => daylightGradient(i, daylight.length)));
  assert.equal(new Set(wanted).size, daylight.length);
  assert.deepEqual(daylight.map(({ light }) => light), wanted);
  assert.deepEqual(cards.filter(({ slug, light }) => night.includes(slug) && light), []);
  return cards.map(({ slug }) => slug);
}

/** Opens the front page with the Console's settings. A build without the Worker's address looks for it on `process`. */
async function arranged(t, home, hidden = []) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  t.after(() => page.close());
  await page.addInitScript(() => { window.process = { env: { NEXT_PUBLIC_SITE_ADMIN_API_URL: "https://api.site.test" } }; });
  await page.route("**/locks", route => route.fulfill({
    headers: { "Access-Control-Allow-Origin": "*" },
    json: {
      updatedAt: "2026-12-28T00:00:00.000Z", hasPasskeys: false, order: { home, work: [] },
      routes: Object.fromEntries(hidden.map(slug => ["project:" + slug, { locked: false, note: "", showOnHome: false }])),
    },
  }));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(first => document.querySelector(".preview-link").getAttribute("href") === `/work/${first}/`, home[0]);
  // The browser may move the row after it lays the new order out.
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  assert.equal(await page.locator(".previews").evaluate(list => list.scrollLeft), 0);
  return page;
}

test("the light runs on from one daylight cover to the next, and the games keep their own", async t => {
  const page = await open(t, "/");
  assert.deepEqual(await lights(page), slugs);
  // Where one cover's light ends, the next one's begins.
  const ends = await page.evaluate(async gradients => {
    const context = new OffscreenCanvas(1000, 1).getContext("2d");
    return gradients.map(gradient => {
      const light = context.createLinearGradient(0, 0, 1000, 0);
      const stops = [...gradient.matchAll(/(#\w+) (-?[\d.]+)%/g)].map(([, hex, at]) => [hex, at / 100]);
      // A canvas only takes stops from 0 to 1, so the whole ramp is drawn to scale and read where the cover starts and ends.
      const [from, to] = [Math.min(0, stops[0][1]), Math.max(1, stops.at(-1)[1])];
      for (const [hex, at] of stops) light.addColorStop((at - from) / (to - from), hex);
      context.fillStyle = light;
      context.fillRect(0, 0, 1000, 1);
      return [0, 1].map(at => [...context.getImageData(Math.min(999, Math.round(1000 * (at - from) / (to - from))), 0, 1, 1).data]);
    });
  }, Array.from({ length: 7 }, (_, i) => daylightGradient(i, 7)));
  for (let i = 1; i < ends.length; i++) {
    assert.ok(ends[i][0].every((value, channel) => Math.abs(value - ends[i - 1][1][channel]) <= 4), `seam ${i}: ${JSON.stringify([ends[i - 1][1], ends[i][0]])}`);
  }
  // The white heat is at the start of the row, whichever cover stands there.
  const green = [ends[0][0], ...ends.map(([, end]) => end)].map(([, value]) => value);
  assert.ok(green.slice(1).every(value => value < green[0] - 10), String(green));
});

test("the light follows the order from the Console, and closes up around a hidden cover", async t => {
  const order = ["ridu-station", "thorddd", "seoulwalk", "vinskal", "corp", "rr-custom-homes", "thock-co"];
  const games = slugs.filter(slug => night.includes(slug));
  assert.deepEqual(await lights(await arranged(t, order)), [...order, ...games]);
  assert.deepEqual(await lights(await arranged(t, order, ["seoulwalk", "kslop"])),
    [...order, ...games].filter(slug => !["seoulwalk", "kslop"].includes(slug)));
  // A game among them takes no place in the light.
  assert.deepEqual((await lights(await arranged(t, ["ridu-station", "wirt-dash", "thorddd"]))).slice(0, 3), ["ridu-station", "wirt-dash", "thorddd"]);
});

test("a card rests on its print, and its stage plays only while pointed at or focused", async t => {
  const page = await open(t, "/");
  const links = page.locator(".preview-link");
  const prints = links.locator(".preview-print");
  await page.evaluate(() => {
    window.shift = 0;
    new PerformanceObserver(list => { for (const { value } of list.getEntries()) window.shift += value; }).observe({ type: "layout-shift", buffered: true });
    scrollTo(0, document.body.scrollHeight);
  });
  const rest = async () => {
    await page.waitForFunction(() => [...document.querySelectorAll(".preview-link .project-cover")].every(stage => getComputedStyle(stage).opacity === "0"));
    assert.deepEqual(await prints.evaluateAll(images => images.map(img => img.checkVisibility({ opacityProperty: true }) && img.getAttribute("src"))),
      slugs.map(slug => `/prints/${slug}.webp`));
    assert.ok(await links.locator("video").evaluateAll(films => films.every(film => film.paused)));
  };
  // The act itself fades in on arrival.
  await page.waitForFunction(() => document.querySelector(".preview-print").checkVisibility({ opacityProperty: true }) && getComputedStyle(document.querySelector(".act-three")).opacity === "1");
  await rest();
  for (const slug of ["vinskal", "corp", "thorddd", "kslop"]) {
    const link = page.locator(`.preview-link[href="/work/${slug}/"]`);
    await link.hover();
    if (slug === "thorddd") await page.waitForFunction(a => getComputedStyle(a.querySelector(".project-cover")).opacity === "1", await link.elementHandle());
    else await checkPlayback(link.locator("video"), stageFilm(slug));
    await page.waitForTimeout(450);
    assert.deepEqual(await stagesUp(page), only(slug), slug);
    await page.mouse.move(1, 1);
    await rest();
  }
  await links.first().focus();
  await page.keyboard.press("ArrowRight");
  await checkPlayback(links.nth(1).locator("video"), "/stages/corp.mp4");
  await page.waitForTimeout(450);
  assert.deepEqual(await stagesUp(page), only("corp"));
  await links.nth(1).blur();
  await rest();
  assert.equal(await page.evaluate(() => window.shift), 0);
});

test("the strip keeps keyboard navigation and stops playback on a motion preference change", async t => {
  const requests = [];
  const page = await open(t, "/", {}, requests);
  const links = page.locator(".preview-link");
  // The same stages as on the index, over the prints.
  assert.deepEqual(await links.locator(still).evaluateAll(images => images.map(img => img.getAttribute("src"))),
    slugs.map(slug => `/stages/${slug}.webp`));
  // Every print and stage is in while the strip is still two acts away.
  assert.equal(await page.evaluate(() => scrollY), 0);
  assert.ok(await links.locator("img").evaluateAll(images => images.every(img => img.complete && img.naturalWidth > 0)));
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await links.first().hover();
  await checkPlayback(links.first().locator("video"), "/stages/vinskal.mp4");
  await links.first().press("ArrowRight");
  await checkPlayback(links.nth(1).locator("video"), "/stages/corp.mp4");
  assert.equal(await links.locator('video[data-playing="true"]').count(), 1);
  assert.deepEqual(secondStills(requests), []);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => [...document.querySelectorAll("video")].every(v => v.paused && getComputedStyle(v).opacity === "0"));
  await links.nth(2).hover();
  assert.equal(await links.nth(2).locator("video").getAttribute("src"), null);
});

for (const [name, options] of Object.entries({
  desktop: { viewport: { width: 1440, height: 900 } }, narrow: { viewport: { width: 1000, height: 780 } },
})) {
  test(`every device stands whole on its card in the strip, with its film on the screen: ${name}`, async t => {
    const page = await open(t, "/", options);
    const cards = await page.locator(".preview-link .project-cover").evaluateAll(covers => covers.map(cover => {
      const [outer, device, screen] = [cover, cover.querySelector(".stage-device"), cover.querySelector(".stage-screen")].map(el => el?.getBoundingClientRect());
      const inside = box => box.left >= outer.left && box.right <= outer.right && box.top >= outer.top && box.bottom <= outer.bottom;
      // A showcase runs past the card, and says how much of its middle the laptops take up.
      const middle = box => {
        const [across, down] = ["--across", "--down"].map(name => box.width * getComputedStyle(cover.querySelector(".stage-showcase")).getPropertyValue(name));
        return new DOMRect(box.x + (box.width - across) / 2, box.y + (box.height - down) / 2, across, down);
      };
      // The screen is drawn from the camera that took the picture, so it has to land within the device.
      return { ratio: outer.width / outer.height, whole: !device || inside(cover.querySelector(".stage-showcase") ? middle(device) : device),
        seated: !screen || (screen.left >= device.left && screen.right <= device.right && screen.top >= device.top && screen.bottom <= device.bottom && screen.width > device.width / 4) };
    }));
    assert.equal(cards.length, slugs.length);
    for (const [i, { ratio, whole, seated }] of cards.entries()) {
      assert.ok(Math.abs(ratio - 850 / 548) < 0.02 && whole && seated, `${slugs[i]}: ${JSON.stringify(cards[i])}`);
    }
  });
}

for (const [name, viewport] of Object.entries({ iPad: { width: 834, height: 1194 }, iPhone: { width: 390, height: 844 } })) {
  test(`a touch screen gets the prints, and no stage or film: ${name}`, async t => {
    const requests = [];
    const page = await open(t, "/", { viewport, hasTouch: true, isMobile: true }, requests);
    const prints = await page.locator(".preview-print").evaluateAll(images => images.map(img => {
      const { width, height } = img.getBoundingClientRect();
      return { src: img.getAttribute("src"), ratio: width / height };
    }));
    assert.deepEqual(prints.map(({ src }) => src), slugs.map(slug => `/prints/${slug}.webp`));
    assert.ok(prints.every(({ ratio }) => Math.abs(ratio - 850 / 548) < 0.02), JSON.stringify(prints));
    assert.deepEqual(requests.filter(path => path.startsWith("/stages/") || path.endsWith(".mp4")), []);
  });
}

test("a reduced-motion visit shows a still stage over the print at once, and no film", async t => {
  const requests = [];
  const page = await open(t, "/", { reducedMotion: "reduce" }, requests);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.locator(".preview-link").first().hover();
  assert.deepEqual(await stagesUp(page), only("vinskal"));
  assert.equal(await page.locator(".previews video[src]").count(), 0);
  assert.deepEqual(requests.filter(path => path.endsWith(".mp4")), []);
  assert.deepEqual(secondStills(requests), []);
});

for (const [path, selector] of [["/", ".preview-link"], ["/work/", ".specimen-label"]]) {
  test(`ThorDDD stays static on hover and keyboard focus on ${path}`, async t => {
    const page = await open(t, path);
    const requests = [];
    page.on("request", request => {
      const { pathname } = new URL(request.url());
      if (pathname.endsWith("/thorddd.mp4")) requests.push(pathname);
    });
    if (path === "/") await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    const link = page.locator(selector + '[href="/work/thorddd/"]');
    await link.hover();
    await page.mouse.move(1, 1);
    await link.press("Tab");
    await page.keyboard.press("Shift+Tab");
    assert.ok(await link.evaluate(el => el.matches(":focus-visible")));
    await page.waitForLoadState("networkidle");
    assert.deepEqual(requests, []);
  });
}

test("Wirt Dash has one launch action, a static reduced-motion poster and no embedded player", async t => {
  const page = await open(t, "/work/wirt-dash/", {
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce",
  });
  const hero = page.locator("#demo");
  const video = hero.locator("video");
  await video.scrollIntoViewIfNeeded();
  assert.equal(await hero.locator("iframe, video[controls]").count(), 0);
  assert.equal(await video.evaluate(v => v.readyState), 0);
  assert.equal(await page.locator('article a[href="/wirt-dash/"]:visible').count(), 1);
  assert.equal(await hero.getByRole("link", { name: "Play Wirt Dash ↗" }).getAttribute("href"), "/wirt-dash/");
  assert.ok(await video.evaluate(async v => {
    const image = new Image();
    image.src = v.poster;
    await image.decode();
    return v.paused && image.naturalWidth >= 1200 && image.naturalHeight < image.naturalWidth;
  }));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await checkPlayback(video, "/previews/wirt-dash-1200.mp4");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => document.querySelector("#demo video").paused);
});
