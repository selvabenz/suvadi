# Suvadi Explain worker

A Cloudflare Worker between the Suvadi website and unfoldingWord's BT Servant.
BT Servant does not accept calls from web pages, and its key must not be in the
site's JavaScript, so the site asks this Worker, which adds the key.

- Code: `src/index.ts`; the BT Servant call is shared with the dev proxy in
  `../src/lib/bts.ts`.
- Answers only the origins in `ALLOWED_ORIGINS` (`wrangler.toml`) and at most
  10 questions a minute from one IP address.
- Each reader's device sends a random id, so BT Servant keeps a separate chat
  history for each reader.

## Deploy

From the repository root:

```sh
npx wrangler login                                  # once
npx wrangler deploy --config worker/wrangler.toml
npx wrangler secret put BTSERVANT_API_KEY --config worker/wrangler.toml
```

The deploy prints the Worker's URL (`https://suvadi-explain.<account>.workers.dev`; Suvadi's is `https://suvadi-explain.suvadi.workers.dev/`).
The site's build reads it from `VITE_AI_ENDPOINT` in
`.github/workflows/deploy.yml`.

To replace the key, run the `secret put` line again. Logs:
`npx wrangler tail --config worker/wrangler.toml`.
