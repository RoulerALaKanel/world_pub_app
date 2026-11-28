/*
  # Create user_personal_data table

  ## Summary
  Adds a secure table to store sensitive personal and banking information for each user.
  This data is used exclusively for billing and payout purposes and is never shared with third parties.

  ## New Tables
  - `user_personal_data`
    - `id` (uuid, PK)
    - `user_id` (uuid, unique FK → profiles) — one row per user
    - Identity: `first_name`, `last_name`, `email_contact`
    - Address: `address_line1`, `address_line2`, `postal_code`, `city`, `country`
    - Banking: `iban`, `bic`, `bank_name`, `account_holder`
    - `rib_verified` (boolean) — set by admin after verification
    - `created_at`, `updated_at`

  ## Security
  - RLS enabled — strictly user-scoped
  - SELECT: only the owner can read their own row
  - INSERT: only the owner can insert their own row
  - UPDATE: only the owner can update their own row
  - No DELETE policy — data is retained for accounting compliance

  ## Automation
  - `updated_at` is automatically refreshed via the existing `update_updated_at` trigger function
*/

CREATE TABLE IF NOT EXISTS user_personal_data (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,

  first_name      text NOT NULL DEFAULT '',
  last_name       text NOT NULL DEFAULT '',
  email_contact   text NOT NULL DEFAULT '',

  address_line1   text NOT NULL DEFAULT '',
  address_line2   text NOT NULL DEFAULT '',
  postal_code     text NOT NULL DEFAULT '',
  city            text NOT NULL DEFAULT '',
  country         text NOT NULL DEFAULT 'France',

  iban            text NOT NULL DEFAULT '',
  bic             text NOT NULL DEFAULT '',
  bank_name       text NOT NULL DEFAULT '',
  account_holder  text NOT NULL DEFAULT '',

  rib_verified    boolean NOT NULL DEFAULT false,
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now()
);

ALTER TABLE user_personal_data ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own personal data"
  ON user_personal_data FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own personal data"
  ON user_personal_data FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own personal data"
  ON user_personal_data FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS user_personal_data_user_id_idx ON user_personal_data(user_id);

CREATE TRIGGER user_personal_data_updated_at
  BEFORE UPDATE ON user_personal_data
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
