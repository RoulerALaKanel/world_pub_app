/*
  # Create annonces table

  Replaces the campaigns system with a simpler "annonces" system that works for ALL user roles.

  ## Overview
  Each user (influencer or merchant) can post announcements ("annonces") directly on their profile.
  These are visible on the marketplace and on public profiles.

  ## New Tables
  - `annonces`
    - `id` (uuid, primary key)
    - `user_id` (uuid, FK → profiles, cascade delete)
    - `title` (text, required)
    - `description` (text)
    - `category` (text: collaboration | sponsoring | contenu | evenement | autre)
    - `price` (integer, centimes, 0 = sur_devis)
    - `price_type` (text: fixe | a_partir_de | sur_devis)
    - `status` (text: active | paused | deleted)
    - `image_url` (text, nullable)
    - `created_at`, `updated_at` (timestamptz)

  ## Security
  - RLS enabled
  - SELECT: anyone authenticated can view active annonces; owners can view their own (any status)
  - INSERT: authenticated users can insert for their own user_id
  - UPDATE: authenticated users can update their own annonces
  - DELETE: not exposed — use status = 'deleted' instead (soft delete)

  ## Indexes
  - user_id (for profile page lookups)
  - status (for marketplace filtering)
  - created_at (for ordering)

  ## Notes
  - All monetary values in integer centimes
  - soft-delete via status = 'deleted'; never hard-delete rows
*/

CREATE TABLE IF NOT EXISTS annonces (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title       text        NOT NULL,
  description text        NOT NULL DEFAULT '',
  category    text        NOT NULL DEFAULT 'autre'
                          CHECK (category IN ('collaboration','sponsoring','contenu','evenement','autre')),
  price       integer     NOT NULL DEFAULT 0 CHECK (price >= 0),
  price_type  text        NOT NULL DEFAULT 'fixe'
                          CHECK (price_type IN ('fixe','a_partir_de','sur_devis')),
  status      text        NOT NULL DEFAULT 'active'
                          CHECK (status IN ('active','paused','deleted')),
  image_url   text        DEFAULT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS annonces_user_id_idx   ON annonces(user_id);
CREATE INDEX IF NOT EXISTS annonces_status_idx    ON annonces(status);
CREATE INDEX IF NOT EXISTS annonces_created_at_idx ON annonces(created_at DESC);

-- updated_at trigger
CREATE OR REPLACE FUNCTION update_annonces_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS annonces_updated_at ON annonces;
CREATE TRIGGER annonces_updated_at
  BEFORE UPDATE ON annonces
  FOR EACH ROW EXECUTE FUNCTION update_annonces_updated_at();

-- RLS
ALTER TABLE annonces ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Active annonces visible to authenticated users"
  ON annonces FOR SELECT
  TO authenticated
  USING (status = 'active' OR user_id = auth.uid());

CREATE POLICY "Users can insert own annonces"
  ON annonces FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own annonces"
  ON annonces FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
