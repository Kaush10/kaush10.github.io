// Going between the light pages and the dark ones, in the export made by npm run build.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { after, before, test } from "node:test";
import { launchChrome, launchWebKit } from "../scripts/launch-chrome.mjs";
import { serve } from "../scripts/serve-export.mjs";

let browser, webkit, server, origin;
before(async () => {
  // Playwright turns the back/forward cache off, and one of these is about coming back out of it.
  [browser, webkit] = await Promise.all([launchChrome([], { ignoreDefaultArgs: ["--disable-back-forward-cache"] }), launchWebKit()]);
  server = await serve(resolve(import.meta.dirname, "../out"));
  origin = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await Promise.all([browser?.close(), webkit?.close()]);
  server?.close();
});

async function open(t, path, { engine = browser, init, ...options } = {}) {
  const page = await engine.newPage({ viewport: { width: 1000, height: 700 }, ...options });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.addInitScript(() => {
    window.addEventListener("pagereveal", ({ viewTransition }) => {
      window.revealed = viewTransition ? viewTransition.ready.then(() => document.getAnimations()
        .filter(({ effect }) => effect.pseudoElement?.includes("(root)")).map(({ effect }) => effect.getTiming().duration)) : [];
    });
    // Notes each veil's colour as it comes down.
    new MutationObserver(records => {
      for (const { addedNodes } of records) for (const el of addedNodes) {
        if (el.className === "leaving") sessionStorage.veil = getComputedStyle(el).backgroundColor;
      }
    }).observe(document, { childList: true, subtree: true });
  });
  if (init) await page.addInitScript(init);
  await page.goto(origin + path, { waitUntil: "load" });
  await page.waitForTimeout(300);
  return page;
}
const enter = page => page.keyboard.press("Control+Shift+Period");
const at = (page, path) => page.waitForURL(origin + path, { waitUntil: "commit" });
/** A page kept in the cache swaps places with this one, which Playwright's own goBack can trip over. */
async function travel(page, by, path) {
  await page.waitForFunction(() => document.readyState === "complete");
  await page.evaluate(by => { setTimeout(() => history.go(by)); }, by);
  await at(page, path);
}
const veil = page => page.evaluate(() => sessionStorage.veil);
const revealed = async page => (await page.waitForFunction(() => window.revealed)).evaluate(durations => durations);
const plain = () => { delete window.CSSViewTransitionRule; };

test("every document asks for the cross-fade in its own markup", async () => {
  for (const path of ["/", "/work/", "/work/corp/", "/links/", "/about/", "/world/", "/admin/"]) {
    assert.match(await (await fetch(origin + path)).text(), /<style>@supports not [^<]*@view-transition \{ navigation: auto; \}[^<]*<\/style>/, path);
  }
});

test("page loads between the light pages and the Console cross-fade both ways, even when stylesheets are slow", async t => {
  const page = await open(t, "/links/");
  await page.route("**/*.css", async route => { await new Promise(done => setTimeout(done, 200)); await route.continue(); });
  const faded = async path => {
    await at(page, path);
    const durations = await revealed(page);
    assert.ok(durations.length && durations.every(ms => ms === 280), `${path}: ${durations}`);
    await page.waitForTimeout(350);
  };
  await enter(page);
  await faded("/admin/");
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor), "rgb(0, 0, 0)");
  assert.equal(await veil(page), undefined);
  await travel(page, -1, "/links/");
  await faded("/links/");
  await travel(page, 1, "/admin/");
  await faded("/admin/");
});

test("Home from the Console's door settles into the horizon's paper first", async t => {
  const page = await open(t, "/admin/");
  await page.getByRole("link", { name: "Home" }).click();
  await at(page, "/");
  assert.equal(await veil(page), "rgb(238, 238, 234)");
});

test("under reduced motion nothing fades and nothing waits", async t => {
  for (const init of [undefined, plain]) {
    const page = await open(t, "/links/", { reducedMotion: "reduce", init });
    await enter(page);
    await at(page, "/admin/");
    assert.deepEqual(await revealed(page), []);
    await page.getByRole("link", { name: "Home" }).click();
    await at(page, "/");
    assert.equal(await veil(page), undefined);
  }
});

