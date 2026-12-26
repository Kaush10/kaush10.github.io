# Cyberworlds

A browser 3D flight game built on Three.js and custom GLSL across seven realms, where you pilot a solar-foil skiff over water and thermals to wake relays and open the next gate.

[kaushrajesh.com/cyberworlds](https://kaushrajesh.com/cyberworlds/) · [Project page](https://kaushrajesh.com/projects/cyberworlds/)

![Cyberworlds skiff flying above the lagoon arch](docs/screenshots/soar.png)

The public page is currently locked behind a Worker gate while the project is rebuilt in Unreal Engine 5. Running locally plays the full browser version as before.

## How it is built

- `src/sim` runs the entire game on a fixed 120 Hz clock (skiff physics, camera, water, collisions, realm state, and saves) with zero rendering, audio, or DOM dependencies so tests fly full realms headless.
- `src/worlds` holds each realm's layout, relays, lighting, and rules as data behind one interface (`src/journey/realm.ts`).
- `src/render` draws the world with Three.js and custom GLSL shaders; models and collision solids are generated from scripts in `assets/` using headless Blender 5.3.
- `src/audio` synthesizes the wind, water, and chord score directly in Web Audio with no audio files to download.

## Controls

Move with `W`/`A`/`S`/`D` or arrows (left stick on gamepad), climb with `Space`, dive with `Shift` or `C`, pulse with `E`, open the map with `M`, and enter Photo Mode with `P`. Every binding can be remapped under **Controls**.

## Run and check locally

Requires Node.js 20.19 or newer.

```sh
npm ci
npm run dev
npm test
npm run typecheck
npm run build
```

Browser verification scripts (`test:gate`, `test:flicker`, `test:controls`, `test:sound`, and `node scripts/seven.mjs chromium --profile`) require a production build first.

## Credits

Built with [three.js](https://threejs.org), [Draco](https://github.com/google/draco), and [meshoptimizer](https://github.com/zeux/meshoptimizer). Licenses are in [public/licenses.txt](public/licenses.txt).

<!-- Editorial Notes (strip before pushing to Kaush10/cyberworlds)
- Cuts the previous 100+ line wall of poetic lore and full remap tables down to ~45 lines focused on real architecture (`src/sim` headless 120 Hz split, headless Blender, Web Audio) and run commands.
- Capture/confirm real screenshot path `docs/screenshots/soar.png` before swapping live README.
-->
