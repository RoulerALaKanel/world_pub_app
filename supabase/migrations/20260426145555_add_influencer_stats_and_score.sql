/*
  # Add influencer stats, score, and categorization

  ## Overview
  Adds social network statistics, a global influencer score, and automatic
  categorization (micro / macro / mega) to the profiles table.

  ## Changes to profiles

  ### New columns
  - `social_stats` (jsonb): Per-platform stats imported/entered manually.
    Shape: { instagram: { followers, likes, views, engagement_rate }, tiktok: {...}, ... }
  - `total_followers` (integer): Sum of followers across all connected platforms.
  - `total_avg_views` (integer): Average views per post across platforms.
  - `avg_engagement_rate` (numeric): Weighted engagement rate across platforms.
  - `influencer_score` (integer 0-100): Computed global score.
  - `influencer_category` (text): 'nano' | 'micro' | 'macro' | 'mega' | null
  - `platforms_connected` (text[]): List of platforms with entered stats.
  - `stats_last_updated` (timestamptz): When stats were last updated.

  ## Notes
  - No data is lost; these are additive columns with safe defaults.
  - RLS is already enabled on profiles; no changes needed.
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'social_stats'
  ) THEN
    ALTER TABLE profiles ADD COLUMN social_stats jsonb DEFAULT '{}';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'total_followers'
  ) THEN
    ALTER TABLE profiles ADD COLUMN total_followers integer DEFAULT 0;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'total_avg_views'
  ) THEN
    ALTER TABLE profiles ADD COLUMN total_avg_views integer DEFAULT 0;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'avg_engagement_rate'
  ) THEN
    ALTER TABLE profiles ADD COLUMN avg_engagement_rate numeric(5,2) DEFAULT 0;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'influencer_score'
  ) THEN
    ALTER TABLE profiles ADD COLUMN influencer_score integer DEFAULT 0;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'influencer_category'
  ) THEN
    ALTER TABLE profiles ADD COLUMN influencer_category text DEFAULT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'platforms_connected'
  ) THEN
    ALTER TABLE profiles ADD COLUMN platforms_connected text[] DEFAULT '{}';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'stats_last_updated'
  ) THEN
    ALTER TABLE profiles ADD COLUMN stats_last_updated timestamptz DEFAULT NULL;
  END IF;
END $$;
