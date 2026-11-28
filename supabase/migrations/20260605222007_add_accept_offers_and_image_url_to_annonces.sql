ALTER TABLE annonces
  ADD COLUMN IF NOT EXISTS accept_offers boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS image_url text DEFAULT NULL;
