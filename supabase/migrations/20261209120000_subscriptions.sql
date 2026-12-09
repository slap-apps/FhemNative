-- Subscriptions bought with Stripe. Users read their own rows; only the Edge Functions write (stripe-checkout creates
-- the customer, stripe-webhook mirrors every subscription change), with the secret key, which bypasses RLS.

create table public.customers (
	user_id uuid primary key references auth.users (id) on delete cascade,
	stripe_customer_id text not null unique,
	created_at timestamptz not null default now()
);

create table public.subscriptions (
	-- Stripe's subscription id
	id text primary key,
	user_id uuid not null references auth.users (id) on delete cascade,
	-- the product's `plan` metadata in Stripe ('supporter'); entitlements are derived from it in the app
	plan text not null,
	-- Stripe's status as it is: active, trialing, past_due, canceled, unpaid, incomplete, incomplete_expired, paused
	status text not null,
	price_id text not null,
	interval text not null check (interval in ('day', 'week', 'month', 'year')),
	current_period_end timestamptz,
	cancel_at_period_end boolean not null default false,
	updated_at timestamptz not null default now()
);
create index subscriptions_user_id on public.subscriptions (user_id);

alter table public.customers enable row level security;
alter table public.subscriptions enable row level security;

create policy "read own customer" on public.customers
	for select to authenticated using (user_id = (select auth.uid()));
create policy "read own subscriptions" on public.subscriptions
	for select to authenticated using (user_id = (select auth.uid()));

-- reading through RLS only; no writes from the Data API
revoke all on public.customers, public.subscriptions from anon, authenticated;
grant select on public.customers, public.subscriptions to authenticated;
grant all on public.customers, public.subscriptions to service_role;
