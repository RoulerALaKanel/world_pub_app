/*
  # Add Extended Profile Fields

  ## Summary
  Adds richer profile fields needed for the Instagram-style profile screen and
  edit-profile screen: cover photo, website link, social handle columns,
  availability toggle, price range, delivery days, highlights JSON array,
  and privacy toggles.

  ## New columns on `profiles`
  - `cover_url` (text) — URL of the cover/banner photo
  - `website_url` (text) — personal/brand website link
  - `location_display` (text) — human-readable location string
  - `languages` (text[]) — array of spoken languages
  - `price_min` (integer) — minimum price in euros for influencers
  - `price_max` (integer) — maximum price in euros for influencers
  - `delivery_days` (text) — e.g. '1 jour', '3 jours', '1 semaine'
  - `is_available` (boolean) — availability for collaborations, default true
  - `profile_public` (boolean) — public profile toggle, default true
  - `show_location` (boolean) — show location publicly, default true
  - `show_prices` (boolean) — show prices publicly (influencer), default true
  - `highlights` (jsonb) — array of {id, uri, type, thumbnail, label} objects
  - `instagram_handle` (text)
  - `tiktok_handle` (text)
  - `youtube_handle` (text)
  - `twitch_handle` (text)
  - `snapchat_handle` (text)
  - `kick_handle` (text)
  - `username` (text) — @username for the platform

  ## Security
  - RLS already enabled on profiles; existing policies cover these new columns
*/

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='cover_url') THEN
    ALTER TABLE profiles ADD COLUMN cover_url text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='website_url') THEN
    ALTER TABLE profiles ADD COLUMN website_url text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='location_display') THEN
    ALTER TABLE profiles ADD COLUMN location_display text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='languages') THEN
    ALTER TABLE profiles ADD COLUMN languages text[] DEFAULT '{}';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='price_min') THEN
    ALTER TABLE profiles ADD COLUMN price_min integer DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='price_max') THEN
    ALTER TABLE profiles ADD COLUMN price_max integer DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='delivery_days') THEN
    ALTER TABLE profiles ADD COLUMN delivery_days text DEFAULT '3 jours';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='is_available') THEN
    ALTER TABLE profiles ADD COLUMN is_available boolean DEFAULT true;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='profile_public') THEN
    ALTER TABLE profiles ADD COLUMN profile_public boolean DEFAULT true;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='show_location') THEN
    ALTER TABLE profiles ADD COLUMN show_location boolean DEFAULT true;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='show_prices') THEN
    ALTER TABLE profiles ADD COLUMN show_prices boolean DEFAULT true;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='highlights') THEN
    ALTER TABLE profiles ADD COLUMN highlights jsonb DEFAULT '[]';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='instagram_handle') THEN
    ALTER TABLE profiles ADD COLUMN instagram_handle text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='tiktok_handle') THEN
    ALTER TABLE profiles ADD COLUMN tiktok_handle text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='youtube_handle') THEN
    ALTER TABLE profiles ADD COLUMN youtube_handle text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='twitch_handle') THEN
    ALTER TABLE profiles ADD COLUMN twitch_handle text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='snapchat_handle') THEN
    ALTER TABLE profiles ADD COLUMN snapchat_handle text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='kick_handle') THEN
    ALTER TABLE profiles ADD COLUMN kick_handle text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='profiles' AND column_name='username') THEN
    ALTER TABLE profiles ADD COLUMN username text;
  END IF;
END $$;
