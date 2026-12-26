# Site Console

The static site reads public content from one Worker backed by Workers KV. One SQLite-backed Durable Object coordinates access for the single account. The Workers Free plan needs no card, D1 or R2. [KV free limits](https://developers.cloudflare.com/kv/platform/limits/) include 1 GB of storage, 100,000 reads per day, 1,000 writes per day and one write per second to the same key. Saves replace one record at a time. Wait for a save before editing the same record in another tab.

## Configure after merge

1. Use the existing `SITE_CONTENT` namespace ID in place of the placeholder in `wrangler.toml`. Keep the `SITE_ACCESS` binding and the first SQLite class migration in the deployed configuration.
2. Set `ADMIN_SECRET` as a Worker secret with a long random value. Only the Worker and the signed-in tab need it. Use a different value for local development.
3. Optionally set the Worker secret `GITHUB_PUBLISH_TOKEN` to a fine-grained token with Actions write access for this repository. Publish dispatches `deploy.yml` on `main`. It never writes repository files. Without the secret the response is `{"configured":false}`.
4. Deploy the Worker from this directory before rebuilding Pages. Set the GitHub Actions repository variables `NEXT_PUBLIC_SITE_ADMIN_API_URL` and `NEXT_PUBLIC_SPOTIFY_API_URL` to the two HTTPS Worker roots. Rebuild Pages and open `/admin/`. Never put a token in a public variable.

Sign in once with the admin passphrase. Under **Access & Passkeys**, choose **Register Passkey**. After that every locked page and the Console offer the passkey first. The passphrase stays in session storage for recovery. Passkey sign-in saves a signed seven-day session in local storage for both the Console and the site. Revoking a credential invalidates its sessions. Signing out all devices ends passkey sessions and leaves the recovery secret valid.

World, Cyberworlds and Fuh You Dev Tycoon start locked, as listed in `src/content/locks.mjs`. Other routes start public. Until a lock has been saved, the site uses the list it was built with, so a new default works before the Worker is redeployed. After that the saved locks decide. If the configured Worker cannot confirm access, the routes on that list show Retry and the others open, even if previously locked in the Console. Locks control the interface only. Exported data, static files, and public Worker responses remain accessible. Without the API, the export renders the bundled site directly.

The coordinator serializes verification, remembers spent challenges until expiry, and keeps current credentials, epoch and route settings in durable storage alongside the KV records. Change these through the Console. Direct edits in KV will not update an existing coordinator. Use the uncached `/locks` endpoint for access decisions.

## API

Public reads allow requests without an Origin header. Browser access is limited to `https://kaushrajesh.com` and `http://localhost:3000`. Every admin request requires one of those origins and a bearer token containing either the recovery secret or a valid passkey session. Authentication endpoints also require an allowed origin. Use JSON for content and raw bytes for uploads.

| Method and path | Contract |
| --- | --- |
| GET /locks | Returns updatedAt, hasPasskeys and routes. |
| GET, PUT /admin/locks | Read settings or merge a routes map keyed by world, projects, about, links or project:&lt;slug&gt;. Each change contains locked and an optional note up to 160 characters. |
| POST /admin/passkeys/register/{options,verify} | Enroll a credential with user verification. |
| GET /admin/passkeys | List passkey labels, IDs and timestamps. |
| PATCH, DELETE /admin/passkeys/:id | Rename or revoke a credential. |
| POST /auth/passkey/{options,verify} | Request a challenge and exchange a signed assertion for a session. |
| GET /auth/session | Check a bearer token and return the authentication method. |
| POST /admin/sessions/revoke-all | Increment the session epoch. |
| GET /content | Returns updatedAt, games, articles keyed by slug, locks and playlistsConfig. Cached for 30 seconds. |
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

For the browser checks, build with `NEXT_PUBLIC_SITE_ADMIN_API_URL=http://localhost:8793` and `NEXT_PUBLIC_SPOTIFY_API_URL=http://localhost:8792`. Keep those variables set for the checks. Run `node scripts/verify-passkey-locks.mjs` with Chrome installed. It serves the export and Worker on loopback ports 3000 and 8793 and uses a virtual authenticator. Run `node scripts/verify-world-admin.mjs` for the editor and media flows with intercepted requests. Run `node scripts/verify-site-console.mjs` for the lock gate, sign-in, every Console screen and the hidden way in on desktop, iPad and iPhone sizes. Add `screens` or `entrance` after the directory to run half of it. All three accept an optional screenshot directory.

On any public page, hold the face at the top left for just under a second, tap it five times within two seconds, or press Cmd or Ctrl+Shift+period. Signed out, that opens `/admin/`. Signed in, it opens a quick sheet with that page's lock.
