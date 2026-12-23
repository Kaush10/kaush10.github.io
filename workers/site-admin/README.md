# World Studio

The static site reads public content from one Worker and one Workers KV namespace. The Workers Free plan needs no card, D1 or R2. [KV free limits](https://developers.cloudflare.com/kv/platform/limits/) include 1 GB of storage, 100,000 reads per day, 1,000 writes per day and one write per second to the same key. A cold content read fetches nine keys. Saves replace one record at a time. Wait for a save before editing the same record in another tab.

## Configure after merge

1. Create a KV namespace in Cloudflare. Replace the placeholder ID in `wrangler.toml` with its ID and keep the binding name `SITE_CONTENT`.
2. Set `ADMIN_SECRET` as a Worker secret with a long random value. Only the Worker and the signed-in tab need it. Use a different value for local development.
3. Optionally set the Worker secret `GITHUB_PUBLISH_TOKEN` to a fine-grained token with Actions write access for this repository. Publish dispatches `deploy.yml` on `main`. It never writes repository files. Without the secret the response is `{"configured":false}`.
4. Deploy the Worker from this directory. Set the GitHub Actions repository variables `NEXT_PUBLIC_SITE_ADMIN_API_URL` and `NEXT_PUBLIC_SPOTIFY_API_URL` to the two HTTPS Worker roots. Rebuild Pages and open `/admin/`. Never put a token in a public variable.

Project pages render bundled copy and metadata at build time. After hydration they apply saved text to the existing gallery. A reset takes effect when you save the article. Without a configured Worker, the site keeps the bundled content and the existing inline GitHub editor.

## API

Public reads allow requests without an Origin header. Browser access is limited to `https://kaushrajesh.com` and `http://localhost:3000`. Every admin request requires one of those origins and `Authorization: Bearer <ADMIN_SECRET>`. Use JSON for content and raw bytes for uploads.

| Method and path | Contract |
| --- | --- |
| GET /content | Returns updatedAt, games, articles keyed by slug and playlistsConfig. Cached for 30 seconds. |
| GET /media/:key | Streams the file with a five-minute cache. Supports one byte range. |
| GET /admin/session | Verifies the token. |
| GET /admin/content | Reads the same content directly from KV without the public edge cache. |
| PUT /admin/games | Send the full array in zero-based order, with unique IDs and marks. Assign each rank 1–3 once. Other ranks are null. |
| PUT /admin/articles/:slug | Send a complete copy object matching the project's frames and closing section, or null to remove the override. |
| PUT /admin/playlists | Send pinned, hidden and order as arrays of Spotify IDs. Pins and hidden IDs are mutually exclusive. |
| PUT /admin/media/:key | Accepts WebP, PNG, JPEG, MP3, Ogg, WebM audio or MP4 audio up to 5 MiB. Returns the public URL. |
| DELETE /admin/media/:key | Removes the asset and returns its URL. |
| POST /admin/publish | Requests a Pages build when configured. |

All saved content and uploaded files are public. Uploads use fresh keys. Replacing or discarding an upload leaves the old file in KV until deleted. Remove references before deleting a file. KV propagation and caches in other regions can delay updates.

## Verify locally

From the repository root run `node --test workers/site-admin/test.mjs`. For a local Worker use `npx wrangler dev --local --config workers/site-admin/wrangler.toml` and an ignored `.dev.vars` beside the config.

For the browser check, build with `NEXT_PUBLIC_SITE_ADMIN_API_URL=http://localhost:8791` and `NEXT_PUBLIC_SPOTIFY_API_URL=http://localhost:8792`. Run `node scripts/verify-world-admin.mjs` with Chrome installed. Playwright serves the export and intercepts both URLs with local fixtures. Pass an optional output directory for the captures.
