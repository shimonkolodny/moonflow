# Moonflow Cleanup Worker

Cloudflare Worker that post-processes raw Moonshine v2 dictation transcripts using **`@cf/deepseek-ai/deepseek-v4.1-flash-1214`** with **`reasoning_effort: "none"`** (thinking off) for fast, low-cost cleanup.

## Requirements

- Cloudflare account with **Workers Paid** plan or **prepaid AI Gateway credits** (`@cf/deepseek-ai/deepseek-v4.1-flash-1214` is not available on standard Workers Free billing).
- Node.js `>= 22.18`.

## Local Setup & Tests

```bash
cd worker
npm install
npm run typecheck
npm test
```

## Deploy with `cf` CLI

```bash
npx cf auth login
npm run deploy
```

### Optional API Key Protection

To require a Bearer token on `POST /v1/cleanup`, pass `CLEANUP_API_KEY` as a Worker secret (never commit it):

```bash
# Option 1: upload secrets file during deploy
echo "CLEANUP_API_KEY=your-random-secret" > .dev.vars
npx cf deploy --secrets-file .dev.vars

# Option 2: update a single secret on an already-deployed Worker
npx wrangler secret put CLEANUP_API_KEY --name moonflow-cleanup
```

Then paste the same key into Moonflow → **Settings → Cleanup API Key**.

## API

### `GET /v1/health`

```json
{
  "ok": true,
  "service": "moonflow-cleanup",
  "model": "@cf/deepseek-ai/deepseek-v4.1-flash-1214",
  "reasoningEffort": "none",
  "authRequired": false
}
```

### `POST /v1/cleanup`

Request:

```json
{
  "text": "um let's ship it on tuesday sorry wednesday",
  "tone": "neutral",
  "dictionary": ["Moonflow", "WebView2"],
  "appContext": "Slack"
}
```

Response:

```json
{
  "cleaned": "Let's ship it on Wednesday.",
  "raw": "um let's ship it on tuesday sorry wednesday",
  "model": "@cf/deepseek-ai/deepseek-v4.1-flash-1214",
  "reasoningEffort": "none",
  "changed": true,
  "latencyMs": 312
}
```
