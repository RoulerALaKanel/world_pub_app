/*
  # Schedule commission pack renewals (pg_cron)

  Migration 20261127120000 only schedules renew_commission_packs() when pg_cron is
  already installed. It is not on new projects: without this job, a pack is never
  debited for the following month and simply expires at pack_expires_at.

  Enables pg_cron and schedules the renewal every hour (idempotent: the job is
  replaced if it already exists).
*/

CREATE EXTENSION IF NOT EXISTS pg_cron;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'renew-commission-packs') THEN
    PERFORM cron.unschedule('renew-commission-packs');
  END IF;
  PERFORM cron.schedule('renew-commission-packs', '0 * * * *', 'SELECT public.renew_commission_packs()');
END $$;
