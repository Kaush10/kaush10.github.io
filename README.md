# kaushrajesh.com

[Live site](https://kaushrajesh.com) · [Work](https://kaushrajesh.com/work/) · [About](https://kaushrajesh.com/about/) · [Links](https://kaushrajesh.com/links/) · [Corp demo](https://kaushrajesh.com/work/corp/demo/)

My personal site opens on a horizon you page through, with many projects playing inside monitors and phones I rendered in Blender.

![Rendered desktop monitor showing an agent's chat, tasks and test results in the Corp demo.](public/stages/corp.webp)

## How a project plays inside the monitor

Blender gives me the screen position and camera angle for each device. The page uses a CSS matrix to fit each video to the angled screen, while game scenes fill the whole frame.

## Run locally

```sh
npm install
npm run dev
```

Open `http://localhost:3000`.

## Build and checks

```sh
npm run lint
npx tsc --noEmit
npm run build
npm test
node --test scripts/test-*.mjs
```

`npm run build` writes the static export to `out/`. After building, run the browser checks against `out/`:

```sh
npm run verify:horizon
npm run verify:world
node scripts/verify-projects.mjs
```

Site lock defaults and console rules are documented in [workers/site-admin/README.md](workers/site-admin/README.md).
