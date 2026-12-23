# Connect the turntable

Create a Spotify app and use the [authorization code flow](https://developer.spotify.com/documentation/web-api/tutorials/code-flow) to get a refresh token with `user-read-currently-playing` and `user-read-recently-played`. This endpoint makes the current or most recent song public. CORS only limits which browser origins can read it.

From this directory, sign in to Cloudflare and enter the values at the prompts.

```sh
npx wrangler login
npx wrangler secret put SPOTIFY_CLIENT_ID
npx wrangler secret put SPOTIFY_CLIENT_SECRET
npx wrangler secret put SPOTIFY_REFRESH_TOKEN
npx wrangler deploy
```

Set `NEXT_PUBLIC_SPOTIFY_API_URL` to the deployed HTTPS root URL as a GitHub Actions repository variable (or in .env.local for development). Rebuild the static site. Only this public URL belongs in Next.js. Allow up to 30 seconds for a change to show. The client uses a preview record when the variable is absent.

Run `node --test test.mjs` here to check response shaping and CORS without credentials.

## Public playlists

`GET /playlists` lists public playlists owned by the signed-in account. The Worker pages through `/v1/me/playlists` and checks ownership against `/v1/me`. Set the optional `SPOTIFY_USER_ID` variable to the account ID to skip the profile lookup.

`GET /playlists/:id/tracks` checks visibility and ownership before requesting up to 20 items. Each track includes its title, artist, cover, Spotify link and a nullable preview URL. Spotify may omit audio previews. Both routes cache successful responses for two minutes per origin.

If the Worker reports `playlist_access_denied` (403), check app access and refresh-token scopes for the [current user's playlists](https://developer.spotify.com/documentation/web-api/reference/get-a-list-of-current-users-playlists). Reauthorize the same account with the required playlist access and both playback scopes if needed. Private and followed playlists stay out of the response.
