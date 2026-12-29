// Plays the published game the way a person does: keys, taps, thumbs and a pad in, words on screen out.
// The clock can be stepped by hand, so a recorded run ends on the same hundredth on any machine.

export const saveKey = "night-shift.set.3";
const touch = { isMobile: true, hasTouch: true };
export const screens = {
  desktop: { viewport: { width: 1440, height: 900 } },
  ipad: { viewport: { width: 1180, height: 820 }, ...touch },
  ipadPro: { viewport: { width: 1366, height: 1024 }, ...touch },
  iphone: { viewport: { width: 844, height: 390 }, ...touch },
  iphoneSmall: { viewport: { width: 667, height: 375 }, ...touch },
  upright: { viewport: { width: 390, height: 844 }, ...touch },
};

// Runs in the page before the game does.
function prepare({ records, stepped, saveKey }) {
  // Chrome is launched muted and WebKit cannot be. An offline context decodes music and never reaches a speaker.
  // WebKit on Windows has no Web Audio at all. The game plays on in silence there.
  const Offline = window.OfflineAudioContext;
  window.AudioContext = window.webkitAudioContext = Offline && class extends Offline {
    constructor() {
      super(2, 44100, 44100);
    }
    get state() {
      return "running";
    }
    async resume() {}
    async suspend() {}
  };
  if (records && !localStorage.getItem(saveKey)) localStorage.setItem(saveKey, JSON.stringify(records));
  let pad = null;
  navigator.getGamepads = () => [pad];

  // The words on each canvas. A cached sign brings its words along when it is drawn onto the stage.
  const written = new WeakMap();
  const on = canvas => written.get(canvas) ?? written.set(canvas, new Map()).get(canvas);
  const { fillText, drawImage } = CanvasRenderingContext2D.prototype;
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
    const { a, b, c, d, e, f } = this.getTransform();
    on(this.canvas).set(String(text), [(a * x + c * y + e) / this.canvas.width, (b * x + d * y + f) / this.canvas.height]);
    return fillText.call(this, text, x, y, ...rest);
  };
  CanvasRenderingContext2D.prototype.drawImage = function (image, ...at) {
    for (const [text, place] of written.get(image) ?? []) if (!on(this.canvas).has(text)) on(this.canvas).set(text, place);
    return drawImage.call(this, image, ...at);
  };

  const request = window.requestAnimationFrame.bind(window);
  const stage = () => document.querySelector("main canvas");
  const pointer = (type, id, x, y, rest) => (document.elementFromPoint(x, y) ?? document.body).dispatchEvent(new PointerEvent("pointer" + type, {
    pointerId: id, pointerType: "touch", clientX: x, clientY: y, bubbles: true, cancelable: true, ...rest,
  }));
  // The game finds the thumb controls by position, so a hidden one would still work. No thumb could find it.
  const middle = id => {
    const control = document.getElementById(id);
    if (!control.checkVisibility({ visibilityProperty: true, opacityProperty: true })) throw new Error(`#${id} is hidden`);
    const { x, y, width, height } = control.getBoundingClientRect();
    return [x + width / 2, y + height / 2];
  };
  let frame, now = 1e6;
  const seen = new Set();

  // Words that something cuts short, with any sign beside them: the glass, a box that hides what leaves it, or the end
  // of the stage under the results.
  let arrivals = 0, words = new Set(), faults = new Set();
  const look = at => {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const name = walk.currentNode.data.trim(), holder = walk.currentNode.parentElement;
      if (!name || holder.closest("canvas") || !holder.checkVisibility({ visibilityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(walk.currentNode);
      const boxes = [range.getBoundingClientRect(), holder.getBoundingClientRect()];
      if (!boxes[0].width) continue;
      words.add(name);
      const sides = [
        Math.min(...boxes.map(box => box.left)), Math.min(...boxes.map(box => box.top)),
        -Math.max(...boxes.map(box => box.right)), -Math.max(...boxes.map(box => box.bottom)),
      ];
      const within = (what, left, top, right, bottom, room) => {
        const short = Math.max(...[left, top, -right, -bottom].map((limit, i) => limit + room - sides[i]));
        if (short > 0) faults.add(`${name} is ${short.toFixed(1)} px too close to ${what} ${at}`);
      };
      within("the edge of the glass", 0, 0, innerWidth, innerHeight, 2);
      if (holder.closest("#phone .result")) within("the end of the stage", stage().getBoundingClientRect().left, 0, innerWidth, innerHeight, 2);
      for (let box = holder.parentElement; box; box = box.parentElement) {
        if (getComputedStyle(box).overflowX === "visible") continue;
        const { left, top } = box.getBoundingClientRect(), x = left + box.clientLeft, y = top + box.clientTop;
        within("the edge of its box", x, y, x + box.clientWidth, y + box.clientHeight, 0);
      }
    }
  };
  const moves = () => document.getAnimations().filter(move => move.effect.getComputedTiming().endTime < 5000);
  // A page slides in. Look at the furthest it reaches, which is where it starts.
  addEventListener("animationstart", () => {
    arrivals++;
    const were = moves().map(move => [move, move.currentTime]);
    for (const [move] of were) move.currentTime = 0;
    look("arriving");
    for (const [move, time] of were) move.currentTime = time;
  }, true);

  const game = window.wirt = {
    pointer,
    cost: [],
    ready: () => !!frame,
    settle: () => new Promise(done => request(() => request(done))),
    words: () => [...on(stage()).keys()],
    screen: () => [...game.words(), document.body.innerText].join("\n").toUpperCase(),
    seen() {
      const all = [...seen].join("\n").toUpperCase();
      seen.clear();
      return all;
    },
    // Where a painted word is on the page.
    find(name) {
      const box = stage().getBoundingClientRect();
      const word = game.words().find(word => new RegExp("^\\W*" + name, "i").test(word));
      const [x, y] = on(stage()).get(word) ?? [];
      return x === undefined ? null : [box.x + x * box.width, box.y + y * box.height];
    },
    step(ticks) {
      on(stage()).clear();
      frame((now += (ticks * 1000) / 120));
      for (const word of game.words()) seen.add(word);
    },
    run(ticks) {
      for (let left = ticks; left > 0; left -= 8) game.step(Math.min(left, 8));
    },
    // One 60 Hz picture for each real frame of the display, timed.
    async paced(ticks) {
      for (let i = 0; i < ticks; i += 2) {
        await new Promise(request);
        const start = performance.now();
        frame((now += (Math.min(2, ticks - i) * 1000) / 120));
        game.cost.push(performance.now() - start);
      }
    },
    places: () => ({ stick: middle("stick"), jump: middle("jump"), dash: middle("dash"), reach: document.getElementById("stick").offsetWidth * 0.4 }),
    pad(x, y, ...pressed) {
      pad = { connected: true, axes: [x, y, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: +pressed.includes(i) })) };
    },
    // How the thumb controls are painted. A control that is stuck down stays lit.
    look: () => ["stick", "jump", "dash"].map(id => {
      const { backgroundColor, color, opacity } = getComputedStyle(document.getElementById(id));
      const knob = getComputedStyle(document.getElementById(id), "::after");
      return [id, backgroundColor, color, opacity, knob.transform, knob.backgroundColor].join(" ");
    }),
    // Everything here that takes a tap, with what is wrong with it: too small, off screen or covered.
    targets() {
      const all = [];
      (function find(root) {
        for (const node of root.querySelectorAll("*")) {
          if (node.shadowRoot) find(node.shadowRoot);
          if (node.matches("button, #jump, #dash, #stick") && node.checkVisibility({ visibilityProperty: true })) all.push([node, root]);
        }
      })(document);
      const faults = [];
      for (const [node, root] of all) {
        let list = node.parentElement;
        while (list && !(list.scrollHeight > list.clientHeight && /auto|scroll/.test(getComputedStyle(list).overflowY))) list = list.parentElement;
        const top = list?.scrollTop;
        if (list) node.scrollIntoView({ block: "nearest" });
        const { left, top: y, right, bottom } = node.getBoundingClientRect();
        const name = node.getAttribute("aria-label") || node.textContent.trim() || node.id;
        if (node.offsetWidth < 44 || node.offsetHeight < 44) faults.push(`${name} is ${node.offsetWidth} by ${node.offsetHeight}`);
        if (left < -1 || y < -1 || right > innerWidth + 1 || bottom > innerHeight + 1) faults.push(`${name} leaves the screen`);
        else if (node.localName === "button") {
          const over = root.elementFromPoint((left + right) / 2, (y + bottom) / 2);
          if (!node.contains(over)) faults.push(`${name} is covered`);
        }
        if (list) list.scrollTop = top;
      }
      // Painted buttons turn a mouse into a hand. Find each patch, then feel for its edges.
      const box = stage().getBoundingClientRect(), gap = 16, patches = new Set();
      const hand = (x, y) => {
        if (document.elementFromPoint(x, y) !== stage()) return false;
        pointer("move", 99, x, y, { pointerType: "mouse" });
        return stage().style.cursor === "pointer";
      };
      const reach = (x, y, dx, dy) => {
        let n = 0;
        while (n < 1400 && hand(x + dx * (n + 1), y + dy * (n + 1))) n++;
        return n;
      };
      for (let y = box.top + 2; y < box.bottom; y += gap) for (let x = box.left + 2; x < box.right; x += gap) {
        if ([...patches].some(([l, t, r, b]) => x >= l && x <= r && y >= t && y <= b) || !hand(x, y)) continue;
        const [l, r, t, b] = [x - reach(x, y, -1, 0), x + reach(x, y, 1, 0), y - reach(x, y, 0, -1), y + reach(x, y, 0, 1)];
        patches.add([l, t, r, b]);
        if (r - l < 43 || b - t < 43) faults.push(`The painted button at ${Math.round(x)}, ${Math.round(y)} is ${Math.round(r - l)} by ${Math.round(b - t)}`);
      }
      return { count: all.length + patches.size, faults };
    },
    // What has been cut short since the last call, as pages arrived and now that this one is at rest.
    async cut() {
      // A page starts to arrive with the next real frame.
      await game.settle();
      for (const move of moves()) move.finish();
      look("at rest");
      const found = { arrivals, words: [...words], faults: [...faults] };
      [arrivals, words, faults] = [0, new Set(), new Set()];
      return found;
    },
  };
  if (stepped) window.requestAnimationFrame = callback => ((frame = callback), 1);
  else window.requestAnimationFrame = callback => request(time => (on(stage()).clear(), callback(time)));
}

