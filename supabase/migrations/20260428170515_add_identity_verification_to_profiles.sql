/*
  # Add Identity Verification to Profiles

  ## Summary
  Adds social identity verification fields to the profiles table, allowing influencers
  to verify their identity by connecting a social media account during onboarding.

  ## Changes to `profiles` table
  - `is_identity_verified` (boolean, default false) — whether the account has completed social verification
  - `verified_platform` (text, nullable) — which platform was used for verification (instagram/tiktok/youtube/twitch/snapchat)
  - `verified_username` (text, nullable) — the username recovered from the OAuth flow
  - `verified_at` (timestamptz, nullable) — when verification was completed

  ## Security
  - RLS already enabled on profiles table
  - Existing policies remain unchanged
  - Users can update their own verification fields (covered by existing update policy)
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'is_identity_verified'
  ) THEN
    ALTER TABLE profiles ADD COLUMN is_identity_verified boolean DEFAULT false;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'verified_platform'
  ) THEN
    ALTER TABLE profiles ADD COLUMN verified_platform text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'verified_username'
  ) THEN
    ALTER TABLE profiles ADD COLUMN verified_username text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'verified_at'
  ) THEN
    ALTER TABLE profiles ADD COLUMN verified_at timestamptz;
  END IF;
END $$;
