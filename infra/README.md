# Hosted environments

FhemNative's accounts and subscriptions run on one Supabase project per environment (`dev`, `prod`) and one Stripe
account (test mode for `dev`, live mode for `prod`). The project refs live in `environments.json`; every Supabase CLI
command goes through `tools/sb.sh <env> …`, which picks the right project and asks before touching prod.

Nothing here is secret. Keys are set with `tools/sb.sh <env> secrets set` and never committed.

## Setting up an environment

1. **Supabase project** (organisation FhemNative, region Frankfurt `eu-central-1`, Postgres 17, Data API on, no automatic grants: the migrations grant explicitly): name it
   `fhemnative-dev` / `fhemnative-prod`. Put its ref into `environments.json`. Put its URL and publishable key
   (`sb_publishable_…`) into `apps/app/nuxt.config.ts` as the defaults (both are public).
2. **Supabase CLI**: `pnpm install`, `pnpm exec supabase login`, then
   ```bash
   tools/sb.sh dev db push
   tools/sb.sh dev config push
   tools/sb.sh dev functions deploy stripe-checkout
   tools/sb.sh dev functions deploy stripe-portal
   tools/sb.sh dev functions deploy stripe-webhook
   tools/sb.sh dev functions deploy cancel-contract
   ```
3. **Auth mails**: Supabase's own mail server sends only a few mails per hour. Set a custom SMTP server in the
   dashboard (Authentication → SMTP) before real users sign in.
4. **Stripe** (the FhemNative account; test mode for dev):
   - Product "FhemNative Supporter" with metadata `plan = supporter`.
   - Two recurring prices on it with the lookup keys `supporter_month` and `supporter_year`. The app finds prices only
     by these keys, so prices change in Stripe without a release.
   - Stripe Tax: set up the origin address and registrations. Until then, set `STRIPE_TAX=off`.
   - Public details (Settings → Business → Public details): terms `https://slap-apps.de/agb-fhemnative` and privacy
     `https://slap-apps.de/datenschutz#zusatz-fhemnative`. Checkout requires consent to the terms and fails without the terms URL.
   - Customer portal (Settings → Billing → Customer portal): allow cancelling, updating the payment method and
     downloading invoices.
   - Webhook endpoint `https://<ref>.supabase.co/functions/v1/stripe-webhook` with the events
     `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`,
     `customer.subscription.deleted`, `customer.subscription.paused` and `customer.subscription.resumed`.
5. **Function secrets**:
   ```bash
   tools/sb.sh dev secrets set STRIPE_SECRET_KEY=sk_test_…
   tools/sb.sh dev secrets set STRIPE_WEBHOOK_SECRET=whsec_…
   ```
   For the cancel page (`/cancel`, § 312k BGB), whose function mails a confirmation through SendGrid: an API key
   with "Mail Send" only, a verified sender, and where the note about each cancellation goes.
   ```bash
   tools/sb.sh dev secrets set SENDGRID_API_KEY=SG.… MAIL_FROM=noreply@fhemnative.de MAIL_NOTIFY=kontakt@slap-apps.de
   ```

## Data

- `customers`: one Stripe customer per user, created by `stripe-checkout`.
- `subscriptions`: a mirror of the user's Stripe subscriptions, written only by `stripe-webhook`.
- `cancellations`: every cancellation sent through `/cancel`, written by `cancel-contract`, as proof of receipt.
  `outcome = 'review'` or `'none'` needs a person (the note mail to `MAIL_NOTIFY` says why). A monthly pg_cron job
  (`delete-old-cancellations`) deletes rows three years after the end of the year they arrived.

Users read their own `customers` and `subscriptions` rows; nothing is written through the Data API (`supabase/migrations`).
