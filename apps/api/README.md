# Cloud Pi API with Flue

A Cloudflare Worker coding agent built with [Flue](https://flueframework.com/), which uses the Pi harness internally. Each `CloudPi` conversation is a durable Cloudflare Durable Object with durable conversation history.

There are no project-managed containers or Docker image builds. Commands run in an isolated, Worker-native `just-bash` shell, so standard text tools, pipes, `grep`, and `find` work. Native binaries and package managers such as `npm` do not. The virtual filesystem is reset for each agent run.

## Setup

From the repository root:

```sh
pnpm install
cp apps/api/.dev.vars.example apps/api/.dev.vars
pnpm dev
```

Vite serves the Worker locally through Cloudflare's workerd integration. To
exercise the production build before deploying, run:

```sh
pnpm build
pnpm preview
```

For production, configure the API token and deploy:

```sh
pnpm --dir apps/api exec wrangler secret put API_AUTH_TOKEN
pnpm deploy
```

The agent uses `openai-codex/gpt-5.5` through your ChatGPT Codex subscription. Sign in from the Cloud Pi UI (or call `POST /v1/codex/login`) using OpenAI's device-code flow. Access and refresh tokens stay on a reserved `FlueCloudPiAgent` Durable Object instance (not a user conversation); they are refreshed under that object's lock and never returned to the browser. A separate Durable Object class is avoided so Cloudflare Workers Builds can upload PR preview versions — new DO migrations can only be applied with `wrangler deploy`, not version uploads.

Device-code login must be enabled in ChatGPT security settings (or workspace permissions). OpenAI API keys are not used for model calls.

## API

All `/v1/agents/...` and `/v1/codex/...` routes require `Authorization: Bearer <API_AUTH_TOKEN>`.

Start a ChatGPT device-code login:

```sh
curl -X POST http://localhost:8787/v1/codex/login \
  -H "Authorization: Bearer $API_AUTH_TOKEN"
```

Open the returned `verificationUri`, enter `userCode`, then poll `GET /v1/codex/login/<loginId>` until `status` is `complete`. `GET /v1/codex/session` reports whether a subscription is connected.

Submit a message to the durable agent conversation `demo`:

```sh
curl -X POST http://localhost:8787/v1/agents/cloud-pi/demo \
  -H "Authorization: Bearer $API_AUTH_TOKEN" \
  -H 'content-type: application/json' \
  -d '{"kind":"user","body":"Create a README describing this workspace."}'
```

Flue returns `202` once work is durably admitted. Read the persisted conversation with:

```sh
curl 'http://localhost:8787/v1/agents/cloud-pi/demo?view=history' \
  -H "Authorization: Bearer $API_AUTH_TOKEN"
```

Reuse the same conversation ID to preserve the agent’s conversation. The workspace files do not persist between runs. The `GET /health` endpoint is intentionally public.

## ChatGPT HTML errors

Model calls go to Pi’s Codex endpoint (`https://chatgpt.com/backend-api/codex/responses`) with `originator: pi` over SSE. If ChatGPT returns an HTML page instead of an event stream, it is almost never an expired token:

- The legacy `https://chatgpt.com/backend-api/responses` path is currently a Cloudflare challenge page.
- Pi’s default `transport: auto` opens a WebSocket first; Workers and many servers get HTML on that upgrade.
- In Workers, Pi’s adapter would send `User-Agent: pi (browser)`, which the CDN often blocks. Cloud Pi rewrites that to Pi’s CLI User-Agent and fails with an explicit HTML-challenge error instead of feeding markup into the agent.

Device-code login still uses `auth.openai.com` (the same client id as Pi/Codex CLI). Enable it in ChatGPT security settings before signing in.
