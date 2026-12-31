// Drive the exported /world/ in headless Chrome. Needs `npm run build` first.
//   node scripts/verify-world.mjs [desktop] [mobile] [zones] [fallback] [motion] [keys] [moods] [lifecycle] [--gpu]
// No part named means all of them. The software rasteriser is the default, --gpu uses the hardware
// and prints a frame rate. Screenshots go to .verify-shots/.
import assert from "node:assert/strict";
import { serve } from "./serve-export.mjs";
import { mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { register } from "node:module";
import { isAbsolute, join, relative, resolve } from "node:path";
import { launchChrome } from "./launch-chrome.mjs";
import { NO_GL, SOFTWARE_GL, deviceFor, isMain, settled } from "./world/capture.mjs";

const HARDWARE_GL = ["--use-angle=default", "--ignore-gpu-blocklist"];
/** The whole visit, models and light included, on a server that compresses nothing. */
const MAX_TRANSFER = 9_000_000;

const root = resolve(import.meta.dirname, "..");
const read = (file) => readFileSync(file, "utf8");
const { artifacts, hud } = JSON.parse(read(join(root, "src/components/world/plaques.json")));
const STOPS = ["overview", "projects", "keyboard", "rig", "music", "games"];
const games = JSON.parse(read(join(root, "src/content/games.json")));
const room = JSON.parse(read(join(root, "src/components/world/room.json")));
const nameOf = (stop) => (stop === "overview" ? hud.overview.label : artifacts[stop].title);

export function resolveStaticPath(outDir, rawUrl) {
  if (typeof outDir !== "string" || !outDir || typeof rawUrl !== "string" || !rawUrl) {
    return null;
  }
  const rawPath = rawUrl.split(/[?#]/, 1)[0];
  if (!rawPath.startsWith("/") || rawPath.startsWith("//")) {
    return null;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(rawPath);
  } catch {
    return null;
  }
  if (pathname.includes("\0") || pathname.includes("\\")) {
    return null;
  }
  const normalizedPath = pathname.endsWith("/") ? `${pathname}index.html` : pathname;
  const relInput = normalizedPath.replace(/^\/+/, "");
  if (/^[a-zA-Z]:/.test(relInput)) {
    return null;
  }
  const rootDir = resolve(outDir);
  const candidate = resolve(rootDir, relInput);
  const rel = relative(rootDir, candidate);
  if (!rel || rel === ".." || rel.startsWith("../") || rel.startsWith("..\\") || isAbsolute(rel)) {
    return null;
  }
  return candidate;
}

/** Open a page that records every console, page and HTTP error, run the checks, and always close it. */
export async function withPage(browser, options, errors, run) {
  const page = await browser.newPage(options);
  try {
    page.on("console", (message) => {
      const text = message.text();
      // The fallback check loses the context on purpose. Anywhere else a loss fails the wait for a view.
      if (/context.?lost/i.test(text)) return;
      // The software rasteriser compiles shaders one at a time, and three says so.
      if (text.includes("KHR_parallel_shader_compile")) return;
      if (message.type() === "error" || /THREE\.WebGL|GL_INVALID|WebGL: |hydrat/i.test(text)) {
        errors.push(text);
        console.error(text);
      }
    });
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
    });
    return await run(page);
  } finally {
    await page.close();
  }
}

const pressedRow = (page) => page.locator('.case[aria-pressed="true"]');
const hashOf = (page) => page.evaluate(() => location.hash);
const rail = (page, stop) => page.locator(".rail").getByRole("button", { name: nameOf(stop), exact: true });
const heading = (page, stop) => page.getByRole("heading", { level: 2, name: nameOf(stop), exact: true });
const frames = (page, count = 3) =>
  page.evaluate(async (n) => {
    for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame);
  }, count);

async function arrived(page, stop) {
  await settled(page, stop);
  assert.equal(await hashOf(page), stop === "overview" ? "" : `#${stop}`);
  assert.equal(await page.locator(".plaque article").count(), stop === "overview" ? 0 : 1);
  if (stop !== "overview") assert(await heading(page, stop).isVisible(), `${stop} plaque`);
}

/** Nothing leaves the viewport, no text is cut, and nothing in the interface overlaps. */
async function assertFits(page, label) {
  const problems = await page.evaluate(() => {
    const found = [];
    const visible = (el) => el.checkVisibility({ visibilityProperty: true }) && el.getBoundingClientRect().width > 0;
    const note = (what, el) => found.push(`${what}: ${el.outerHTML.slice(0, 90)}`);
    const contents = (el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getBoundingClientRect();
    };
    const flat = document.querySelector(".directory");
    for (const el of document.querySelectorAll("body, header, header *, .top, .top *, .rail, .rail *, .hint, .plaque, article, article *, .directory *")) {
      if (!visible(el)) continue;
      // A strip of covers or tabs slides sideways, so what is in it may lie past the edge.
      if (el.closest(".strip") && el.closest(".strip").scrollWidth > el.closest(".strip").clientWidth) continue;
      const box = el.getBoundingClientRect();
      if (box.left < -1 || box.right > innerWidth + 1) note("off the side", el);
      const { top, bottom } = el.matches(".site-header a") ? contents(el) : box;
      if (!flat && !el.matches(".site-header nav, .site-header nav > span") && (top < -1 || bottom > innerHeight + 1)) note("off the page", el);
      // The strip of covers bleeds to the edge of the panel, past the box it is in.
      if (el.clientWidth && el.scrollWidth > el.clientWidth + 1 && !el.querySelector(".strip")) note("text cut", el);
    }
    if (flat) return found;
    const card = document.querySelector(".plaque");
    if (card.scrollHeight > card.clientHeight + 1) note("plaque scrolls", card);
    const parts = ["[data-home-mark]", ".mood", "header nav", ".rail", ".plaque", ".hint"]
      .map((name) => document.querySelector(name))
      .filter((el) => el && visible(el) && el.getBoundingClientRect().height > 0);
    parts.forEach((a, i) =>
      parts.slice(i + 1).forEach((b) => {
        const [p, q] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
        if (p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom) note(`overlaps ${b.className || b.tagName}`, a);
      }),
    );
    return found;
  });
  assert.deepEqual(problems, [], label);
  if (await page.locator(".directory").count()) return;
  const { coverFor } = await import("../src/components/world/World.tsx");
  const boxes = await interfaceBoxes(page);
  const { top, right, bottom } = coverFor(...boxes);
  const free = ((boxes[0].width - right) * (boxes[0].height - top - bottom)) / (boxes[0].width * boxes[0].height);
  assert(free > 0.3, `${label}: the interface leaves ${Math.round(free * 100)}% of the view to the object`);
}

