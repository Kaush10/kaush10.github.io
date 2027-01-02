# Site Console

The static site reads public content from one Worker backed by Workers KV. One SQLite-backed Durable Object coordinates access for the single account. The Workers Free plan needs no card, D1 or R2. [KV free limits](https://developers.cloudflare.com/kv/platform/limits/) include 1 GB of storage, 100,000 reads per day, 1,000 writes per day and one write per second to the same key. Saves replace one record at a time. Wait for a save before editing the same record in another tab.

## Configure after merge

1. Serve the Console at `https://admin.kaushrajesh.com/admin/`. Serve only the Console and the assets it needs on this origin. `node scripts/deploy-console.mjs` builds and deploys exactly that to the `site-console` Worker. Run it again after a Console change, since a push to main deploys only the public site. Keep games and other public HTML on `https://kaushrajesh.com`. Point the Worker at a separate HTTPS host on the same site, such as `https://api.kaushrajesh.com`. A cross-site Worker URL such as a workers.dev address will lose the Lax cookie on fetch.
2. In `wrangler.toml`, replace the namespace placeholder with the existing `SITE_CONTENT` ID. Keep the `SITE_ACCESS` binding and SQLite migration. The defaults are `ALLOWED_ORIGINS="https://kaushrajesh.com"` for public pages and `ADMIN_ORIGINS="https://admin.kaushrajesh.com"` for the Console. Both accept comma-separated exact HTTPS origins without paths or trailing slashes. Keep the games origin out of `ADMIN_ORIGINS`. Any script there would otherwise be able to make admin requests.
3. Set the Worker secret `ADMIN_SECRET` to a long random passphrase. Optionally set `GITHUB_PUBLISH_TOKEN` to a fine-grained token with Actions write access for this repository. Publish dispatches `deploy.yml` on main. It never writes repository files. Without the secret the response is `{"configured":false}`.
4. Deploy the Worker before rebuilding the site. Set the GitHub Actions variables `NEXT_PUBLIC_SITE_ADMIN_API_URL` and `NEXT_PUBLIC_SPOTIFY_API_URL` to the HTTPS Worker roots. Build the public site and Console with the same admin API URL. Keep secrets out of public variables.
5. Sign in on the admin host with the recovery passphrase. Choose **Access & Passkeys**, then **Register Passkey**. Passkeys belong to the hostname where you enrolled them. Enroll again when moving to the admin host.

The public site's Console entrance redirects to the first admin origin. A locked page opens that Console in a separate tab. It checks the session on return, on focus and once a minute while unlocked and visible. The old GitHub editor is gone. Loading the site removes the old browser credentials. Revoke any previously issued editor tokens at GitHub, since clearing storage cannot invalidate copies.

## Sessions and limits

The Worker accepts sign-in and `/admin/*` requests only from admin origins. It checks the Origin header before handling a request, including preflight. Clients send `credentials: "include"`. The Worker echoes the allowed origin with `Access-Control-Allow-Credentials: true` and disables caching for private responses. Public origins can check `GET /auth/session` to unlock pages. An origin other than the signing origin receives only the authenticated flag.

Passkey verification and recovery set the following host-only cookie on the API host. The Worker omits Domain and never returns the session ID in JSON.

```http
Set-Cookie: __Host-site_session=<opaque id>; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800
```

Passkey sessions last seven days. Recovery uses `Max-Age=3600` for one hour. The client sends the passphrase once and stores no credential in web storage. The Durable Object keeps up to 32 sessions, dropping the oldest first. Sign out revokes the presented session and clears the cookie with `Max-Age=0`. Removing a passkey revokes its sessions. Signing out all devices invalidates both kinds of sessions and outstanding challenges.

`SITE_ACCESS` serializes challenge issuance and consumption. It keeps up to 128 challenges for five minutes each and removes each matching challenge before checking the signature. Expired entries are ignored and pruned on the next issuance. A full store rejects new challenges until a slot frees up. Challenges, session records and request counts stay out of KV.

Each fixed UTC minute allows 10 passkey starts, 10 assertion attempts and 5 recovery attempts per `CF-Connecting-IP`. Requests without that header share a bucket. The coordinator keeps up to 512 IP and action pairs per minute. Once full it rejects new pairs until the next minute. Limits return HTTP 429 with `Retry-After` in seconds.

The Durable Object imports credentials, the session epoch and locks from KV on first use. It commits edits to durable storage first and retries failed KV mirrors with an alarm after one minute. Assertion counters and last-use times update in durable storage on sign-in. KV gets those fields with the next credential edit or mirror repair. Use the Console for edits and the uncached `/locks` endpoint for access decisions.

Each route's record also says where the site lists it. Rooms have `showInNav`. Projects have `showOnHome` for the strip on the front page and `showInProjects` for Work, the previous and next project, and the monitor in World. A project also has `unwritten`. When it is on, the page shows the title, summary, pictures and captions, and leaves out the lead and the sections. Wirt Dash and Fuh You Dev Tycoon start that way. A field that a save leaves out keeps its value, and a record without one uses the default. **Pages** in the Console sets all of them. The same record holds an `order` with two lists of project slugs, `home` for the front page and `work` for Work and the previous and next project. A project that a list leaves out comes after the ones it names, in the order of `src/content/projects/index.ts`, so a new project always shows and an empty list is that order. Public pages read all of this from `/locks`, start from the defaults in `src/content/locks.mjs` until it answers, and follow changes when their tab comes back into view.

World, Cyberworlds and Fuh You Dev Tycoon start locked, as listed in `src/content/locks.mjs`. Fuh You Dev Tycoon also starts out of both project lists. Hiding a page takes its entries away but leaves its address working, so lock it as well to keep visitors out. Neither affects a game's own page, such as `/fuhdev/`. Other routes start public. Until a lock has been saved, the site uses the list it was built with, so a new default works before the Worker is redeployed. After that the saved locks decide. If the Worker cannot confirm access, the page follows its last known lock in this tab, falling back to the bundled default on a cold visit. A locked page shows Retry. Locks and visibility control the interface only. Exported data, static files, and public Worker responses remain accessible. Without the API, the export renders the bundled site directly.

## API

Public reads allow requests without an Origin header. Use JSON for content and raw bytes for uploads.

| Method and path | Contract |
| --- | --- |
| GET /locks | Returns updatedAt, hasPasskeys, routes, order and the first adminOrigin for public pages. |
| GET, PUT /admin/locks | Read settings or merge a routes map keyed by world, projects, about, links or project:&lt;slug&gt;. Each change can hold locked, a note up to 160 characters, showInNav for a room, and showOnHome, showInProjects and unwritten for a project. The Work index keeps its original key, projects. Fields left out keep their value. An order can hold home and work, each a list of known project slugs without repeats, or empty to go back to the default. Either map can be left out. |
| POST /admin/passkeys/register/{options,verify} | Enroll a credential with user verification. |
| GET /admin/passkeys | List passkey labels, IDs and timestamps. |
| PATCH, DELETE /admin/passkeys/:id | Rename or revoke a credential. |
| POST /auth/passkey/{options,verify} | Request a challenge and exchange a signed assertion for a session. |
| GET /auth/session | Check the session cookie. |
| POST /auth/recovery | Exchange a JSON object with a passphrase field for a recovery session. |
| POST /admin/logout | Revoke this session and clear the cookie. |
| POST /admin/sessions/revoke-all | Increment the session epoch. |
| GET /content | Returns updatedAt, games, articles keyed by slug, locks and playlistsConfig. Sent with `no-store`. |
| GET /media/:key | Streams the file with a five-minute cache. Supports one byte range. |
| GET /admin/session | Check the cookie and return the session details. |
| GET /admin/content | Reads the same content for a signed-in session. |
| PUT /admin/games | Send the full array in zero-based order, with unique IDs and marks. Assign each rank 1–3 once. Other ranks are null. |
| PUT /admin/articles/:slug | Send a complete copy object matching the project's frames and closing section, or null to remove the override. summary is up to 800 characters, set in `src/content/article-limits.mjs`. links is up to ten { label, href } pairs, each href an https:// address or a path on this site. A copy without links keeps the repository's. |
| PUT /admin/playlists | Send pinned, hidden and order as arrays of Spotify IDs. Pins and hidden IDs are mutually exclusive. |
| PUT /admin/media/:key | Accepts WebP, PNG, JPEG, MP3, Ogg, WebM audio or MP4 audio up to 5 MiB. Returns the public URL. |
| DELETE /admin/media/:key | Removes an unused asset and returns its URL. Returns 409 if the file may still be in use. |
| POST /admin/publish | Requests a Pages build when configured. |

All saved content and uploaded files are public. The editor requests deletion of discarded draft uploads. Saving games schedules removed cover and audio URLs for a check after five minutes. Only UUID files on the same Worker qualify. The coordinator serializes saves and deletions, checks KV versions against the latest writes and scans games, articles, playlists and locks before removing up to 16 files per alarm. An incomplete or stale read delays cleanup for up to a day, then leaves the files in place. After an interrupted write, save that record again to restore the version match. Closing the tab with an unsaved draft can leave its uploads in KV.

## Verify locally

Run these headless checks from the repository root. On a fresh checkout, run `npx next typegen` first to generate the route and image types.

```sh
node workers/site-admin/test.mjs
node tests/admin-editor.test.mjs
node tests/site-auth.test.mjs
npx tsc --noEmit
```

For local development, set `ALLOW_LOCALHOST="true"` and a separate development `ADMIN_SECRET` in an ignored `.dev.vars` beside the Worker configuration. Run `npx wrangler dev --local --config workers/site-admin/wrangler.toml --port 8793`. Use `http://localhost:3000` for the frontend and `http://localhost:8793` for its API. Only this explicit flag admits the localhost frontend, even if an origin list contains it. Keep the production default of `"false"`.
