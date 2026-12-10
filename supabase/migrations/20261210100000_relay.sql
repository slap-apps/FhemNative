-- FhemNative Plus: remote access through the relay (apps/relay) and push notifications.
-- A FHEM instance belongs to one user; its relay module (98_FhemNativeRelay.pm) proves itself with a secret only its
-- SHA-256 is kept of. The secret is never sent here by the app: the module claims a single-use pairing code (made by
-- the relay-pair function) and registers its secret's hash with it. The relay reads and writes with the secret key;
-- users see and rename or delete their own instances, and manage their own push subscriptions.

create table public.relay_instances (
	-- server-made ('fn' + 20 random characters), in the module's define
	id text primary key check (id ~ '^[A-Za-z0-9_-]{8,64}$'),
	owner uuid not null references auth.users (id) on delete cascade,
	name text not null default 'FHEM' check (char_length(name) between 1 and 60),
	-- hex SHA-256 of the module's secret, set when it claims a pairing code
	secret_hash text,
	created_at timestamptz not null default now(),
	paired_at timestamptz
);
create index relay_instances_owner on public.relay_instances (owner);

create table public.relay_pairings (
	-- hex SHA-256 of the single-use code
	code_hash text primary key,
	instance_id text not null references public.relay_instances (id) on delete cascade,
	expires_at timestamptz not null,
	claimed_at timestamptz,
	-- the secret that claimed it: the same claim once more succeeds (the module may not have seen the answer)
	secret_hash text
);
create index relay_pairings_instance on public.relay_pairings (instance_id);

create table public.push_subscriptions (
	id uuid primary key default gen_random_uuid(),
	owner uuid not null references auth.users (id) on delete cascade,
	-- the browser's push service URL and keys (PushSubscription.toJSON())
	endpoint text not null unique check (endpoint ~ '^https://'),
	p256dh text not null,
	auth text not null,
	created_at timestamptz not null default now()
);
create index push_subscriptions_owner on public.push_subscriptions (owner);

alter table public.relay_instances enable row level security;
alter table public.relay_pairings enable row level security;
alter table public.push_subscriptions enable row level security;

create policy "own instances" on public.relay_instances
	for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "own push subscriptions" on public.push_subscriptions
	for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

-- users: their instances without the secret's hash (rename, delete; new ones come from relay-pair), their push
-- subscriptions; pairings not at all
revoke all on public.relay_instances, public.relay_pairings, public.push_subscriptions from anon, authenticated;
grant select (id, name, created_at, paired_at), update (name), delete on public.relay_instances to authenticated;
grant select, insert, delete on public.push_subscriptions to authenticated;
grant all on public.relay_instances, public.relay_pairings, public.push_subscriptions to service_role;

-- Whether a user has FhemNative Plus now: a subscription of plan 'plus' that still runs, as the app counts it
-- (useEntitlement: active, trialing, past_due while Stripe retries, or cancelled to the period's end).
create function public.has_plus(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
	select exists (
		select 1 from public.subscriptions s
		where s.user_id = p_user and s.plan = 'plus' and s.current_period_end > now()
			and (s.status in ('active', 'trialing', 'past_due') or (s.status = 'canceled' and s.cancel_at_period_end))
	);
$$;

-- A module claims a pairing code: the code must belong to the instance, be unspent and unexpired, and is spent at once
-- (two claims at the same time: one wins, the row lock decides). The same claim once more, with the same secret,
-- succeeds. The instance's secret hash becomes the claimer's. Returns the owner, or null.
create function public.relay_claim(p_instance text, p_code_hash text, p_secret_hash text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
	v_owner uuid;
begin
	update public.relay_pairings p set claimed_at = now(), secret_hash = p_secret_hash
		where p.code_hash = p_code_hash and p.instance_id = p_instance and p.claimed_at is null and p.expires_at > now();
	if not found then
		perform 1 from public.relay_pairings p
			where p.code_hash = p_code_hash and p.instance_id = p_instance and p.secret_hash = p_secret_hash
				and p.claimed_at > now() - interval '1 day';
		if not found then
			return null;
		end if;
	end if;
	update public.relay_instances i set secret_hash = p_secret_hash, paired_at = now()
		where i.id = p_instance returning i.owner into v_owner;
	return v_owner;
end;
$$;

revoke execute on function public.has_plus(uuid), public.relay_claim(text, text, text) from public, anon, authenticated;
grant execute on function public.has_plus(uuid), public.relay_claim(text, text, text) to service_role;