/** The view, header, rail and plaque, in the order `coverFor` takes them. */
const interfaceBoxes = (page) =>
  page.evaluate(() =>
    [".studio", ".top", ".rail", ".plaque"].map((name) => document.querySelector(name).getBoundingClientRect().toJSON()),
  );

/** The stage's camera at a stop, as a function from a point in the room to a point on the page. `near` is the library shelf. */
async function projector(page, stop, near = false) {
  const { Vector3, PerspectiveCamera } = await import("three");
  const { frame, shotFor, stand } = await import("../src/components/world/shots.ts");
  const { coverFor } = await import("../src/components/world/World.tsx");
  const boxes = await interfaceBoxes(page);
  const { width, height } = boxes[0];
  const shot = shotFor(stop, { width, height }, near);
  const { fov, distance, shiftX, shiftY } = frame(shot, { width, height }, coverFor(...boxes));
  const camera = new PerspectiveCamera(fov, width / height, 0.05, 16);
  camera.position.set(...stand(shot.target, shot.yaw, shot.pitch, distance));
  camera.lookAt(...shot.target);
  camera.setViewOffset(width, height, shiftX, shiftY, width, height);
  camera.updateMatrixWorld();
  return (point) => {
    const { x, y } = new Vector3(...point).project(camera);
    return [((x + 1) / 2) * width, ((1 - y) / 2) * height];
  };
}

/** Where an artifact stands on screen in the overview. The hover chip confirms the aim. */
async function aim(page, id) {
  const { shotFor } = await import("../src/components/world/shots.ts");
  const { width, height } = (await interfaceBoxes(page))[0];
  const [x, y] = (await projector(page, "overview"))(shotFor(id, { width, height }).target);
  for (const [dx, dy] of [[0, 0], [0, 14], [0, 28], [-20, 10], [20, 10], [0, -14], [-40, 20], [40, 20], [0, 44]]) {
    await page.mouse.move(x + dx, y + dy);
    await frames(page, 2);
    const chip = page.locator(".chip.shown");
    if ((await chip.count()) && (await chip.textContent()).startsWith(nameOf(id))) return [x + dx, y + dy];
  }
  assert.fail(`${id} not found near ${Math.round(x)}, ${Math.round(y)}`);
}

async function assertTransfer(page, label) {
  const total = await page.evaluate(() =>
    [...performance.getEntriesByType("resource"), ...performance.getEntriesByType("navigation")].reduce(
      (sum, entry) => sum + entry.transferSize,
      0,
    ),
  );
  console.log(label, "transferred without compression", total);
  assert(total > 0 && total < MAX_TRANSFER, `${label} transferred ${total} bytes`);
}

/** Every stop and every control except the ones that need motion. */
async function desktop(browser, { url, shots, errors }) {
  const options = { ...deviceFor(1440, 900).options, reducedMotion: "reduce" };
  await withPage(browser, options, errors, async (page) => {
    await page.goto(url);
    await arrived(page, "overview");
    assert(await page.locator(".hint").isVisible());
    await assertTransfer(page, "desktop");
    for (const stop of STOPS) {
      await rail(page, stop).click();
      await arrived(page, stop);
      assert.equal(await rail(page, stop).getAttribute("aria-current"), "true");
      await assertFits(page, `desktop ${stop}`);
      await page.screenshot({ path: join(shots, `world-desktop-${stop}.png`), timeout: 90_000 });
      if (stop === "music") await deck(page);
    }
    console.log("desktop: six stops by rail, live-only deck");

    const focused = () => page.evaluate(() => document.activeElement.getAttribute("aria-current"));
    await page.keyboard.press("Escape");
    await arrived(page, "overview");
    assert.equal(await focused(), "true", "Escape returns focus to the rail");
    assert(!(await page.locator(".hint").isVisible()), "the hint does not come back");
    for (const [key, stop] of [["ArrowRight", "projects"], ["ArrowLeft", "overview"], ["ArrowLeft", "games"]]) {
      await page.keyboard.press(key);
      await arrived(page, stop);
    }
    await page.getByRole("button", { name: hud.controls.closeButtonAria, exact: true }).click();
    await arrived(page, "overview");
    assert.equal(await focused(), "true", "closing returns focus to the rail");

    await page.keyboard.press("Shift+ArrowRight");
    await page.evaluate(() => {
      const input = document.createElement("input");
      input.id = "verify-input";
      document.body.append(input);
      input.focus();
    });
    await page.keyboard.press("ArrowRight");
    await page.evaluate(() => document.getElementById("verify-input").remove());
    await arrived(page, "overview");
    console.log("desktop: arrows, Escape, close, editable and modifier guards");

    for (const id of STOPS.slice(1)) {
      await page.mouse.click(...(await aim(page, id)));
      await arrived(page, id);
      assert.equal(await page.locator(".chip.shown").count(), 0, "the chip leaves with the pick");
      await page.keyboard.press("Escape");
      await arrived(page, "overview");
    }
    console.log("desktop: all five stations found and picked in the overview");

    // Collapse and restore must not throw or poison the renderer.
    for (const size of ["0px", ""]) {
      await page.locator("canvas").evaluate((el, value) => {
        el.style.width = el.style.height = value;
      }, size);
      await frames(page);
    }
    await page.evaluate(() => (location.hash = "rig"));
    await arrived(page, "rig");
    await page.evaluate(() => (location.hash = "nowhere"));
    await settled(page, "overview");
    assert.equal(await page.locator(".plaque article").count(), 0);

    // 1440 x 900 at 200% zoom.
    await page.setViewportSize({ width: 720, height: 450 });
    for (const stop of STOPS) {
      await page.evaluate((id) => (location.hash = id), stop);
      await settled(page, stop);
      await assertFits(page, `zoomed ${stop}`);
    }
    console.log("desktop: empty canvas, hashchange, unknown hash, 200% zoom");
  });
  await withPage(browser, options, errors, async (page) => {
    await page.goto(`${url}#games`);
    await arrived(page, "games");
    assert(await page.getByRole("heading", { name: "Zenless Zone Zero" }).isVisible());
    await page
      .locator("canvas")
      .evaluate((el) => el.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext());
    await assertDirectory(page, "lost context");
    console.log("desktop: hash on load, lost context shows the directory");
  });
}