test("WebKit goes by the veil, never by a view transition", async t => {
  const page = await open(t, "/links/", { engine: webkit });
  await enter(page);
  await at(page, "/admin/");
  assert.equal(await veil(page), "rgb(0, 0, 0)");
  assert.deepEqual(await revealed(page), []);
});

test("a page left by the veil comes back without it", async t => {
  const page = await open(t, "/links/", { init: plain });
  await page.evaluate(() => window.addEventListener("pageshow", ({ persisted }) => { window.persisted = persisted; }));
  await enter(page);
  await at(page, "/admin/");
  await travel(page, -1, "/links/");
  await page.waitForFunction(() => window.persisted === true);
  await page.locator(".leaving").waitFor({ state: "detached" });
  await page.getByRole("link", { name: "All projects" }).click();
  await at(page, "/work/");
});

test("the veil still falls dark where /about/'s light mode inverts the page", async t => {
  const page = await open(t, "/about/", { init: () => { delete window.CSSViewTransitionRule; localStorage.setItem("theme", "light"); } });
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).filter), "none");
  await enter(page);
  await at(page, "/admin/");
  assert.equal(await veil(page), "rgb(255, 255, 255)");
});

/** The colour in the middle of the screen. */
async function middle(page) {
  const shot = (await page.screenshot({ scale: "css" })).toString("base64");
  const reader = await browser.newPage();
  const colour = await reader.evaluate(async shot => {
    const image = await createImageBitmap(await (await fetch("data:image/png;base64," + shot)).blob());
    const context = new OffscreenCanvas(image.width, image.height).getContext("2d");
    context.drawImage(image, 0, 0);
    return [...context.getImageData(image.width / 2, image.height / 2, 1, 1).data].slice(0, 3);
  }, shot);
  await reader.close();
  return colour;
}
/** Pressed, not clicked: the entries drift, and Playwright waits for what it clicks to be still. */
const seoulwalk = page => page.locator("#archive").getByRole("link", { name: "Multimodal HCI Researcher" });

for (const theme of ["dark", "light"]) {
  test(`an article opens from ${theme} /about/ by the cross-fade`, async t => {
    const page = await open(t, "/about/", { init: `localStorage.setItem("theme", "${theme}")` });
    await seoulwalk(page).press("Enter");
    await at(page, "/work/seoulwalk/");
    const durations = await revealed(page);
    assert.ok(durations.length && durations.every(ms => ms === 280), `${durations}`);
    assert.equal(await veil(page), undefined);
  });

  test(`WebKit opens an article from ${theme} /about/ by a veil that looks like its paper`, async t => {
    const page = await open(t, "/about/", { engine: webkit, init: `localStorage.setItem("theme", "${theme}")` });
    // Holds the page at the end of the fall, just before it leaves.
    await page.evaluate(() => {
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...how) {
        const fall = animate.apply(this, how);
        if (this.className === "leaving") { fall.pause(); fall.currentTime = 239.9; window.fall = fall; }
        return fall;
      };
    });
    await seoulwalk(page).press("Enter");
    await page.waitForFunction(() => window.fall);
    const colour = await middle(page);
    assert.ok(colour.every((channel, i) => Math.abs(channel - [238, 238, 234][i]) <= 2), `the veil is ${colour}`);
    await page.evaluate(() => { setTimeout(() => window.fall.play()); });
    await at(page, "/work/seoulwalk/");
    assert.deepEqual(await revealed(page), []);
  });
}

test("Ctrl opens an article in its own tab, with no veil here", async t => {
  const page = await open(t, "/about/", { init: plain });
  const [tab] = await Promise.all([page.context().waitForEvent("page"), seoulwalk(page).press("ControlOrMeta+Enter")]);
  await at(tab, "/work/seoulwalk/");
  assert.equal(new URL(page.url()).pathname, "/about/");
  assert.equal(await veil(page), undefined);
});

test("under reduced motion an article opens with no veil", async t => {
  const page = await open(t, "/about/", { reducedMotion: "reduce", init: plain });
  await seoulwalk(page).press("Enter");
  await at(page, "/work/seoulwalk/");
  assert.equal(await veil(page), undefined);
});
