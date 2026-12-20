<div align="center">

# kaushrajesh.com

**Personal portfolio built with Next.js static export, WebGL shaders, Three.js, and interactive browser demos.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/hero-dark.svg">
  <img src="docs/readme/hero-light.svg" width="860" alt="kaushrajesh.com architecture overview across Horizon, Projects, About, and World.">
</picture>

[Live site](https://kaushrajesh.com) &nbsp;·&nbsp; [Projects](https://kaushrajesh.com/projects/) &nbsp;·&nbsp; [World](https://kaushrajesh.com/world/) &nbsp;·&nbsp; [Links](https://kaushrajesh.com/links/) &nbsp;·&nbsp; [About](https://kaushrajesh.com/about/)

</div>

Each surface lives in its own Next.js App Router route group with an isolated stylesheet, unified by one type system (`EB Garamond`, `Geist`, `Geist Mono`). The site builds to a static export (`out/`) deployed on GitHub Pages.

## Surfaces

- **Horizon (`/`)**: Opening WebGL horizon with act-by-act paging and interactive project previews.
- **Projects (`/projects/`)**: Filterable archive and seven product case-study monographs ([Vinskal](https://kaushrajesh.com/projects/vinskal/), [Corp](https://kaushrajesh.com/projects/corp/), [Ridu Station](https://kaushrajesh.com/projects/ridu-station/), [ThorDDD](https://kaushrajesh.com/projects/thorddd/), [R&R Custom Homes](https://kaushrajesh.com/projects/rr-custom-homes/), [Thock & Co.](https://kaushrajesh.com/projects/thock-co/), and [Wirt Dash](https://kaushrajesh.com/projects/wirt-dash/)).
  - **Corp demo** (`/projects/corp/` and `/projects/corp/demo/`): Seeded interactive agent workspace running against a local in-memory API with fictional projects and agents.
  - **ThorDDD simulator** (`/projects/thorddd/#demo`): Interactive dual-display docking and quality-preset console running entirely in the browser.
  - [Wirt Dash](https://kaushrajesh.com/wirt-dash/) also runs in the [project demo](https://kaushrajesh.com/projects/wirt-dash/#demo). The game includes mobile fullscreen and Home Screen installation.
- **World (`/world/`)**: Interactive 3D Three.js bamboo courtyard.
- **Links (`/links/`)**: Direct index of case studies, live demos, external profiles, and résumé PDF.
- **About (`/about/`)**: Classic bio room, spatial timeline, and résumé download.

## Local development

```sh
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Build and static checks

```sh
npm run lint
npx tsc --noEmit
npm run build
```

`npm run build` outputs the static site to `out/` with trailing slashes enabled for GitHub Pages.

## Verification

Run the Node unit test suite (company demo isolation, project scaffolding/scene scripts, room helpers, and 3D world runtime/shaders):

```sh
node --test scripts/test-*.mjs
```

After `npm run build`, run the Playwright browser checks against the exported `out/` directory:

```sh
npm run verify:horizon
npm run verify:world
node scripts/verify-projects.mjs
```

<details>
<summary>Authoring notes (projects, hero scene, and Wirt Dash)</summary>

<br>

- Scaffold a typed draft project with `npm run project:new <slug> ["Title"]`.
- Published projects appear in the order listed in `src/content/projects/index.ts`; drafts stay hidden in production unless `SHOW_PROJECT_DRAFTS=1`.
- Homepage previews in `src/content/previews.ts` are derived automatically from published projects.
- Refresh the local copy of the `/about/` Unicorn Studio hero scene with `npm run scene:pull`.
- [Wirt Dash](https://kaushrajesh.com/wirt-dash/) is a standalone snapshot of game commit `45f86a3`. To ship an updated build, copy `index.html`, `manifest.webmanifest`, `wirt-192.png` and `wirt-512.png` from the tested game’s `dist/` to `public/wirt-dash/` and update the commit hash here.

</details>
