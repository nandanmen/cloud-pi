# Cloud Pi

A pnpm monorepo for Cloud Pi.

## Apps

- [`apps/api`](apps/api) — Cloudflare Worker coding-agent API built with Flue.
- [`apps/frontend`](apps/frontend) — React Router interface for live agent conversations.

## Development

```sh
pnpm install
cp apps/api/.dev.vars.example apps/api/.dev.vars
pnpm dev
```

Set the same API bearer token in `apps/api/.dev.vars` and in the frontend connection screen. Then sign in with ChatGPT in the UI to attach your Codex subscription. The API runs on `http://localhost:8787`; the frontend runs on `http://localhost:5174` and reaches the API through a Cloudflare service binding.

Useful root commands:

```sh
pnpm dev:api
pnpm dev:frontend
pnpm build
pnpm typecheck
pnpm deploy
```