/** Playback comes from the feed alone. Nothing here starts the record. */
async function deck(page) {
  await page.locator(".plaque .track").waitFor();
  assert.equal(await page.locator(".plaque .track button").count(), 0);
}

/** Move over the canvas until something on it can be pressed. */
async function findPressable(page, points) {
  for (const [x, y] of points) {
    await page.mouse.move(x, y);
    await frames(page, 2);
    if ((await page.locator("canvas").evaluate((el) => el.style.cursor)) === "pointer") return [x, y];
  }
  assert.fail("nothing to press on the model");
}

/** The three browsers. Each works from its panel and from the model, and the two stay in step. */
async function zones(browser, { url, shots, errors }) {
  const options = { ...deviceFor(1440, 900).options, reducedMotion: "reduce" };
  const shoot = (page, name) => page.screenshot({ path: join(shots, `world-zone-${name}.png`), timeout: 90_000 });
  await withPage(browser, options, errors, async (page) => {
    const title = page.locator(".plaque .detail h3");
    await page.goto(`${url}#projects`);
    await arrived(page, "projects");
    const tabs = page.locator(".plaque .tabs button");
    const names = await tabs.allTextContents();
    assert.deepEqual(names, ["Ridu Station", "Thock & Co.", "ThorDDD", "Vinskal", "Corp", "R&R Custom Homes", "Wirt Dash", "SeoulWalk", "Cyberworlds", "NIGHTLINE 90", "kslop", "About"]);
    for (const [i, name] of names.entries()) {
      await tabs.nth(i).click();
      assert.equal(await title.textContent(), name);
      const href = await page.locator(".plaque .actions a").first().getAttribute("href");
      assert(href.startsWith("/") && resolveStaticPath(join(root, "out"), href), href);
      statSync(resolveStaticPath(join(root, "out"), href));
    }
    // The monitor lists the same projects down its left side, with About last.
    const column = Array.from({ length: 12 }, (_, i) => [150 + (i % 2) * 60, 440 - i * 22]);
    await page.mouse.click(...(await findPressable(page, column)));
    await frames(page, 2);
    const picked = await title.textContent();
    assert.notEqual(picked, "About", "the monitor picks a project");
    await page.keyboard.press("Escape");
    await arrived(page, "overview");
    await page.keyboard.press("1");
    await arrived(page, "projects");
    assert.equal(await title.textContent(), picked, "the project stays open");
    await page.keyboard.press("ArrowDown");
    assert.equal(await title.textContent(), names[(names.indexOf(picked) + 1) % names.length]);
    await shoot(page, "projects");
    console.log(`zones: ${names.length} entries by tab, by key and on the monitor`);

    await page.keyboard.press("4");
    await arrived(page, "music");
    const covers = page.locator(".plaque .covers button");
    assert((await covers.count()) >= 6);
    await covers.nth(1).click();
    const name = await covers.nth(1).getAttribute("aria-label");
    assert.equal(await title.textContent(), name);
    const player = page.locator(".plaque .actions button");
    assert.equal(await player.textContent().then((words) => words.trim()), artifacts.music.rack.load);
    await player.click();
    assert.equal(await player.textContent().then((words) => words.trim()), artifacts.music.rack.eject);
    await frames(page);
    await shoot(page, "music");
    await player.click();
    await covers.nth(1).click();
    assert.equal(await title.count(), 0, "the disc goes back");
    const { onWall } = await import("../src/components/world/room.ts");
    const discAt = await projector(page, "music");
    await page.mouse.click(...(await findPressable(page, [0.18, 0.34, 0.5, 0.67].flatMap((along) => [0.44, 0.61].map((up) => discAt(onWall("music", along, up, 0.08)))))));
    await title.waitFor();
    console.log("zones: a CD out, into the player and back, from the panel and from the rack");

    await page.keyboard.press("5");
    await arrived(page, "games");
    const rows = page.locator(".plaque .games li");
    assert.equal(await rows.count(), 3);
    await page.getByRole("button", { name: new RegExp(`^${artifacts.games.libraryLabel}`) }).click();
    assert.equal(await rows.count(), games.length);
    await page.getByRole("button", { name: "Cyberpunk 2077", exact: true }).click();
    assert.equal(await pressedRow(page).count(), 1);
    await frames(page);
    await shoot(page, "games");
    await page.getByRole("button", { name: "Cyberpunk 2077", exact: true }).click();
    assert.equal(await pressedRow(page).count(), 0, "the case goes back");
    // Every spine on the shelf is a box of its own, and pulls out the game that is printed on it.
    const shelf = await projector(page, "games", true);
    for (const [i, { title: game }] of games.entries()) {
      await page.mouse.click(...(await findPressable(page, [shelf(await spineOf(i))])));
      await frames(page, 2);
      assert.equal(await pressedRow(page).getAttribute("aria-label"), game, "the spine and its row agree");
      if (i === 0) await shoot(page, "spine");
      await pressedRow(page).click();
      assert.equal(await pressedRow(page).count(), 0, "the case goes back");
    }
    // A spine picked from the wide view opens the library with that game in hand.
    await page.getByRole("button", { name: artifacts.games.topLabel, exact: true }).click();
    assert.equal(await rows.count(), 3);
    const wall = await projector(page, "games");
    await page.mouse.click(...(await findPressable(page, [wall(await spineOf(games.length - 1))])));
    await frames(page, 2);
    assert.equal(await rows.count(), games.length, "the library opens");
    assert.equal(await pressedRow(page).getAttribute("aria-label"), games.at(-1).title);
    assert.equal(await page.locator(".sound").count(), games.some(({ audioSrc }) => audioSrc) ? 1 : 0);
    console.log("zones: top three, every spine on the shelf, and the library from either side");
  });
}

