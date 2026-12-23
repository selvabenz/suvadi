# Explain with BT Servant

The study page's **Explain** box lets a reader ask a question about the verse
they are on. Answers come from unfoldingWord's
[BT Servant](https://btservant.ai/), an AI assistant for Bible translation, through
a small Cloudflare Worker (this folder) on the live site and through a Vite
plugin while developing.

## How a question travels

```
Reader taps Explain, asks a question
        │  POST { message, reader, verse, context }          src/lib/ai.ts
        ▼
Live site:   Cloudflare Worker  https://suvadi-explain.suvadi.workers.dev/   worker/src/index.ts
npm run dev: Vite dev proxy     http://localhost:5173/api/explain             bt-servant-proxy.ts
        │  adds  Authorization: Bearer <BTSERVANT_API_KEY>                    src/lib/bts.ts
        ▼
BT Servant   POST https://api.btservant.ai/api/v1/chat
        │  { responses: [...] }
        ▼
{ reply }  shown as plain text in the Explain box                           AskBox.svelte
```

The app picks the endpoint in this order (`aiEndpoint` in `src/App.svelte`):

1. the **AI service URL** the reader typed in Settings, if any;
2. in `npm run dev`, the local proxy (only when `.env.local` has a key);
3. the site's default, `VITE_AI_ENDPOINT`, set at build time in
   `.github/workflows/deploy.yml`.

If none is set, the Explain box shows "Connect an AI service in Settings".

## A reader's own key

Settings > Explain has an optional field, **Your BT Servant API key**. A key
typed there is stored on that device only and sent to the endpoint as
`Authorization: Bearer <key>`. The Worker (and the dev proxy) then ask BT
Servant with the reader's key instead of the site's (`readerKey` in
`src/lib/bts.ts`). The key still travels through the Worker, because BT Servant
does not accept calls from web pages; the Worker does not store or log it.

If BT Servant refuses the reader's key, the Worker answers 401 and the Explain
box shows "The API key was not accepted; check it in Settings". The rate limit
applies whichever key is used.

## Why a Worker (and not like the ESV)

The ESV key is built into the site and the browser calls Crossway directly.
That cannot work for BT Servant:

- **BT Servant does not accept calls from web pages.** It sends no
  `Access-Control-Allow-Origin` header, so browsers block any call made from
  `selvabenz.github.io`, whatever key it carries.
- **The key must stay private.** Anything built into the site can be read by
  anyone. A BT Servant key gives open access to a paid AI service.

The Worker runs on Cloudflare, keeps the key as an encrypted secret, and adds
the CORS headers the browser needs.

## What is sent, and to whom

Only when a reader asks a question, and only:

- the question;
- the verse reference, its text and the translation's abbreviation;
- the words the reader circled, if any, and the verse's original-language words
  (Greek/Hebrew with Strong's numbers and glosses);
- a random id for the device (`suvadi:ai-reader` in localStorage).

Bookmarks, personal notes and reading position are never sent. The Settings
hint says this to readers in Tamil and English (`aiHint` in `src/lib/i18n.ts`).

BT Servant keeps a chat history for each `user_id`. The Worker uses
`suvadi-<device id>`, so each reader has their own conversation and one reader's
questions never shape another's answers. Ids that do not look like a UUID are
replaced with a one-off random id. The dev proxy uses the same rule.

## The Worker

| Setting | Where | Value |
|---|---|---|
| Name and URL | `wrangler.toml` | `suvadi-explain`, https://suvadi-explain.suvadi.workers.dev/ |
| Allowed pages | `ALLOWED_ORIGINS` in `wrangler.toml` | `https://selvabenz.github.io`, `https://localhost` (the Android app: its WebView serves the app's own files under that address), `http://localhost:5173`, `http://localhost:4173` |
| Rate limit | `[[ratelimits]]` in `wrangler.toml` | 10 questions a minute per IP address |
| Key | Worker secret `BTSERVANT_API_KEY` | set with `wrangler secret put`, never in a file |
| Request size | `MAX_BODY` in `src/index.ts` | 16,000 characters |
| Time limit | `BTS_TIMEOUT_MS` in `src/lib/bts.ts` | 90 s (the app also waits 90 s) |

Responses:

| Status | When |
|---|---|
| 200 `{ reply }` | BT Servant answered |
| 204 | the browser's CORS pre-flight (`OPTIONS`) |
| 400 | empty question or body is not JSON |
| 401 | BT Servant refused the reader's own key |
| 403 | the request did not come from an allowed page |
| 413 | request too large |
| 429 | more than 10 questions a minute from one IP address |
| 500 | the key secret is missing |
| 502 / 504 | BT Servant refused, failed or did not answer in time |

The origin check stops other websites from using the Worker through a browser.
A script outside a browser can fake the `Origin` header, so the rate limit is
the real protection for the key's usage.

BT Servant replies in Markdown. Suvadi shows plain text, so `plainReply` in
`src/lib/bts.ts` removes bold, italics, headings and `---` lines.

## Files

| File | Role |
|---|---|
| `worker/src/index.ts` | the Worker: origin check, CORS, rate limit, error handling |
| `worker/wrangler.toml` | Worker name, allowed origins, rate limit |
| `src/lib/bts.ts` | the BT Servant call, message building, reply clean-up; shared by the Worker and the dev proxy; never imported by the app |
| `src/lib/__tests__/bts.test.ts` | unit tests for message building, reply clean-up and reader ids |
| `bt-servant-proxy.ts` | Vite dev-server plugin serving `/api/explain` (dev only) |
| `vite.config.ts` | turns the proxy on when `.env.local` has a key; sets `__DEV_AI_ENDPOINT__` |
| `src/lib/ai.ts` | the app's side: request shape, device id, errors |
| `.github/workflows/deploy.yml` | `VITE_AI_ENDPOINT` for the live build (a public URL, not a secret) |

## Developing

1. Put the key in `.env.local` at the repository root (git-ignored):

   ```
   BTSERVANT_API_KEY=bts_...
   ```

   No `VITE_` prefix: Vite would then build it into the site.
2. `npm run dev`, open a verse, tap the sparkle button and ask.

The dev proxy uses the key on your machine; the Worker is not involved. Builds
(`npm run build`) contain neither the key nor the `/api/explain` route.

To run the Worker itself locally:

```sh
npx wrangler dev --config worker/wrangler.toml --port 8799 --var "BTSERVANT_API_KEY:bts_..."
```

## Deploying and changing things

All commands run from the repository root. Log in once per machine with
`npx wrangler login`. Pushing to `main` deploys the website only. Changes to
the Worker need their own deploy:

| To | Run |
|---|---|
| Deploy Worker code or `wrangler.toml` changes | `npx wrangler deploy --config worker/wrangler.toml` |
| Replace the BT Servant key | `npx wrangler secret put BTSERVANT_API_KEY --config worker/wrangler.toml` (paste the key), and update `.env.local` for development |
| Watch live requests and errors | `npx wrangler tail --config worker/wrangler.toml` |
| Allow another site (e.g. a custom domain) | add it to `ALLOWED_ORIGINS`, then deploy the Worker |
| Change the rate limit | edit `limit` / `period` (10 or 60 s) under `[[ratelimits]]`, then deploy the Worker |
| Point the site at another endpoint | change `VITE_AI_ENDPOINT` in `deploy.yml` and push |

The Worker URL is public by design; only the key is secret.

## Troubleshooting

| The reader sees | Likely cause | Check |
|---|---|---|
| "Connect an AI service in Settings" | the build had no `VITE_AI_ENDPOINT` | `deploy.yml`; or type the Worker URL in Settings |
| "Could not reach the AI service" | Worker error, rate limit, BT Servant down or slow, or the site is on an origin not in `ALLOWED_ORIGINS` | `wrangler tail` while asking; status codes above |
| "The AI reply was not understood" | the endpoint answered without `{ reply }` | a custom URL in Settings that is not a Suvadi-style service |

Direct test of the live Worker:

```sh
curl -X POST https://suvadi-explain.suvadi.workers.dev/ \
  -H "Origin: https://selvabenz.github.io" -H "Content-Type: application/json" \
  -d '{"message":"Who wrote this letter?","verse":{"ref":"Titus 1:1","text":"Paul, a servant of God","translation":"ULT"}}'
```

If the Worker logs `BT Servant HTTP 403: Invalid API key`, the key was revoked
or mistyped: replace it as above.

## About the BT Servant API

BT Servant has no published API documentation. Everything here comes from its
open-source engine,
[unfoldingWord/bt-servant-engine](https://github.com/unfoldingWord/bt-servant-engine)
(`bt_servant_engine/apps/api/routes/chat.py` and `core/api_models.py`), and
from testing the live service:

- `POST https://api.btservant.ai/api/v1/chat`, header
  `Authorization: Bearer bts_...`;
- request `{ client_id, user_id, message }` (also `message_type`, `audio_base64`,
  `progress_callback_url`, which Suvadi does not use);
- response `{ responses: string[], response_language, ... }`;
- an answer usually takes 3 to 25 seconds.

If BT Servant changes its API, only `src/lib/bts.ts` needs updating, followed
by a Worker deploy.
