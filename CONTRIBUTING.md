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

## Rules

- **Compatibility**: exported room configs (`FhemNative-Export-*.json`) and the shared config read from FHEM, also
  from the old store apps, must keep importing unchanged. Keep their types and `versionCode`; map only icon names.
  Their format is the contract with existing users.
- **Free stays free**: everything the app can do without an account stays free, and it works fully without an
  account or any backend. Paid features are new features that run on our servers (the relay, push), where the check
  is real; in a public MIT repository a check in the client can be patched out.
- **Public repository**: no secrets, keys or tokens in code, configs or commits; only publishable keys (Supabase
  URL and publishable key, Stripe publishable key, VAPID public key, project refs in `infra/environments.json`).
  Pull request CI runs without secrets; the deploy workflows run only on pushes to `main` and `release`.
- **Tests**: the protocol code in `packages/fhem` (the websocket, the relay socket, the end-to-end crypto and its
  Perl twin in `fhem/`) is tested with vitest, `pnpm nx test @org/fhem`. Elsewhere, add tests only where they are asked for.
- **Legal texts** (imprint, privacy policy, terms for the subscriptions) live on slap-apps.de, not in this
  repository: `/impressum`, `/datenschutz#zusatz-fhemnative`, `/agb-fhemnative`. The app and the website link
  there; the cancel page (§ 312k BGB) is in the app.

## Pull requests

CI runs a secret scan, typecheck and the builds on every pull request. Keep changes focused and within the rules
above.