/** The pager, swipes, target sizes, and a phone on its side. */
/** The middle of a spine on the library shelf. */
async function spineOf(i) {
  const { onWall } = await import("../src/components/world/room.ts");
  const { library } = room;
  return onWall("games", (i - (games.length - 1) / 2) * library.step, library.shelf + 0.2, -0.045);
}

async function mobile(browser, { url, shots, errors }) {
  const options = { ...deviceFor(390, 844).options, reducedMotion: "reduce" };
  await withPage(browser, options, errors, async (page) => {
    await page.goto(url);
    await arrived(page, "overview");
    await assertTransfer(page, "mobile");
    const [back, next] = [page.locator(".pager button").first(), page.locator(".pager button").last()];
    for (const stop of STOPS) {
      if (stop !== "overview") await next.tap();
      await arrived(page, stop);
      await assertFits(page, `mobile ${stop}`);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll(".pager button, .plaque a, .plaque button, header a, .mood button")]
          .filter((el) => el.checkVisibility() && el.getBoundingClientRect().height < 43.9)
          .map((el) => el.textContent),
      );
      assert.deepEqual(small, [], `mobile ${stop} targets`);
      const share = await page.locator(".plaque").evaluate((el) => el.offsetHeight / innerHeight);
      assert(share <= 0.38, `mobile ${stop} plaque takes ${share}`);
      await page.screenshot({ path: join(shots, `world-mobile-${stop}.png`), timeout: 90_000 });
    }
    await next.tap();
    await arrived(page, "overview");
    await back.tap();
    await arrived(page, "games");
    await swipe(page, ".plaque .about", 120);
    await arrived(page, "music");
    await swipe(page, ".pager p", -120);
    await arrived(page, "games");
    console.log("mobile: six stops by pager, wrap, swipes, 44 px targets");

    await page.getByRole("button", { name: artifacts.games.libraryLabel }).tap();
    await frames(page, 2);
    await page.touchscreen.tap(...(await projector(page, "games", true))(await spineOf(games.length - 1)));
    await page.locator(`.case[aria-label="${games.at(-1).title}"][aria-pressed="true"]`).waitFor();
    await frames(page, 2);
    const hidden = await page.locator('.case[aria-pressed="true"]').evaluate((el) => el.getBoundingClientRect().bottom - document.querySelector(".plaque").getBoundingClientRect().bottom);
    assert(hidden <= 1, `the row of a tapped spine is ${hidden} px out of sight`);
    console.log("mobile: a tapped spine comes out and shows its row");

    await page.setViewportSize({ width: 844, height: 390 });
    for (const stop of STOPS) {
      await page.evaluate((id) => (location.hash = id), stop);
      await settled(page, stop);
      await assertFits(page, `landscape ${stop}`);
      await page.screenshot({ path: join(shots, `world-landscape-${stop}.png`), timeout: 90_000 });
    }
    console.log("mobile: six stops in landscape");
  });
}

/** Press a key and say whether the stage used it. The page then keeps that key from the browser. */
async function typed(page, code) {
  await page.evaluate(() => {
    window.lastKeys ??= (window.addEventListener("keydown", (event) => (window.lastKeys[event.code] = event)), {});
  });
  await page.keyboard.press(code);
  return page.evaluate((name) => window.lastKeys[name].defaultPrevented, code);
}

