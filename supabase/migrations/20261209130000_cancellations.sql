-- Cancellations sent through the public cancel page (§ 312k BGB), kept as proof of what arrived when.
-- Written only by the Edge Function cancel-contract; nobody reads them through the Data API.
create table public.cancellations (
	id uuid primary key default gen_random_uuid(),
	received_at timestamptz not null default now(),
	email text not null,
	name text,
	kind text not null check (kind in ('ordinary', 'extraordinary')),
	reason text,
	-- the end the customer asked for; null: the earliest possible
	requested_end date,
	-- what the function did: done (Stripe subscription set to end), review (handled by hand), none (no subscription found)
	outcome text not null check (outcome in ('done', 'review', 'none')),
	subscription_id text,
	ends_at timestamptz,
	mailed boolean not null default false
);

alter table public.cancellations enable row level security;
revoke all on public.cancellations from anon, authenticated;
grant all on public.cancellations to service_role;
