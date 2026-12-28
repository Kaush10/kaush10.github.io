/** Everything SeoulWalk puts on each map. `side` is where its name goes. The numbers are the route's own. */
const MARKS = {
  route: [
    { at: AT.palace, stop: 1, side: "right", name: "Gyeongbokgung<br>Palace<span lang=ko>경복궁</span>" },
    { at: AT.stop2, stop: 2, side: "left", name: "Gwanghwamun<br>Square<span lang=ko>광화문광장</span>" },
    { at: AT.stream, stop: 3, side: "right", name: "Cheonggyecheon<br>Stream<span lang=ko>청계천</span>" },
  ],
  stop: [
    { at: AT.gate, stop: 1, side: "right", name: "Gwanghwamun Gate<span lang=ko>광화문</span>" },
    { at: AT.exit9, you: true, side: "right" },
  ],
  detour: [
    { at: AT.museum, add: true, side: "left", name: "Palace<br>Museum" },
    { at: AT.heungnyemun, you: true, side: "right" },
    { at: AT.stop2, stop: 2, ahead: true, side: "right", name: "Gwanghwamun<br>Square" },
  ],
  ask: [
    { at: AT.haetaeEast, name: "Haetae<span lang=ko>해태</span>", side: "right", picked: true },
    { at: [AT.haetaeEast[0] - 13, AT.haetaeEast[1] + 32], you: true, side: "left" },
  ],
  walk: [
    { at: AT.stop2, stop: 2, side: "left", name: "Gwanghwamun<br>Square" },
    { at: AT.sejong, name: "King Sejong Statue", side: "right" },
    { at: AT.yi, name: "Admiral Yi Sun-sin", side: "left", picked: true, pick: "yi" },
    { at: [700, 1462], you: true, side: "right" },
    { at: AT.stream, stop: 3, ahead: true, side: "right", name: "Cheonggyecheon<br>Stream" },
  ],
  home: [
    { at: AT.stream, stop: 3, done: true, side: "right", name: "Cheonggyecheon<br>Stream" },
    { at: [AT.stream[0] - 74, AT.stream[1] + 10], you: true, side: "left" },
  ],
};
const PALACE_TO_SQUARE = [AT.palace, AT.geunjeongmun, AT.heungnyemun, AT.gate, [697, 1130], AT.stop2];
const SQUARE_TO_STREAM = [AT.stop2, AT.sejong, AT.yi, [712, 1680], AT.stream];
const WAYS = {
  route: [[PALACE_TO_SQUARE], [SQUARE_TO_STREAM]],
  stop: [[[AT.exit9, AT.sejong, AT.stop2, AT.gate], "yours"]],
  detour: [[PALACE_TO_SQUARE.slice(0, 3), "back-there"], [[AT.heungnyemun, AT.gate, [697, 1130], AT.stop2]], [[AT.heungnyemun, [600, 905], AT.museum], "yours"]],
  ask: [[PALACE_TO_SQUARE.slice(0, 4), "back-there"], [[AT.gate, [697, 1130], AT.stop2]]],
  walk: [[PALACE_TO_SQUARE, "back-there"], [SQUARE_TO_STREAM]],
  home: [[SQUARE_TO_STREAM, "back-there"]],
};
/** The streets' names, small and gray, so nobody takes one for something to tap. The third number turns it along the street. */
const STREETS = {
  route: [["Yulgok-ro", 1100, 1029]],
  stop: [["Sajik-ro", 400, 1018], ["Yulgok-ro", 1150, 1040], ["Sejong-daero", 752, 1240, 90]],
  detour: [["Sajik-ro", 420, 1020, 7], ["Yulgok-ro", 940, 1016]],
  ask: [],
  walk: [["Jong-ro", 975, 1642]],
  home: [["Jong-ro", 975, 1642]],
};