/** Every way to reach a station from the keyboard, and everything that must not. */
async function keys(browser, { url, errors }) {
  const options = { viewport: { width: 720, height: 450 }, reducedMotion: "reduce" };
  await withPage(browser, options, errors, async (page) => {
    await page.goto(url);
    await arrived(page, "overview");
    // The keyboard comes last, because it keeps the digits once the camera is on it.
    for (const digit of [5, 4, 3, 1, 2]) {
      await page.keyboard.press(String(digit));
      await arrived(page, STOPS[digit]);
    }
    for (const code of ["Digit1", "Digit2", "Digit5", "BracketLeft", "BracketRight"]) {
      assert.equal(await typed(page, code), true, `${code} presses its key`);
      assert.equal(await hashOf(page), "#keyboard", `${code} does not leave the keyboard`);
    }
    console.log("keys: 1 to 5, and the keyboard types its own digits and brackets");

    for (const [key, stop] of [
      ["Escape", "overview"], ["]", "projects"], ["ArrowRight", "keyboard"], ["ArrowRight", "rig"], ["]", "music"],
      ["[", "rig"], ["[", "keyboard"], ["Escape", "overview"], ["[", "games"], ["]", "overview"],
    ]) {
      await page.keyboard.press(key);
      await arrived(page, stop);
    }
    console.log("keys: brackets, arrows and Escape");

    for (const modifier of ["Control", "Alt", "Meta"]) {
      for (const key of ["3", "]"]) await page.keyboard.press(`${modifier}+${key}`);
    }
    await page.evaluate(() => {
      for (const tag of ["input", "textarea", "div"]) {
        const field = document.createElement(tag);
        if (tag === "div") field.contentEditable = "true";
        field.className = "verify-field";
        document.body.append(field);
      }
    });
    for (const field of await page.locator(".verify-field").all()) {
      await field.focus();
      await page.keyboard.type("3[]");
      assert.equal(await field.evaluate((el) => el.value ?? el.textContent), "3[]", "a field keeps what is typed in it");
    }
    await page.evaluate(() => document.querySelectorAll(".verify-field").forEach((field) => field.remove()));
    await arrived(page, "overview");
    await page.locator(".mood button").last().click();
    await page.keyboard.press("3");
    await arrived(page, "rig");
    console.log("keys: modifiers and fields are left alone, and a pressed button does not hold on to them");
  });
}

/** Text on the interface with less than 4.5:1 contrast against the panel it is on. */
const faint = (page) =>
  page.evaluate(() => {
    const light = (color) => {
      const [r, g, b] = color.match(/[\d.]+/g).map((value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const paper = (el) => {
      const { backgroundColor } = getComputedStyle(el);
      return /, 0\)$|transparent/.test(backgroundColor) ? paper(el.parentElement) : backgroundColor;
    };
    return [...document.querySelectorAll(".studio :not(.unseen)")]
      .filter((el) => el.checkVisibility({ visibilityProperty: true }) && [...el.childNodes].some((node) => node.nodeType === 3 && node.data.trim()))
      .map((el) => {
        const [a, b] = [light(getComputedStyle(el).color), light(paper(el))];
        return { text: el.textContent, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
      })
      .filter(({ ratio }) => ratio < 4.5);
  });

/** The average colour of a part of the page. */
async function tone(page, clip) {
  const png = (await page.screenshot({ clip, timeout: 90_000 })).toString("base64");
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const context = new OffscreenCanvas(1, 1).getContext("2d");
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, 1, 1);
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    return { r, g, b, sum: r + g + b };
  }, png);
}

/** Each mood relights the room, keeps the interface readable, and is there on the next visit. */
async function moods(browser, { url, shots, errors }) {
  const { MOODS, moodLabel } = await import("../src/components/world/mood.ts");
  const button = (page, mood) => page.getByRole("button", { name: moodLabel[mood], exact: true });
  const pressed = (page, mood) => page.locator(`.studio[data-mood="${mood}"] .mood [aria-pressed="true"]`, { hasText: moodLabel[mood] }).waitFor();
  const lit = (page, mood) => page.locator(`canvas.ready[data-mood="${mood}"]`).waitFor({ timeout: 90_000 });

  async function relight(width, height) {
    const { name, options } = deviceFor(width, height);
    await withPage(browser, { ...options, reducedMotion: "reduce" }, errors, async (page) => {
      await page.goto(`${url}#projects`);
      await arrived(page, "projects");
      // The window shows the sky, and what is under its sill shows the light in the room.
      const sill = Math.round((await projector(page, "projects"))([0, 0.5, room.wall])[1]);
      const tones = {};
      const skies = {};
      for (const mood of MOODS) {
        await button(page, mood).click();
        await lit(page, mood);
        await pressed(page, mood);
        await frames(page);
        assert.deepEqual(await faint(page), [], `${name} ${mood}`);
        await assertFits(page, `${name} ${mood}`);
        tones[mood] = await tone(page, { x: 0, y: sill, width, height: height - sill });
        skies[mood] = await tone(page, { x: 0, y: 0, width, height: sill });
        await page.screenshot({ path: join(shots, `world-${name}-${mood}.png`), timeout: 90_000 });
      }
      const { afterHours, twilight, studioLamp } = tones;
      const warmth = ({ r, b }) => r / b;
      assert(warmth(studioLamp) > warmth(afterHours) && warmth(afterHours) > warmth(twilight), "the lamps are warm and the dusk is cool");
      assert(warmth(skies.twilight) > warmth(skies.afterHours) && warmth(skies.twilight) > warmth(skies.studioLamp), "the last light is in the window");
      for (const [mood, { sum }] of Object.entries(tones)) assert(sum > 45 && sum < 330, `${mood} is a night that can be seen: ${sum}`);
      console.log("moods:", name, "average colour", JSON.stringify(tones), "sky", JSON.stringify(skies));
      if (name === "mobile") return;
      await page.reload();
      await pressed(page, "studioLamp");
      await lit(page, "studioLamp");
      console.log("moods: kept over a reload");
    });
  }

  async function blocked() {
    await withPage(browser, { ...deviceFor(1440, 900).options, reducedMotion: "reduce" }, errors, async (page) => {
      await page.addInitScript(() =>
        Object.defineProperty(window, "localStorage", {
          get() {
            throw new DOMException("Access is denied.", "SecurityError");
          },
        }),
      );
      await page.goto(url);
      await pressed(page, "afterHours");
      await button(page, "twilight").click();
      await pressed(page, "twilight");
      console.log("moods: work with storage blocked");
    });
  }

  await blocked();
  await relight(1440, 900);
  await relight(390, 844);
}

