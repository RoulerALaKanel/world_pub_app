ALTER TABLE featured_boosts
  ADD COLUMN IF NOT EXISTS pack_id text DEFAULT NULL;
