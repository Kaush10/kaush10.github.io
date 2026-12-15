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