function keys(page) {
  let down = [];
  return async (x, y, jump, dash) => {
    const want = [x > 0 && "ArrowRight", x < 0 && "ArrowLeft", y < 0 && "ArrowUp", y > 0 && "ArrowDown", jump && "Space", dash && "KeyX"].filter(Boolean);
    for (const code of down) if (!want.includes(code)) await page.keyboard.up(code);
    for (const code of want) if (!down.includes(code)) await page.keyboard.down(code);
    down = want;
  };
}

// The left thumb steers. The right one holds Dash and rolls onto Jump.
async function thumbs(page, hold) {
  const { stick, reach, jump: onJump, dash: onDash } = await page.evaluate(() => wirt.places());
  // The stick is wherever the thumb lands, so it lands before it leans.
  await hold({ 1: stick });
  return (x, y, jump, dash) => {
    const right = jump ? onJump : dash && onDash;
    return hold({ 1: [stick[0] + x * reach, stick[1] + y * reach], ...(right && { 2: right }) });
  };
}

// Moves the fingers on the glass to the given places, by finger number.
// Chrome takes real multi-touch. WebKit has no way to send a second finger, so it gets the pointer events a finger makes.
async function glass(page) {
  const cdp = page.context().browser().browserType().name() === "chromium" && await page.context().newCDPSession(page);
  let down = {};
  return async want => {
    const moved = Object.keys(want).filter(id => down[id] && String(down[id]) !== String(want[id]));
    const landed = Object.keys(want).filter(id => !down[id]);
    if (cdp) {
      const send = (type, points, wanted) => {
        const touchPoints = Object.entries(points).filter(([id]) => wanted(id)).map(([id, [x, y]]) => ({ id: Number(id), x, y }));
        return touchPoints.length && cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
      };
      await send("touchEnd", down, id => !want[id]);
      if (moved.length) {
        await send("touchMove", want, id => down[id]);
        // Chrome hands moves to the page with the next real frame.
        await page.evaluate(() => wirt.settle());
      }
      if (landed.length) await send("touchStart", want, () => true);
      // Its mouse is pointer 1, and moves by itself after a tap. Keep the fingers clear of it.
    } else await page.evaluate(events => events.forEach(([type, id, [x, y]]) => wirt.pointer(type, 10 + Number(id), x, y, { isPrimary: id === "1" })), [
      ...Object.keys(down).filter(id => !want[id]).map(id => ["up", id, down[id]]),
      ...moved.map(id => ["move", id, want[id]]),
      ...landed.map(id => ["down", id, want[id]]),
    ]);
    down = want;
  };
}

