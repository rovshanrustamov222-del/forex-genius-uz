-- Runs razgon-alert Edge Function every 1 minute (VIP-ONLY v2, duplicate-safe)
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.unschedule('razgon-alert-every-minute')
WHERE EXISTS (
  SELECT 1 FROM cron.job WHERE jobname = 'razgon-alert-every-minute'
);

SELECT cron.schedule(
  'razgon-alert-every-minute',
  '* * * * *',
  $$
  SELECT net.http_post(
    url := 'https://ytnkqvbvcedmfoiqlchg.supabase.co/functions/v1/razgon-alert',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key', true)
    ),
    body := '{"auto": true}'::jsonb
  );
  $$
);
