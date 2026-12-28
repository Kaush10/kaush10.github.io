/** Everything SeoulWalk puts on each map. `side` is where its name goes. The numbers are the route's own. */
const MARKS = {
  walk: [
    { at: AT.stop2, stop: 2, side: "left", name: "Gwanghwamun<br>Square" },
    { at: AT.sejong, name: "King Sejong Statue", side: "right" },
    { at: AT.yi, name: "Admiral Yi Sun-sin", side: "left", picked: true, pick: "yi" },
    { at: [700, 1462], you: true, side: "right" },
    { at: AT.stream, stop: 3, ahead: true, side: "right", name: "Cheonggyecheon<br>Stream" },
  ],
  route: [
    { at: AT.palace, stop: 1, side: "right", name: "Gyeongbokgung<br>Palace<span lang=ko>경복궁</span>" },
    { at: AT.stop2, stop: 2, side: "left", name: "Gwanghwamun<br>Square<span lang=ko>광화문광장</span>" },
    { at: AT.stream, stop: 3, side: "right", name: "Cheonggyecheon<br>Stream<span lang=ko>청계천</span>" },
  ],
  ask: [
    { at: AT.haetaeEast, name: "Haetae<span lang=ko>해태</span>", side: "right", picked: true },
    { at: [AT.haetaeEast[0] - 9, AT.haetaeEast[1] + 22], you: true, side: "left" },
  ],
  home: [
    { at: AT.stream, stop: 3, done: true, side: "right", name: "Cheonggyecheon<br>Stream" },
    { at: [AT.stream[0] - 66, AT.stream[1] + 12], you: true, side: "left" },
  ],
};
const PALACE_TO_SQUARE = [AT.palace, AT.geunjeongmun, AT.heungnyemun, AT.gate, [697, 1130], AT.stop2];
const SQUARE_TO_STREAM = [AT.stop2, AT.sejong, AT.yi, [712, 1680], AT.stream];
const WAYS = {
  walk: [[PALACE_TO_SQUARE, true], [SQUARE_TO_STREAM]],
  route: [[PALACE_TO_SQUARE], [SQUARE_TO_STREAM]],
  ask: [[[...PALACE_TO_SQUARE.slice(0, 4)], true], [[AT.gate, [697, 1130], AT.stop2]]],
  home: [[SQUARE_TO_STREAM, true]],
};

for (const map of document.querySelectorAll(".map")) {
  const screen = map.parentElement.id;
  const { at, to, scale } = JSON.parse(map.dataset.map);
  const place = ([x, y]) => [(x - at[0]) * scale + to[0], (y - at[1]) * scale + to[1]];
  const layer = (name) => `<path class="${name}" d="${MAP[name]}"/>`;
  map.innerHTML = `<svg width="392" height="${map.clientHeight || 600}">
    <g transform="translate(${to[0] - at[0] * scale} ${to[1] - at[1] * scale}) scale(${scale})">
      ${["green", "ground", "plaza", "water", "stream", "path", "road", "major", "city", "wall", "palace"].map(layer).join("")}
    </g>
    ${WAYS[screen].map(([points, back]) => `<path class="way${back ? " back" : ""}" d="M${points.map((p) => place(p).map((n) => n.toFixed(1)).join(" ")).join("L")}"/>`).join("")}
  </svg>${MARKS[screen].map(({ at, stop, ahead, done, you, picked, pick, name, side }) => {
    const [left, top] = place(at);
    const body = you ? '<i class="you"></i>' : stop ? `<i class="stop${ahead ? " ahead" : done ? " done" : ""}">${done ? "✓" : stop}</i>` : '<i class="dot"></i>';
    const tag = pick ? "button" : "div";
    return `<${tag} class="pin${picked ? " picked" : ""}" style="left:${left.toFixed(1)}px;top:${top.toFixed(1)}px${you ? ";z-index:3" : ""}">${body}<em class="${side}${you ? " is-you" : ""}">${you ? "You" : name}</em></${tag}>`;
  }).join("")}<span class="credit">© OpenStreetMap</span>`;
}
for (const main of document.querySelectorAll("main")) {
  main.prepend(document.getElementById("status").content.cloneNode(true));
  main.querySelector(".status b").textContent = main.dataset.time;
}

const walk = document.getElementById("walk");
const statue = walk.querySelector("button.pin");
function pick(place) {
  walk.dataset.picked = place;
  statue.classList.toggle("picked", !!place);
}
statue.onclick = () => pick("yi");
walk.querySelector(".chip button").onclick = () => pick("");

/** The words turn dark as they are read. On arrival it is part of the way through. */
const ask = document.getElementById("ask");
const more = ask.querySelector(".more");
more.innerHTML = more.textContent.split(" ").map((word) => `<span>${word}</span>`).join(" ");
const words = [...more.children];
let reading;
function read(from) {
  words.forEach((word, i) => word.classList.toggle("read", i < from));
}
function speak(on) {
  clearInterval(reading);
  ask.querySelector(".state").dataset.on = on;
  ask.querySelector(".state span").textContent = on ? "Reading aloud" : "Paused";
  ask.querySelector(".pause span").textContent = on ? "Pause" : "Read again";
}
read(10);
ask.querySelector(".pause").onclick = () => {
  const on = ask.querySelector(".state").dataset.on !== "true";
  speak(on);
  if (!on) return;
  let at = 0;
  read(0);
  reading = setInterval(() => { read(++at); if (at === words.length) speak(false); }, 190);
};

/** Change takes the address back and listens for another. Nothing goes to Naver until there is one. */
const home = document.getElementById("home");
const [reply, card, hearing] = [".answer-given", ".handoff", ".hearing"].map((part) => home.querySelector(part));
card.querySelector(".english button").onclick = () => {
  reply.hidden = card.hidden = true;
  hearing.hidden = false;
  hearing.querySelector("input").focus();
};
hearing.onsubmit = (event) => {
  event.preventDefault();
  hearing.hidden = true;
  reply.hidden = card.hidden = false;
  for (const part of [reply, card]) part.classList.add("enter");
};