async function swipe(page, selector, dx) {
  const box = await page.locator(selector).boundingBox();
  const [x, y] = [box.x + box.width / 2 - dx / 2, box.y + box.height / 2];
  const session = await page.context().newCDPSession(page);
  const send = (type, touchPoints) => session.send("Input.dispatchTouchEvent", { type, touchPoints });
  await send("touchStart", [{ x, y }]);
  for (let i = 1; i <= 6; i++) {
    await send("touchMove", [{ x: x + (dx * i) / 6, y }]);
    // The pace of a finger. A faster flick makes the browser spend the next tap on stopping it.
    await page.waitForTimeout(40);
  }
  await send("touchEnd", []);
  await session.detach();
}

async function assertDirectory(page, label) {
  await page.locator(".directory").waitFor();
  for (const stop of STOPS.slice(1)) assert(await heading(page, stop).isVisible(), `${label} ${stop}`);
  const hrefs = await page.locator(".directory article a").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  const expected = Object.values(artifacts).flatMap(({ primaryAction, secondaryAction, about }) =>
    [primaryAction, secondaryAction, about].flatMap((action) => action?.href ?? []),
  );
  assert.deepEqual(expected.filter((href) => !hrefs.includes(href)), [], label);
  assert(hrefs.includes("/work/vinskal/") && hrefs.includes("/work/ridu-station/"), `${label} projects`);
  assert.equal(await page.locator(".directory .games li").count(), games.length, label);
  await assertFits(page, label);
  await page.mouse.wheel(0, 600);
  await page.waitForFunction(() => scrollY > 0);
}

async function fallback(browser, { url, shots, errors }) {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const { name, options } = deviceFor(width, height);
    for (const javaScriptEnabled of [true, false]) {
      // Touch emulation has no wheel, so the scroll check runs on a plain page of the same size.
      await withPage(browser, { viewport: options.viewport, javaScriptEnabled }, errors, async (page) => {
        await page.goto(url);
        const label = `${name} ${javaScriptEnabled ? "without WebGL" : "without scripts"}`;
        if (javaScriptEnabled) {
          await assertDirectory(page, label);
          await page.evaluate(() => scrollTo(0, 0));
        } else {
          for (const stop of STOPS.slice(1)) await heading(page, stop).waitFor();
        }
        await page.screenshot({ path: join(shots, `world-${label.replaceAll(" ", "-")}.png`), fullPage: true });
        console.log("fallback:", label);
      });
    }
  }
}

/** The view as 24 by 15 patches of light, so that two moments can be compared without their grain. */
async function patches(page) {
  const png = (await page.screenshot({ timeout: 90_000 })).toString("base64");
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const context = new OffscreenCanvas(24, 15).getContext("2d");
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, 24, 15);
    return [...context.getImageData(0, 0, 24, 15).data];
  }, png);
}
const apart = (a, b) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;

/** Pull the view sideways from a point, as a hand would, and let go. */
async function pull(page, [x, y], dx, steps = 6) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) await page.mouse.move(x + (dx * i) / steps, y);
  await page.mouse.up();
}

/** A look round the room by hand: it turns, picks nothing, and comes home by itself unless motion is reduced. */
async function lookAround(browser, { url, errors }, viewport) {
  const spot = [viewport.width * 0.5, viewport.height * 0.3];
  await withPage(browser, { viewport, reducedMotion: "no-preference" }, errors, async (page) => {
    await page.goto(url);
    await arrived(page, "overview");
    await page.mouse.move(...spot);
    await page.waitForTimeout(1200);
    const before = await patches(page);
    await pull(page, spot, viewport.width * 0.3);
    await page.waitForTimeout(1500);
    const turned = apart(before, await patches(page));
    assert.equal(await hashOf(page), "", "a drag through the room picks nothing");
    await page.mouse.move(...spot);
    await page.waitForTimeout(8000);
    const home = apart(before, await patches(page));
    console.log("motion: look round, turned by", turned.toFixed(2), "and home within", home.toFixed(2));
    assert(turned > 1.5 && home < turned / 3, "the view turns with the hand and comes home");
    // A hand that shakes a little still clicks.
    const [x, y] = await aim(page, "music");
    await page.waitForTimeout(600);
    await pull(page, [x, y], 3, 1);
    await arrived(page, "music");
  });
  await withPage(browser, { viewport, reducedMotion: "reduce" }, errors, async (page) => {
    await page.goto(url);
    await arrived(page, "overview");
    const before = await patches(page);
    await pull(page, spot, viewport.width * 0.3);
    await frames(page, 4);
    const turned = await patches(page);
    assert(apart(before, turned) > 1.5, "a drag still turns the view");
    await page.mouse.move(spot[0], spot[1] + 60);
    await page.waitForTimeout(6500);
    assert(apart(turned, await patches(page)) < 0.4, "nothing moves on its own under reduced motion");
    console.log("motion: under reduced motion the view stays where it was put");
  });
}

