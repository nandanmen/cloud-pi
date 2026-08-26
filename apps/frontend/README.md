# Cloud Pi Frontend

A React Router 8 application deployed on Cloudflare Workers. It uses `@flue/react` for live conversations and the Cloudflare Vite plugin for local development, builds, and preview.

The frontend Worker reaches the `cloud-pi` API Worker through the `API` service binding configured in `wrangler.jsonc`. Browser requests stay same-origin, while the API bearer token entered in the UI is forwarded to the API and stored only in browser session storage. After connecting that token, sign in with ChatGPT to attach a Codex subscription; OAuth tokens stay in the API Durable Object.

## Development

From the repository root:

```sh
pnpm install
pnpm dev
```

The API runs at `http://localhost:8787` and the frontend runs at `http://localhost:5174`. The two local Workers connect through the service binding. Enter the same `API_AUTH_TOKEN` configured in `apps/api/.dev.vars` when the frontend opens.

To run only the frontend:

```sh
pnpm dev:frontend
```

The API must be running in another terminal for its service binding to connect. After entering the API token, the UI starts OpenAI's device-code login so Cloud Pi can use your Codex subscription.

## Cloudflare deployment

The API Worker must exist before the frontend Worker because the frontend declares a service binding to it. The root deployment command handles that order:

```sh
pnpm deploy
```

Deploy only the frontend after the API already exists with:

```sh
pnpm deploy:frontend
```

The frontend is deployed as the `cloud-pi-frontend` Worker and the API as `cloud-pi`.

## Other scripts

```sh
pnpm --filter @cloud-pi/frontend build
pnpm --filter @cloud-pi/frontend preview
pnpm --filter @cloud-pi/frontend typecheck
```
