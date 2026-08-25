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

The agent uses `cloudflare/@cf/moonshotai/kimi-k2.6`. Flue sends this Workers AI model through Cloudflare AI Gateway automatically, so model authorization and billing follow your Cloudflare account rather than a separate provider API key.

## API

All `/v1/agents/...` routes require `Authorization: Bearer <API_AUTH_TOKEN>`.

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
