-- After FhemNative Plus: an instance that hasn't been connected to the relay for 12 months goes once its owner has no
-- Plus, and the owner's push subscriptions once no instance is left (privacy policy and AGB on slap-apps.de). Without
-- Plus a module can't connect, so its last connection is at the latest when Plus ended; the subscription's end can't
-- tell, since a switch to Supporter keeps the same Stripe subscription with another plan. Daily, by pg_cron.
create function public.relay_cleanup() returns void
language sql security definer set search_path = '' as $$
	delete from public.relay_instances i
		where not public.has_plus(i.owner)
			and coalesce(i.last_seen_at, i.paired_at, i.created_at) < now() - interval '12 months';
	delete from public.push_subscriptions s
		where not public.has_plus(s.owner)
			and not exists (select 1 from public.relay_instances i where i.owner = s.owner);
$$;
revoke execute on function public.relay_cleanup() from public, anon, authenticated;

select cron.schedule('relay-cleanup', '30 3 * * *', $$ select public.relay_cleanup() $$);
