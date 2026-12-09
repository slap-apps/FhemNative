-- Cancellations are kept three years from the end of the year they arrived (regular limitation period, as the
-- privacy policy on slap-apps.de says), then deleted by a monthly pg_cron job.
create extension if not exists pg_cron with schema pg_catalog;

-- e.g. in 2026 this deletes everything received before 2023-01-01, so 2022's cancellations go in January 2026
select cron.schedule(
	'delete-old-cancellations',
	'0 3 1 * *',
	$$ delete from public.cancellations where received_at < date_trunc('year', now()) - interval '3 years' $$
);
