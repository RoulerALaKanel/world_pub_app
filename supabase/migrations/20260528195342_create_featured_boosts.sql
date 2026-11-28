/*
  # Create featured_boosts table

  ## Summary
  Adds a table to track profile and campaign boost purchases ("mise en avant").
  Users can pay 100€ from their wallet to boost their profile or a campaign for 7 days.

  ## New Tables
  - `featured_boosts`
    - `id` (uuid, PK)
    - `user_id` (uuid, FK → profiles)
    - `type` (text) — 'profile' | 'campaign'
    - `campaign_id` (uuid, nullable FK → campaigns)
    - `price_paid` (integer, centimes) — default 10000 (100€)
    - `starts_at` (timestamptz) — defaults to now()
    - `ends_at` (timestamptz) — defaults to now() + 7 days
    - `created_at` (timestamptz)

  Note: is_active is computed client-side from ends_at (now() BETWEEN starts_at AND ends_at).
  This avoids the Postgres immutability restriction on GENERATED ALWAYS columns that reference now().

  ## Security
  - RLS enabled
  - SELECT: authenticated users can view their own boosts
  - INSERT: authenticated users can insert their own boosts

  ## Indexes
  - `featured_boosts_user_id_idx` on user_id
  - `featured_boosts_ends_at_idx` on ends_at (to filter active boosts efficiently)
*/

CREATE TABLE IF NOT EXISTS featured_boosts (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type        text NOT NULL CHECK (type IN ('profile', 'campaign')),
  campaign_id uuid REFERENCES campaigns(id) ON DELETE CASCADE,
  price_paid  integer NOT NULL DEFAULT 10000,
  starts_at   timestamptz NOT NULL DEFAULT now(),
  ends_at     timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  created_at  timestamptz DEFAULT now()
);

ALTER TABLE featured_boosts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own boosts"
  ON featured_boosts FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own boosts"
  ON featured_boosts FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS featured_boosts_user_id_idx ON featured_boosts(user_id);
CREATE INDEX IF NOT EXISTS featured_boosts_ends_at_idx ON featured_boosts(ends_at);
