-- When an instance's relay module was last connected (the relay sets it on connect and every hour while connected), so
-- a user sees which of their instances are still in use and can delete one whose FHEM is gone.
alter table public.relay_instances add column last_seen_at timestamptz;
grant select (last_seen_at) on public.relay_instances to authenticated;
