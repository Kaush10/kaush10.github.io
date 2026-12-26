<div align="center">

# kaushrajesh.com

**Personal portfolio built with Next.js static export, WebGL shaders, Three.js, and interactive browser demos.**

[Live site](https://kaushrajesh.com) &nbsp;·&nbsp; [Work](https://kaushrajesh.com/work/) &nbsp;·&nbsp; [World](https://kaushrajesh.com/world/) &nbsp;·&nbsp; [Links](https://kaushrajesh.com/links/) &nbsp;·&nbsp; [About](https://kaushrajesh.com/about/)

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/readme/hero-dark.svg">
    <img src="docs/readme/hero-light.svg" width="860" alt="Overview of kaushrajesh.com across Horizon, Work, World, and About.">
  </picture>
</p>

</div>

Each section lives in its own Next.js App Router route group with an isolated stylesheet and one shared type system (EB Garamond, Geist, and Geist Mono). The repository builds to a static export in `out/` for GitHub Pages.

## Routes

- **Horizon** [`/`](https://kaushrajesh.com/): Opening WebGL horizon with act-by-act paging and project previews.
- **Work** [`/work/`](https://kaushrajesh.com/work/): Filterable archive of ten listed projects: [Vinskal](https://kaushrajesh.com/work/vinskal/), [Corp](https://kaushrajesh.com/work/corp/), [Ridu Station](https://kaushrajesh.com/work/ridu-station/), [ThorDDD](https://kaushrajesh.com/work/thorddd/), [R&R Custom Homes](https://kaushrajesh.com/work/rr-custom-homes/), [Thock & Co.](https://kaushrajesh.com/work/thock-co/), [Cyberworlds](https://kaushrajesh.com/work/cyberworlds/), [NIGHTLINE 90](https://kaushrajesh.com/work/nightline-90/), [Wirt Dash](https://kaushrajesh.com/work/wirt-dash/), and [kslop](https://kaushrajesh.com/work/kslop/). Includes the seeded local Corp demo at [`/work/corp/demo/`](https://kaushrajesh.com/work/corp/demo/) and the playable Wirt Dash demo at [`/wirt-dash/`](https://kaushrajesh.com/wirt-dash/). The old `/projects/` addresses redirect here from `src/app/projects/`.
- **World** [`/world/`](https://kaushrajesh.com/world/): Interactive Three.js 3D studio at night: a project viewer on the monitor, a listening table with a live Spotify turntable and CD rack, a games wall, and a directory for browsers without WebGL. Its models come from Blender scripts in [`assets/blender/`](assets/blender/README.md).
- **Links** [`/links/`](https://kaushrajesh.com/links/): Direct index of case studies, live demos, external profiles, and resume PDF.
- **About** [`/about/`](https://kaushrajesh.com/about/): Bio, work timeline, and resume PDF.

## Local development

```sh
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Build and static checks

```sh
npm run lint
npx tsc --noEmit
npm run build
```

`npm run build` writes the static site to `out/` with trailing slashes enabled for GitHub Pages.

## Verification

Run the Worker, Console and page tests against `out/` with `npm test`, and the Node unit tests for demo isolation, project scripts, room helpers, and 3D world shaders:

```sh
node --test scripts/test-*.mjs
```

After `npm run build`, run the Playwright browser checks against `out/`:

```sh
npm run verify:horizon
npm run verify:world
node scripts/verify-projects.mjs
```

## Authoring notes

- Scaffold a typed draft project with `npm run project:new <slug> ["Title"]`.
- Published projects render in the order listed in `src/content/projects/index.ts`. Drafts stay hidden in production unless `SHOW_PROJECT_DRAFTS=1`.
- Homepage previews in `src/content/previews.ts` come from the published project list and use the same stages as the index.
- The Site Console decides which pages are listed and locked, and which projects are unwritten (only their pictures), without a rebuild. The defaults are in `src/content/locks.mjs`. See [`workers/site-admin/README.md`](workers/site-admin/README.md).
- Each project has a stage on `/work/` and the homepage, set in `src/components/paper/ProjectStage.tsx`: a device with a film on its screen, or a game from edge to edge. `node scripts/shoot-stages.mjs <slug>` films the public demo and `node scripts/render-stages.mjs <slug>` renders the device with Blender 5.3 on the CPU. After `npm run build`, `node scripts/verify-stages.mjs` checks all of them on eight screen sizes.
- Refresh the local copy of the `/about/` hero scene with `npm run scene:pull`.
- Wirt Dash at [`/wirt-dash/`](https://kaushrajesh.com/wirt-dash/) serves game commit `cf1ce49` from `public/wirt-dash/`. Records follow a kslop account when the player signs in, and stay in the browser when they don't. With `cwebp` installed in the game project, run `npm run test:web`. Publish the contents of `dist/web/` to `public/wirt-dash/`, including `music/` and `carbon/`, and update this hash.