for (const map of document.querySelectorAll(".map")) {
  const screen = map.parentElement.id;
  const { at, to, scale } = JSON.parse(map.dataset.map);
  const place = ([x, y]) => [(x - at[0]) * scale + to[0], (y - at[1]) * scale + to[1]];
  const layer = (name) => `<path class="${name}" d="${MAP[name]}"/>`;
  map.innerHTML = `<svg>
    <g transform="translate(${to[0] - at[0] * scale} ${to[1] - at[1] * scale}) scale(${scale})">
      ${["green", "ground", "plaza", "water", "stream", "path", "road", "major", "city", "wall", "palace"].map(layer).join("")}
    </g>
    ${STREETS[screen].map(([name, x, y, turn = 0]) => `<text transform="translate(${place([x, y]).join(" ")}) rotate(${turn})">${name}</text>`).join("")}
    ${WAYS[screen].map(([points, kind = ""]) => `<path class="way ${kind}" d="M${points.map((p) => place(p).map((n) => n.toFixed(1)).join(" ")).join("L")}"/>`).join("")}
  </svg>${MARKS[screen].map(({ at, stop, add, ahead, done, you, picked, pick, name, side }) => {
    const [left, top] = place(at);
    const icon = (id) => `<svg><use href="#${id}"/></svg>`;
    const body = you ? '<i class="you"></i>' : add ? `<i class="stop new">${icon("plus")}</i>`
      : stop ? `<i class="stop${ahead ? " ahead" : done ? " done" : ""}">${done ? icon("check") : stop}</i>` : '<i class="dot"></i>';
    const tag = pick ? "button" : "div";
    return `<${tag} class="pin${picked ? " picked" : ""}" style="left:${left.toFixed(1)}px;top:${top.toFixed(1)}px${you ? ";z-index:3" : ""}">${body}<em class="${side}${you ? " is-you" : ""}">${you ? "You" : name}</em></${tag}>`;
  }).join("")}<span class="credit">© OpenStreetMap</span>`;
}

const screens = Object.fromEntries([...document.querySelectorAll("main")].map((main) => [main.id, main]));
for (const main of Object.values(screens)) {
  main.prepend(document.getElementById("status").content.cloneNode(true));
  main.querySelector(".status b").textContent = main.dataset.time;
}
const { plan, route, stop, ask, walk, home } = screens;

/** 240 is "4 hr", 192 is "3 hr 12 min". */
const long = (minutes) => [minutes >= 60 && `${Math.floor(minutes / 60)} hr`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(" ");
const won = (amount) => (amount ? `${amount.toLocaleString("en-US")} won` : "free");
const stops = [...plan.querySelectorAll(".stops button")];
const meter = plan.querySelector(".meter");
meter.innerHTML = stops.map(() => '<i class="on-foot"></i><i></i>').join("");
function fit() {
  const [hours, budget] = ["hours", "won"].map((of) => Number(plan.querySelector(`[data-of=${of}] [aria-pressed=true]`).value));
  let minutes = 0, tickets = 0, number = 0;
  stops.forEach((button, i) => {
    const chosen = button.ariaPressed === "true";
    const { minutes: stay, walk, won } = button.dataset;
    const spans = [chosen && number ? Number(walk) : 0, chosen ? Number(stay) : 0];
    spans.forEach((span, j) => {
      minutes += span;
      const bar = meter.children[2 * i + j];
      bar.style.width = `${(100 * span) / hours}%`;
      bar.hidden = !span;
    });
    if (chosen) tickets += Number(won);
    button.querySelector(".stop").innerHTML = chosen ? ++number : '<svg><use href="#plus"/></svg>';
  });
  const over = minutes - hours;
  plan.querySelector(".fits strong").textContent = over > 0 ? `${long(over)} too long` : `${long(minutes)} of ${long(hours)}`;
  plan.querySelector(".fits span").textContent = `Tickets ${won(tickets)}${tickets > budget ? ", over budget" : ""}`;
}
for (const button of stops) button.onclick = () => { button.ariaPressed = button.ariaPressed !== "true"; fit(); };
for (const button of plan.querySelectorAll(".choices button")) button.onclick = () => {
  for (const other of button.parentElement.children) other.ariaPressed = other === button;
  fit();
};
fit();
plan.querySelector(".primary").onclick = () => show("route", "pushed");

route.querySelector(".primary").onclick = ({ currentTarget }) => {
  const saved = '<svg><use href="#check"/></svg>Saved';
  route.querySelector(".unsaved").innerHTML = saved;
  currentTarget.innerHTML = `${saved} for Wednesday`;
};

/** The dot walks up to the gate, and the sheet says so without moving. */
stop.querySelector(".primary").onclick = ({ currentTarget }) => {
  const you = stop.querySelector(".pin:has(.you)");
  const gate = stop.querySelector(".pin:has(.stop)");
  const top = parseFloat(gate.style.top) + 36;
  you.animate({ top: [you.style.top, `${top}px`] }, { duration: 1500, easing: "cubic-bezier(.45, 0, .3, 1)", fill: "forwards" });
  stop.querySelector(".way").animate({ opacity: [1, 0] }, { duration: 500, delay: 1000, fill: "forwards" });
  setTimeout(() => {
    stop.classList.add("there");
    stop.querySelector(".status b").textContent = "10:57";
    stop.querySelector(".far div").innerHTML = "<strong>You're at the gate</strong><small>3 min early</small>";
    currentTarget.textContent = "Start here";
  }, 1400);
};

const statue = walk.querySelector("button.pin");
function pick(place) {
  walk.dataset.picked = place;
  statue.classList.toggle("picked", !!place);
}
statue.onclick = () => pick("yi");
walk.querySelector(".chip button").onclick = () => pick("");

/** The words turn dark as they are read. On arrival it is part of the way through. */
const more = ask.querySelector(".when-answer .more");
more.innerHTML = more.textContent.split(" ").map((word) => `<span>${word}</span>`).join(" ");
const words = [...more.children];
/** How loud each moment of the question was. */
ask.querySelector(".wave").innerHTML = Array.from({ length: 45 }, (_, i) => {
  const loud = Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.37)) * (1 - Math.abs(i - 22) / 30);
  return `<i style="height:${(6 + 46 * loud).toFixed(0)}px;animation-delay:${-(i * 137) % 900}ms"></i>`;
}).join("");
const state = ask.querySelector(".when-answer .state");
let reading;
function read(from) {
  words.forEach((word, i) => word.classList.toggle("read", i < from));
}
function speak(on, off = "Paused") {
  clearInterval(reading);
  state.dataset.on = on;
  state.querySelector("span").textContent = on ? "Reading aloud" : off;
  ask.querySelector(".pause span").textContent = on ? "Pause" : "Read again";
}
function readAloud() {
  let at = 0;
  speak(true);
  read(0);
  reading = setInterval(() => { read(++at); if (at === words.length) speak(false, "Finished"); }, 170);
}
read(10);
ask.querySelector(".pause").onclick = () => (state.dataset.on === "true" ? speak(false) : readAloud());
ask.querySelector(".done").onclick = () => {
  ask.dataset.state = "answer";
  for (const part of ask.querySelectorAll(".asked .when-answer, .answer.when-answer")) part.classList.add("enter");
  readAloud();
};

