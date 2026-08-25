# Cloud Pi

A pnpm monorepo for Cloud Pi.

## Apps

- [`apps/api`](apps/api) — Cloudflare Worker coding-agent API built with Flue.

## Development

```sh
pnpm install
cp apps/api/.dev.vars.example apps/api/.dev.vars
pnpm dev
```

Run `pnpm build`, `pnpm typecheck`, or `pnpm deploy` from the repository root to execute the corresponding API workspace script.
