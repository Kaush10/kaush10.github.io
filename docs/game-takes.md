# Record a run

Play Wirt Dash or NIGHTLINE 90 and keep the run as a small file. The same run can then be filmed later, frame by frame, at full quality.

## Record

You need [Node](https://nodejs.org) 22 or newer.

- From the package on a Mac: open `Record.command`. macOS blocks it the first time if a browser or AirDrop brought it. Then open Terminal, type `sh` and a space, drag `Record.command` onto the window and press Return.
- From the package on Windows: open `Record.cmd`.
- From this repo: `npm run take -- --games <folder>`. The folder holds `wirt-dash/` and `nightline-90/` builds. Without `--games` it serves `public/`, which has only Wirt Dash.

1. A page opens at `http://127.0.0.1:4390/`. Pick a game.
2. Play. Every attempt over a second long is kept until you close or reload the page.
3. Open the panel at the bottom of the game and press **Save** on the one you like. Send the `.take.json` file.

**Wirt Dash.** The Gold Line runs beside you on every full track. The panel turns it off. To race your own best instead, turn the Gold Line off and finish a track once. Settings, Race best must say Ghost.

**NIGHTLINE 90.** Hold **Shift** with the gas on to boost, or **A** on a controller. On touch, slide up from Gas. The tank starts full, and passing close to traffic refills it. To race your ghost, finish one run, go back to the title and pick **Race your best**.

## What a take holds

Only what the game did with your controls on each step, plus the seed, the ghost, the settings and garage of this copy of the game, and the date. Other keys never reach it. Pausing and menus are left out.

The recorder listens on this computer only. The page cannot call any other address, so nothing is uploaded and nobody signs in. It has its own saves, with every track and car open. Your real ones are not touched.

## Film a take

This needs the repo with `npm ci` done, Chrome and FFmpeg.

```sh
node scripts/game-take/render.mjs run.take.json --check --games <folder>
node scripts/game-take/render.mjs run.take.json --shot stage --from 3 --seconds 8 --out <folder> --games <folder>
```

`--check` replays the whole run and draws nothing. It compares the player with a checkpoint for every second and the last step, and stops at the first one that is off. It also refuses a take from another build of the game.

| `--shot` | Size | Picture |
| --- | --- | --- |
| `stage` | 1920×1792 | No HUD. In Wirt Dash the crop follows the runner. |
| `wide` | 2560×1440 | Wirt Dash keeps its HUD. NIGHTLINE has none. |

The film is lossless, silent and 60 fps. To make the site's files from it, add it to `cuts` in `scripts/shoot-stages.mjs` as [the asset playbook](showcase-assets.md) says.

## Package it for another computer

```sh
node scripts/game-take/package.mjs --nightline <NIGHTLINE dist folder> --out <folder>
```

This writes `record-a-run.tar.gz` with both games and both launchers. It needs GNU tar.