export async function play(browser, address, { screen = "desktop", records, stepped = true, options, routes, problems = [] } = {}) {
  const context = await browser.newContext({ ...screens[screen], ...options });
  await routes?.(context);
  const page = await context.newPage();
  page.on("pageerror", error => problems.push(error.message));
  page.on("console", message => message.type() === "error" && problems.push(message.text()));
  page.on("response", response => response.status() >= 400 && problems.push(`${response.status()} ${response.url()}`));
  // The game drops downloads it no longer needs.
  page.on("requestfailed", request => /abort|cancel/i.test(request.failure()?.errorText) || problems.push(`${request.failure()?.errorText} ${request.url()}`));
  await page.addInitScript(prepare, { records, stepped, saveKey });
  const step = (ticks = 30) => stepped ? page.evaluate(ticks => wirt.run(ticks), ticks) : page.waitForTimeout(ticks * 8);
  const load = async () => {
    await page.goto(address);
    if (stepped) await page.waitForFunction(() => wirt.ready(), null, { polling: 30 });
    await step(60);
  };
  await load();
  const hasTouch = !!screens[screen].hasTouch;
  let hold;

  const game = {
    page, context, step, load,
    // Everything a player can read right now, in capitals.
    screen: () => page.evaluate(() => wirt.screen()),
    // Everything painted since the last call.
    seen: () => page.evaluate(() => wirt.seen()),
    // The game writes its save in turn, under a lock of the same name. Queue behind it, or this read can win the race.
    saved: () => page.evaluate(key => navigator.locks.request(key, () => JSON.parse(localStorage.getItem(key) ?? "null")), saveKey),
    // Wait until all of these are on screen together.
    async sees(...labels) {
      let text = "";
      for (const end = Date.now() + 15000; Date.now() < end;) {
        text = await game.screen();
        if (labels.every(label => text.includes(label.toUpperCase()))) return;
        await step(4);
      }
      throw new Error(`Expected ${labels.join(", ")} on screen. It read:\n${text}`);
    },
    async press(...codes) {
      for (const code of codes) {
        await page.keyboard.press(code);
        await step();
      }
    },
    // Tap a name wherever it is shown: a button on phones, painted on the stage on larger screens.
    async tap(name) {
      const button = page.locator("button:visible").filter({ hasText: new RegExp("^\\W*(\\d\\d)?\\s*" + name, "i") }).first();
      if (await button.count()) await button.tap();
      else {
        const at = await page.evaluate(name => wirt.find(name), name);
        if (!at) throw new Error(`${name} is not on screen:\n${await game.screen()}`);
        await page.touchscreen.tap(...at);
      }
      await step();
    },
    // The button on the stage has no word to find.
    async pause() {
      const { x, y, width, height } = await page.locator("main canvas").boundingBox();
      await page.touchscreen.tap(x + width * 0.957, y + height * 0.067);
      await step();
    },
    async touch(want) {
      hold ??= await glass(page);
      return hold(want);
    },
    async pad(x, y, ...pressed) {
      await page.evaluate(held => wirt.pad(...held), [x, y, ...pressed]);
    },
    // Play recorded rows with keys, two thumbs or a pad.
    async run(rows, { paced = false, pad = false } = {}) {
      const hands = pad ? (x, y, jump, dash) => game.pad(x, y, ...(jump ? [0] : []), ...(dash ? [2] : []))
        : hasTouch ? await thumbs(page, game.touch) : keys(page);
      for (const [ticks, ...held] of rows) {
        await hands(...held);
        await page.evaluate(([ticks, paced]) => paced ? wirt.paced(ticks) : wirt.run(ticks), [ticks, paced]);
      }
      if (hasTouch && !pad) await game.touch({});
      else await hands(0, 0, 0, 0);
    },
  };
  return game;
}
