# thock&co.

A photo archive of the custom mechanical keyboards I build and tune, paired with an in-browser acoustic studio at [thockco.com](https://thockco.com).

[thockco.com](https://thockco.com) · [Write-up](https://kaushrajesh.com/projects/thock-co/)

<p align="center">
  <a href="https://thockco.com/builds/bauer-lite"><img src="docs/readme/builds/bauer-lite.webp" width="49%" alt="Bauer Lite"></a>
  <a href="https://thockco.com/builds/azoth"><img src="docs/readme/builds/azoth.webp" width="49%" alt="Azoth"></a>
  <a href="https://thockco.com/builds/neo-ergo"><img src="docs/readme/builds/neo-ergo.webp" width="49%" alt="Neo Ergo"></a>
  <a href="https://thockco.com/builds/nuphy65"><img src="docs/readme/builds/nuphy65.webp" width="49%" alt="NuPhy 65"></a>
</p>

Pick any of the six builds (`Bauer Lite`, `Azoth`, `Azoth Dev`, `Azoth GMK`, `Neo Ergo`, `NuPhy 65`) and use the left and right arrow keys to step through the archive. The Three.js keyboard at the bottom of the home page reacts to clicks and live typing on your own board.

## How it works

- **Builds and routing.** `src/data/builds.ts` holds each board's photos, parts list, and notes. React Router handles navigation, and Vite writes static HTML per route from `src/routes.ts`.
- **Sound comparison.** `src/system/KeySampler.tsx` and `src/lib/acoustics.ts` let you overlay any two boards on a frequency spectrum, sort all six by sound, and test individual keys. Where a board has a real typing recording, `src/system/SoundTest.tsx` plays it directly (press Space to play or pause). Visitors can also record their own board or drop in an audio file in `src/lib/recording.ts` to compare against my lineup locally in the browser, with nothing uploaded or stored.
- **Photos.** `scripts/photos.mjs` runs Sharp before dev and production builds to write 640 px, 1600 px, and 2560 px WebP copies, skipping unchanged files and never enlarging originals.

## Run locally

Requires Node.js 22 and npm.

```sh
npm ci
npm run dev
```

Run checks with:

```sh
npm run typecheck
npm test
node --test "scripts/test-*.mjs"
npm run build
```

To add a build, drop original photos (and optional `sound.mp3`) into `photos/<slug>/`, add the entry to `src/data/builds.ts`, and run `npm run photos`.

## License

[MIT](LICENSE).

<!-- Editorial Notes (strip before pushing to Kaush10/thock-co)
- Drops synthetic hero and architecture SVG plates (`docs/readme/hero-*.svg`, `docs/readme/architecture-*.svg`) so real board photography leads immediately.
-->
