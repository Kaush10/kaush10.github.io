# kslop

The storefront, shared Google account layer, and cloud save sync behind the web games on [kaushrajesh.com](https://kaushrajesh.com).

Guests keep saves in the browser with no sign-in prompt. Signing in syncs local progress to Cloudflare D1 and lets you inspect, export, or delete any save, with a side-by-side chooser if two offline devices diverge.

## Layout

| Folder | What it does |
| :--- | :--- |
| `web/` | Storefront served at `/kslop/` on GitHub Pages |
| `worker/` | Cloudflare Worker API with Google sign-in, saves, and play stats on D1 |
| `packages/sdk/` | Single `kslop` client loaded by each game to sign in and sync |
| `e2e/` | Playwright tests covering storefront, Worker, and SDK together |

`packages/sdk/src/contract.ts` defines the shared contract imported by all three packages.

## Run locally

```sh
npm install
cp worker/.dev.vars.example worker/.dev.vars
npm run dev -w worker   # local API and D1 on localhost:8787
npm run dev -w web      # storefront on localhost:5173/kslop/
```

To preview the guest storefront without running the API, run `npm run preview`. Local example env enables a test account for development; deployed Workers reject it even if configured.

## Checks

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium webkit
npm run e2e
```

Browser tests run in Chromium and WebKit across desktop, iPad, and iPhone sizes and write screenshots to `test-results/screens/`. See [`DEPLOY.md`](DEPLOY.md) for deployment.

## Add a game

1. Add its id to `GAME_IDS` in `packages/sdk/src/contract.ts` matching its path on kaushrajesh.com.
2. Add its metadata in `web/src/pages.ts` and `web/src/catalog.ts`.
3. Add art under `web/public/art/` and its logo under `web/src/logos/`.
4. Load the SDK following `packages/sdk/README.md`.

<!-- Editorial Notes (strip before pushing to Kaush10/kslop)
- Already one of the cleanest existing READMEs; tightened slightly for consistent straight quotes and zero filler.
-->
