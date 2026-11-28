-- Add bid_amount to featured_boosts for auction system
ALTER TABLE featured_boosts
  ADD COLUMN IF NOT EXISTS bid_amount integer NOT NULL DEFAULT 100;

-- Performance indexes
CREATE INDEX IF NOT EXISTS featured_boosts_ends_at_idx ON featured_boosts(ends_at);
CREATE INDEX IF NOT EXISTS featured_boosts_bid_idx ON featured_boosts(bid_amount DESC);
