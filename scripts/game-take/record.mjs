import { spawn } from "node:child_process";
import { parseArgs } from "node:util";
import { gamesFolder, isRecorder, serveTakes } from "./serve.mjs";

const { values } = parseArgs({ options: { games: { type: "string" }, port: { type: "string", default: "4390" }, "no-open": { type: "boolean" } } });
const folder = gamesFolder(values.games), usual = `http://127.0.0.1:${values.port}/`;
const address = await serveTakes({ folder, port: Number(values.port) }).then(({ origin }) => `${origin}/`, async error => {
  if (error.code !== "EADDRINUSE" && error.code !== "EACCES") throw error;
  if (await isRecorder(usual)) {
    console.log("The recorder is already running, so this opens that one.");
    return usual;
  }
  const { origin } = await serveTakes({ folder });
  console.log(`Something else uses port ${values.port}, so this uses another. Ghosts and settings from earlier sessions come back once that port is free.`);
  return `${origin}/`;
});
console.log(`Record a run at ${address}\nClose this window when you are done.`);
if (!values["no-open"]) {
  const [command, ...args] = { darwin: ["open"], win32: ["cmd", "/c", "start", ""] }[process.platform] ?? ["xdg-open"];
  spawn(command, [...args, address], { stdio: "ignore", windowsHide: true }).on("error", () => {}).unref();
}
