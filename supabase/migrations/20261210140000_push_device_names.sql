-- Push to chosen devices: each subscription (a browser on a device) gets a name the user recognises ("iPhone",
-- "Mac · Chrome"), so a push rule can name its recipients by the subscription's id; the user renames their own.
alter table public.push_subscriptions add column name text not null default '' check (char_length(name) <= 60);
grant update (name) on public.push_subscriptions to authenticated;
