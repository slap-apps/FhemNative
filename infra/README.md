# Hosted environments

Two environments, `dev` and `prod`: a Supabase project each (refs in `environments.json`), Stripe in test and live
mode, and Cloudflare Pages for the app and the website. Supabase CLI commands go through `tools/sb.sh <env> …`, which
picks the project and asks before touching prod. Nothing in the repository is secret.

## A release

| Branch | Apps (Cloudflare Pages) | Supabase (`deploy-supabase.yml`) | FHEM bundle |
|---|---|---|---|
| `main` | previews, dev's Supabase | dev | CI |
| `release` | app.fhemnative.de, fhemnative.de | prod | fhemnative.de/fhem, GitHub release |

1. Raise the version in `apps/app/package.json`, add `apps/app/release-notes/<version>.de.md` and `.en.md`.
2. Push to `main` and check the previews.
3. `pnpm release`: fast-forwards `release` to GitHub's `main`; refuses a tagged version or missing release notes.
   `release.yml` then tags `v<version>` and publishes the GitHub release with the bundle as a zip.

Migrations are only added, never changed once on `main`. Function secrets and auth settings
(`tools/sb.sh <env> config push`) are set by hand.

## Where things are configured

| | |
|---|---|
| Supabase | Frankfurt, organisation FhemNative; custom SMTP (SendGrid) for the code mails |
| Function secrets | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SENDGRID_API_KEY`, `MAIL_FROM`, `MAIL_NOTIFY`; optional `STRIPE_TAX=off`, `APP_URL` |
| Stripe | products with metadata `plan = supporter` / `plan = plus`, prices (tax included) by lookup keys `supporter_month` / `supporter_year` / `plus_month` / `plus_year`; portal: switching between both products (upgrades at once, prorated and invoiced immediately; downgrades and shorter intervals at the period's end); webhook to `<supabase>/functions/v1/stripe-webhook` with `checkout.session.completed` and `customer.subscription.created/updated/deleted/paused/resumed`; terms URL in the public details (Checkout asks for consent) |
| Relay (Worker) | `apps/relay`: `fhemnative-relay-dev` (custom domain `relay-dev.fhemnative.de`, dev's Supabase; `pnpm nx run relay:deploy`) and `fhemnative-relay` (`--env production`, custom domain `relay.fhemnative.de`, prod's Supabase); secrets `SUPABASE_SECRET_KEY`, `VAPID_PRIVATE_KEY` per Worker (`pnpm wrangler secret put … [--env production]`), the VAPID public key in `wrangler.jsonc` (`node tools/vapid-keys.mjs` makes a pair) |
| Cloudflare Pages | `fhemnative-app`: `pnpm nx build app` → `apps/app/dist`; `fhemnative-website`: `pnpm build:prd:website` → `apps/website/dist` (also publishes the FHEM bundle, `tools/fhem-bundle.mjs`); production branch `release`; production variables (build time: the app's config is baked in) `NUXT_PUBLIC_SUPABASE_URL` / `_KEY` of prod, `NUXT_PUBLIC_RELAY_URL=wss://relay.fhemnative.de` and `NUXT_PUBLIC_VAPID_PUBLIC_KEY` of the prod relay |
| GitHub | environments `dev` / `production` with the secret `SUPABASE_ACCESS_TOKEN`; `production` also with the variables `NUXT_PUBLIC_SUPABASE_URL` / `_KEY` |
| DNS | the zone `fhemnative.de` is on Cloudflare; Pages manages the records of its custom domains |

Dev's Supabase URL and publishable key are the defaults in `apps/app/nuxt.config.ts`; prod's come from the variables.

## Data

- `customers`: one Stripe customer per user, created by `stripe-checkout`.
- `subscriptions`: the user's Stripe subscriptions, written only by `stripe-webhook`.
- `cancellations`: every cancellation sent through `/cancel` (§ 312k BGB), as proof of receipt. `outcome = 'review'`
  or `'none'` needs a person (the mail to `MAIL_NOTIFY` says why); rows go three years after the end of their year.

- `relay_instances`: a user's FHEM instances for remote access (at most 3; never-paired ones go after an hour), with
  the hash of the module's secret and when its module was last connected;
  `relay_pairings`: single-use pairing codes (hashes, 10 minutes); `push_subscriptions`: the user's devices for push.

Users read their own `customers` and `subscriptions` rows; they read, rename and delete their own instances (not the
secret's hash) and manage their own push subscriptions. Everything else is written by the Edge Functions and the
relay, with the secret key.
