/*
  # Monitoring & Logging Schema

  ## Purpose
  Stores client-side structured logs (errors, warnings, events) for real-time
  monitoring and post-mortem debugging. Enables detection of recurring errors
  across many concurrent users without requiring a third-party APM tool.

  ## New Tables
  - `app_logs`
    - `id`        : uuid primary key
    - `level`     : log level (debug | info | warn | error)
    - `event`     : short event name / identifier
    - `meta`      : arbitrary JSONB payload (stack trace, context, etc.)
    - `platform`  : ios | android | web
    - `user_id`   : nullable FK to auth.users (anon logs allowed)
    - `timestamp` : ISO timestamp sent by client
    - `created_at`: server-side insert time

  ## Security
  - RLS enabled
  - Authenticated users can INSERT their own logs
  - No SELECT policy for regular users (logs readable only via service role / Supabase dashboard)

  ## Performance
  - Index on (level, created_at) for fast error dashboards
  - Index on (user_id, created_at) for per-user debugging
  - Automatic cleanup: rows older than 30 days are deleted by a scheduled function
    (set up via pg_cron or Supabase Edge Functions separately)
*/

CREATE TABLE IF NOT EXISTS app_logs (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  level       text        NOT NULL CHECK (level IN ('debug', 'info', 'warn', 'error')),
  event       text        NOT NULL,
  meta        jsonb,
  platform    text        NOT NULL DEFAULT 'unknown',
  user_id     uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  timestamp   timestamptz NOT NULL DEFAULT now(),
  created_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE app_logs ENABLE ROW LEVEL SECURITY;

-- Authenticated users can insert their own logs
CREATE POLICY "Authenticated users can insert logs"
  ON app_logs FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id OR user_id IS NULL);

-- Indexes for monitoring dashboards
CREATE INDEX IF NOT EXISTS app_logs_level_created_at ON app_logs (level, created_at DESC);
CREATE INDEX IF NOT EXISTS app_logs_user_id_created_at ON app_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS app_logs_event_idx ON app_logs (event);
