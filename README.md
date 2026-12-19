<div align="center">

# kaushrajesh.com

**Personal website built around a WebGL horizon, an editorial project archive, and a 3D bamboo courtyard.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/hero-dark.svg">
  <img src="docs/readme/hero-light.svg" width="860" alt="kaushrajesh.com — four rooms: Horizon (/), Projects (/projects/), About (/about/), and World (/world/).">
</picture>

[Live site](https://kaushrajesh.com) &nbsp;·&nbsp; [Projects](https://kaushrajesh.com/projects/) &nbsp;·&nbsp; [About](https://kaushrajesh.com/about/) &nbsp;·&nbsp; [World](https://kaushrajesh.com/world/) &nbsp;·&nbsp; [Links](https://kaushrajesh.com/links/)

</div>

Each room lives in its own Next.js route group with an isolated stylesheet, sharing one type family (`EB Garamond`, `Geist`, `Geist Mono`).

## Run locally

```sh
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Build and lint with `npm run build` and `npm run lint`.

<details>
<summary>Adding projects and homepage previews</summary>

<br>

- Scaffold a typed draft project with `npm run project:new`.
- Published projects appear in the order set in `src/content/projects/index.ts`; drafts stay hidden in production unless `SHOW_PROJECT_DRAFTS=1`.
- Add standalone articles or external links in `src/content/previews.ts` using a local image import (and optional `hoverImage`).
- [Wirt Dash](https://kaushrajesh.com/wirt-dash/) is a standalone snapshot of game commit `0f6cc78`. To publish a new version, replace `public/wirt-dash/index.html` with the tested game build from `dist/index.html` and update the commit here. Game development builds stay separate.

</details>