/** The checks that need a running loop: wheel, typing, drag, a hidden tab, a move cut short, and rest. */
async function motion(browser, { url, errors, gpu }) {
  const viewport = gpu ? { width: 1440, height: 900 } : { width: 720, height: 450 };
  await lookAround(browser, { url, errors }, viewport);
  await withPage(browser, { viewport, reducedMotion: "no-preference" }, errors, async (page) => {
    await page.addInitScript(() => {
      const request = window.requestAnimationFrame;
      window.requestAnimationFrame = (callback) => {
        window.lastRequest = performance.now();
        return request(callback);
      };
    });
    await page.goto(url);
    await arrived(page, "overview");
    if (gpu) {
      const { count, elapsed } = await page.evaluate(async () => {
        const frame = () => new Promise(requestAnimationFrame);
        const start = await frame();
        let count = 0;
        let elapsed = 0;
        while (elapsed < 2000) {
          elapsed = (await frame()) - start;
          count++;
        }
        return { count, elapsed };
      });
      console.log("motion: overview frames/s", Math.round(count * 1000 / elapsed));
    }

    const [x, y] = [viewport.width / 2, viewport.height / 2];
    await page.mouse.move(x, y);
    // One flick, sent as one burst so that the software renderer cannot stretch it into several.
    const flick = (init) =>
      page.locator("canvas").evaluate((el, options) => {
        for (let i = 0; i < 4; i++) el.dispatchEvent(new WheelEvent("wheel", { bubbles: true, ...options }));
      }, init);
    await flick({ deltaY: 100, ctrlKey: true });
    assert.equal(await hashOf(page), "", "pinch zoom is not a step");
    await flick({ deltaY: 100 });
    await arrived(page, "projects");
    await page.waitForTimeout(900);
    await page.mouse.wheel(0, -120);
    await arrived(page, "overview");
    console.log("motion: one stop per wheel gesture");

    assert.equal(await typed(page, "KeyA"), false, "the overview does not type");
    await page.keyboard.press("2");
    await arrived(page, "keyboard");
    assert.equal(await typed(page, "KeyA"), true, "a letter presses its key");
    assert.equal(await typed(page, "Space"), true, "Space types while the rail has focus");
    assert.equal(await hashOf(page), "#keyboard");
    assert.equal(await typed(page, "Tab"), false, "Tab still moves focus");
    console.log("motion: typing");

    await page.mouse.move(x / 2, y);
    await page.mouse.down();
    for (let i = 1; i <= 5; i++) await page.mouse.move(x / 2 + i * 16, y);
    assert.equal(await page.locator("canvas").evaluate((el) => el.style.cursor), "grabbing");
    await page.mouse.up();
    assert.equal(await hashOf(page), "#keyboard", "a drag does not pick");

    await page.evaluate(async () => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      try {
        document.dispatchEvent(new Event("visibilitychange"));
        await new Promise((done) => setTimeout(done, 200));
      } finally {
        delete document.hidden;
        document.dispatchEvent(new Event("visibilitychange"));
      }
    });
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await arrived(page, "music");
    console.log("motion: drag, hidden tab, interrupted move");

    // The software rasteriser is slow enough to step down on its own.
    await page.mouse.move(x, y / 2);
    if (!gpu) await page.waitForFunction(() => Number(document.querySelector("canvas").dataset.quality) > 0, null, { timeout: 60_000 });
    console.log("motion: quality tier", await page.locator("canvas").getAttribute("data-quality"));

    await page.locator(".mood button").last().click();
    await frames(page, 2);
    assert.equal(await page.locator("canvas").getAttribute("data-mood"), "afterHours", "the light does not jump");
    await page.locator('canvas[data-mood="studioLamp"]').waitFor({ timeout: 90_000 });
    console.log("motion: the light changes gradually");

    const resting = (wanted) =>
      page.waitForFunction((rest) => performance.now() - window.lastRequest > 1500 === rest, wanted, { polling: 250, timeout: 60_000 });
    await resting(true);
    await page.mouse.move(x, y / 2);
    await resting(false);
    console.log("motion: the loop rests without input and wakes for the pointer");
  });
}

