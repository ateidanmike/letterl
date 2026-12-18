-- Runs the invoicing-cron edge function every day at 05:00 UTC (08:00 in Nairobi).
-- It creates the day's recurring invoices and sends automatic payment reminders.
--
-- The function only runs when the request carries the shared secret. Before this
-- job can do anything, store the same random value in two places:
--   1. Edge function secret:  supabase secrets set INVOICING_CRON_SECRET=<value>
--   2. Vault (SQL editor):    select vault.create_secret('<value>', 'invoicing_cron_secret');
-- Until both are set the daily call is refused and nothing is sent.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.unschedule('zuridoc-invoicing-daily')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'zuridoc-invoicing-daily');

SELECT cron.schedule(
  'zuridoc-invoicing-daily',
  '0 5 * * *',
  $$
  SELECT net.http_post(
    url := 'https://nvwqrvrmisrtmlptluds.supabase.co/functions/v1/invoicing-cron',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', coalesce(
        (SELECT decrypted_secret FROM vault.decrypted_secrets
          WHERE name = 'invoicing_cron_secret' LIMIT 1),
        ''
      )
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
