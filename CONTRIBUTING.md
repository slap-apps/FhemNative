# Contributing

## Workspace

A pnpm workspace run by Nx. Always go through Nx: `pnpm nx <target> <project>`.

| Path | Project | What |
|---|---|---|
| `apps/app` | `app` | the FhemNative PWA (Nuxt 4, no server rendering) |
| `apps/website` | `website` | fhemnative.de, landing page and docs |
| `packages/fhem` | `@org/fhem` | talking to FHEM, framework-free TypeScript |
| `packages/ui` | `@org/ui` | the design system, a Nuxt layer both apps extend |
| `packages/rooms` | `@org/rooms` | rooms and the FHEM components, a Nuxt layer both apps extend (the website for its demo) |
| `fhem/` | | FHEM-side Perl modules (the websocket module) |
| `supabase/` | | accounts and subscriptions: database migrations, Edge Functions (Stripe) |
| `legacy/` | | the old Angular app, for reference only; Nx ignores it |

Dependency versions live in the catalogs of `pnpm-workspace.yaml`; packages refer to them with `catalog:<name>`.

## Common tasks

```bash
pnpm serve:dev:app
pnpm typecheck
pnpm nx build app
```

## Secrets

Running and building the app needs no secrets. Never commit a `.env` file (git ignores it), keys or tokens.
Production values are kept by the maintainers in the hosting and deploy settings, not in this repository.

## Accounts and subscriptions

Account features (sign-in, the Supporter subscription) hide themselves when no Supabase project is configured, so
nothing else needs them. To work on them, use your own Supabase project or `pnpm exec supabase start` (needs Docker),
`supabase/functions/.env` from `supabase/functions/.env.example` with your own Stripe test keys, and
`stripe listen --forward-to <functions url>/stripe-webhook` for the webhook. Point the app at your project with
`NUXT_PUBLIC_SUPABASE_URL` / `NUXT_PUBLIC_SUPABASE_KEY` (`.env.example`). How the hosted environments are set up:
`infra/README.md`.

## Pull requests

CI runs a secret scan, typecheck and the builds on every pull request. Keep changes focused, and keep exported
room configs from older versions importable: their format is the compatibility contract with existing users.