async function lifecycle(browser, { url, errors }) {
  const options = { viewport: { width: 390, height: 600 }, reducedMotion: "reduce" };
  await withPage(browser, options, errors, async (page) => {
    // Hold the parallel shader check open and lose the context while it is pending.
    await page.addInitScript(() => {
      const gl = WebGL2RenderingContext.prototype;
      const { getExtension, getProgramParameter, drawArrays } = gl;
      window.bitmaps = new Set();
      const decode = window.createImageBitmap;
      window.createImageBitmap = async (...args) => {
        const image = await decode(...args);
        bitmaps.add(image);
        return image;
      };
      gl.getExtension = function (name) {
        if (!location.search && !window.loss && name === "KHR_parallel_shader_compile") return { COMPLETION_STATUS_KHR: 0x91b1 };
        return getExtension.call(this, name);
      };
      gl.getProgramParameter = function (program, key) {
        if (key === 0x91b1 && !location.search && !window.loss) {
          window.loss = this.getExtension("WEBGL_lose_context");
          setTimeout(() => loss.loseContext(), 0);
          return false;
        }
        return getProgramParameter.call(this, program, key);
      };
      window.draws = 0;
      window.failDraw = location.search === "?fail-setup";
      const failure = new Error("Interrupted draw");
      const report = console.error;
      console.error = (...args) => {
        if (args[0] === failure) window.reported = true;
        else report(...args);
      };
      gl.drawArrays = function (...args) {
        if (window.failDraw) throw failure;
        window.draws++;
        return drawArrays.apply(this, args);
      };
      window.audio = [];
      const media = window.matchMedia;
      window.matchMedia = query => {
        const list = media(query);
        if (query.startsWith("(resolution:")) window.density = list;
        return list;
      };
      window.AudioContext = class extends AudioContext {
        constructor() { super(); audio.push(this); }
      };
    });
    await page.goto(url + "#keyboard");
    await page.locator(".directory").waitFor();
    await frames(page);
    const releasedImages = () => page.evaluate(() => bitmaps.size && [...bitmaps].every(image => !image.width));
    assert(await releasedImages(), "embedded images released");
    await page.evaluate(() => loss.restoreContext());
    await arrived(page, "keyboard");

    // Headless device emulation changes devicePixelRatio without sending the monitor change event.
    const density = ratio => page.evaluate(value => {
      Object.defineProperty(window, "devicePixelRatio", { configurable: true, value });
      window.density.dispatchEvent(new Event("change"));
    }, ratio);
    const pixels = width => page.waitForFunction(w => document.querySelector("canvas").width === w, width);
    await density(2);
    await pixels(Math.floor(390 * 1.75));
    await page.setViewportSize({ width: 720, height: 450 });
    await pixels(1440);
    await density(1);
    await pixels(720);
    const draws = () => page.evaluate(() => window.draws);
    const { shotFor } = await import("../src/components/world/shots.ts");
    const center = (await projector(page, "keyboard"))(shotFor("keyboard", page.viewportSize()).target);
    await findPressable(page, [center]);
    const hovered = await draws();
    await page.locator("canvas").dispatchEvent("pointerout");
    await frames(page);
    assert(await draws() > hovered, "clearing a hover redraws under reduced motion");
    await page.keyboard.down("a");
    await page.keyboard.press("Meta");
    const released = await page.evaluate(() =>
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyA", cancelable: true })));
    assert(released, "Meta already released the held key");
    await page.keyboard.up("a");
    await page.mouse.move(100, 160);
    await page.mouse.down();
    await page.locator("canvas").evaluate(el => el.dispatchEvent(new PointerEvent("pointerup", { pointerId: 17 })));
    await page.mouse.move(135, 160);
    const cursor = () => page.locator("canvas").evaluate(el => el.style.cursor);
    assert.equal(await cursor(), "grabbing");
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await page.mouse.move(180, 160);
    assert.notEqual(await cursor(), "grabbing");
    await page.mouse.up();
    assert(await page.evaluate(() => audio.length && audio.every(context => context.state === "closed")));

    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
    const paused = await draws();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await frames(page);
    assert.equal(await draws(), paused);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    await frames(page);
    assert(await draws() > paused);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await frames(page);
    const still = await draws();
    await frames(page);
    assert.equal(await draws(), still);
    console.log("lifecycle: shader interruption, bitmap release, restoration, DPR, input, audio, page cache and live motion");

    // The context has already recovered when the directory takes over.
    const old = await page.locator("canvas").elementHandle();
    await old.evaluate(el => el.dispatchEvent(new Event("webglcontextlost", { cancelable: true })));
    await old.waitForElementState("hidden");
    await arrived(page, "keyboard");
    await page.evaluate(() => { window.failDraw = true; window.dispatchEvent(new Event("resize")); });
    for (const phase of ["resize", "setup"]) {
      if (phase === "setup") await page.goto(url + "?fail-setup");
      await page.locator(".directory").waitFor();
      assert(await page.evaluate(() => window.reported), phase);
      assert(await releasedImages(), phase);
    }
    console.log("lifecycle: failed setup and later draws release images and open the directory");
  });
}

const parts = { desktop, mobile, zones, fallback, keys, moods, motion, lifecycle };

/** The studio's code may load on /world/ only. */
function checkIsolation(out) {
  const chunks = join(out, "_next/static/chunks");
  const world = readdirSync(chunks).filter(
    (name) => name.endsWith(".js") && /\/world\/dusk\.svg|Could not compile a studio shader/.test(read(join(chunks, name))),
  );
  assert(world.length >= 2, "the stage has a chunk of its own");
  console.log("World chunks", world.map((name) => [name, statSync(join(chunks, name)).size]));
  for (const [route, entry] of Object.entries({
    "/": "(horizon)",
    "/about/": "(horizon)/about",
    "/work/": "(paper)/work",
    "/links/": "(paper)/links",
  })) {
    const html = read(join(out, route, "index.html"));
    const manifest = read(join(root, ".next/server/app", entry, "page_client-reference-manifest.js"));
    const scripts = [...html.matchAll(/src="(\/_next\/static\/chunks\/[^"]+\.js)"/g)].map((match) => match[1]);
    assert(scripts.length);
    const initial = html + manifest + scripts.map((file) => read(join(out, file))).join("");
    assert(!world.some((file) => initial.includes(file)) && !/components\/world\/|\/world\/dusk\.svg/.test(initial), route);
    console.log(route, scripts.length, "initial scripts and route manifest clean");
  }
}

async function main(args) {
  const gpu = args.includes("--gpu");
  const named = args.filter((arg) => arg !== "--gpu");
  const unknown = named.filter((name) => !Object.hasOwn(parts, name));
  assert.deepEqual(unknown, [], `parts are ${Object.keys(parts).join(", ")}`);
  const out = join(root, "out");
  const shots = join(root, ".verify-shots");
  mkdirSync(shots, { recursive: true });
  checkIsolation(out);
  register("./world/ts-loader.mjs", import.meta.url);

  const server = await serve(out);
  const run = { url: `http://127.0.0.1:${server.address().port}/world/`, shots, errors: [], gpu };
  try {
    for (const name of named.length ? named : Object.keys(parts)) {
      const started = Date.now();
      const browser = await launchChrome(name === "fallback" ? NO_GL : gpu ? HARDWARE_GL : SOFTWARE_GL);
      try {
        await parts[name](browser, run);
      } finally {
        await browser.close();
      }
      console.log(name, `passed in ${Math.round((Date.now() - started) / 1000)} s`);
    }
    assert.deepEqual(run.errors, []);
    console.log("World passed. Zero console, page, hydration, HTTP or WebGL errors.");
  } finally {
    await server[Symbol.asyncDispose]();
  }
}

if (isMain(import.meta.url)) await main(process.argv.slice(2));