home.querySelector(".naver").onclick = () => { home.querySelector(".leaving").hidden = false; };

/** Brings a screen in over the one that is up: "pushed" from the right within the app, "faded" when time has gone by. */
function show(id, how) {
  const from = document.querySelector("main.on");
  const to = screens[id];
  from.classList.replace("on", "leaves");
  from.classList.toggle("aside", how === "pushed");
  to.classList.add("on", how);
  setTimeout(() => { from.classList.remove("leaves", "aside"); to.classList.remove(how); }, 560);
}

/** What plays when the film gets to a screen. */
const plays = {
  listen() {
    const heard = ask.querySelector(".heard");
    const said = "Is this a lion or something?".split(" ");
    ask.dataset.state = "listening";
    heard.textContent = "";
    said.forEach((word, i) => setTimeout(() => { heard.textContent = said.slice(0, i + 1).join(" "); }, 800 + 270 * i));
    show("ask", "faded");
  },
  walk() {
    pick("");
    show("walk", "faded");
  },
  home() {
    [...home.querySelectorAll(".talked p, .handoff")].forEach((part, i) => {
      part.classList.add("enter");
      part.style.animationDelay = `${[.4, 1.200, 2.200, 3][i]}s`;
    });
    show("home", "faded");
  },
};
window.play = (id) => {
  if (plays[id]) plays[id]();
  else show(id, "faded");
};

/** Shows where a finger lands, and lets the press through once it has. */
document.addEventListener("click", (event) => {
  if (!event.isTrusted) return;
  event.stopPropagation();
  const touch = Object.assign(document.createElement("i"), { className: "touch" });
  touch.style.cssText = `left:${event.clientX}px;top:${event.clientY}px`;
  document.body.append(touch);
  setTimeout(() => event.target.closest("button")?.click(), 220);
  setTimeout(() => touch.remove(), 700);
}, true);

const first = location.hash.slice(1) || "walk";
if (first === "listen") ask.dataset.state = "listening";
screens[first === "listen" ? "ask" : first].classList.add("on");
