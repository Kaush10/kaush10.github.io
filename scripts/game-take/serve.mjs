import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { staticResponse } from "../serve-export.mjs";
import { FORMAT, GAMES } from "./tape.mjs";

const here = import.meta.dirname;
const GUARD = "default-src 'self' blob: data: 'unsafe-inline' 'unsafe-eval'; form-action 'none'; frame-ancestors 'none'";
const HTML = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-recorder": FORMAT };

export const gamesFolder = given => resolve(given ?? [join(here, "games"), join(here, "../../public")].find(existsSync));
export const hasGame = (folder, game) => existsSync(join(folder, game, "index.html"));

const page = (folder, game) => readFileSync(join(folder, game, "index.html"), "utf8").replaceAll("\r\n", "\n");
export const buildOf = (folder, game) => createHash("sha256").update(page(folder, game)).digest("hex").slice(0, 16);

function swap(html, anchor, change) {
  const found = [...html.matchAll(new RegExp(anchor, "g"))];
  if (found.length !== 1) throw new Error(`Wirt Dash changed: ${anchor} is there ${found.length} times`);
  return html.replace(found[0][0], () => change(...found[0]));
}

const NAME = "([\\w$]+)";
export function hookWirtDash(html) {
  const start = new RegExp(`start:${NAME},restart:`).exec(html)?.[1];
  if (!start) throw new Error("Wirt Dash changed: its menu actions are gone");
  let state;
  html = swap(html, `${NAME}=${NAME}\\(!0,${NAME}\\);if\\(${NAME}\\(\\1\\)\\)return;${NAME}\\.attemptTicks\\+\\+`, (all, input, read, at, idle, name) => {
    state = name;
    return `${input}=take.tick(${read}(!0,${at}));if(${idle}(${input}))return;${name}.attemptTicks++`;
  });
  html = swap(html, `function ${start.replaceAll("$", "\\$")}\\(${NAME},${NAME}=0,${NAME}=!1\\)\\{`, (all, track, section, gold) => `${all}${gold}||=take.gold&&${section}===0;`);
  html = swap(html, `${NAME}\\(l,A\\)\\):${NAME}\\(l,A\\)\\}\\{if\\(A\\.compact`, all => `take.clean||${all}`);
  html = swap(html, `\\(!${NAME}\\.save\\.slow\\|\\|${NAME}\\.trial\\|\\|\\1\\.expert\\)&&`, all => `${all}!take.clean&&`);
  const end = html.lastIndexOf("})();");
  return `${html.slice(0, end)};take.engine={S:${state},start:${start}};${html.slice(end)}`;
}

function served(folder, game) {
  const { key, fresh } = GAMES[game];
  const html = game === "wirt-dash" ? hookWirtDash(page(folder, game)) : page(folder, game);
  const setup = JSON.stringify({ game, build: buildOf(folder, game) });
  const script = `window.take={...${setup},tick:input=>input,...window.take};localStorage["${key}"]??=${JSON.stringify(JSON.stringify(fresh))};
for(const type of ["pointerdown","pointermove","pointerup"])addEventListener(type,event=>event.target.id==="take"&&event.stopImmediatePropagation(),true)`;
  return html.replace(/<meta charset="utf-8">/i, tag => `${tag}<script>${script}</script><script type="module" src="/take/page.mjs"></script>`);
}

export async function serveTakes({ folder, port = 0, onFrame }) {
  const pages = new Map(), moved = new Map();
  for (const [game, { address }] of Object.entries(GAMES)) if (hasGame(folder, game)) {
    pages.set(address, served(folder, game));
    for (const name of ["", "index.html"]) moved.set(`/${game}/${name}`, address);
  }
  const files = new Map([["/take/page.mjs", "page.mjs"], ["/take/tape.mjs", "tape.mjs"]]);
  const menu = readFileSync(join(here, "index.html"), "utf8").replace("{games}", [...pages.keys()].join(" "));
  const server = createServer(async (req, res) => {
    if (req.headers.host !== `127.0.0.1:${server.address().port}`) return res.writeHead(403).end();
    res.setHeader("content-security-policy", GUARD);
    const path = req.url.split(/[?#]/, 1)[0];
    if (path === "/take/frame" && req.method === "POST" && onFrame) {
      if (req.headers.origin !== `http://${req.headers.host}`) return res.writeHead(403).end();
      const parts = [];
      for await (const part of req) parts.push(part);
      return onFrame(parts).then(() => res.writeHead(204).end(), error => res.writeHead(500).end(String(error)));
    }
    if (path === "/") return res.writeHead(200, HTML).end(menu);
    if (pages.has(req.url)) return res.writeHead(200, HTML).end(pages.get(req.url));
    if (moved.has(path)) return res.writeHead(302, { location: moved.get(path) }).end();
    if (files.has(path)) return res.writeHead(200, { "content-type": "text/javascript", "cache-control": "no-store" }).end(readFileSync(join(here, files.get(path))));
    const { status, headers, body } = staticResponse(folder, req.url, req.method, req.headers.range);
    res.writeHead(status, headers).end(body);
  });
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  return { server, origin: `http://127.0.0.1:${server.address().port}`, games: [...pages.keys()] };
}

export const isRecorder = address => fetch(address, { method: "HEAD", redirect: "error", signal: AbortSignal.timeout(2000) })
  .then(answer => answer.headers.get("x-recorder") === FORMAT, () => false);
