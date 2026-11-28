/*
  # Add account_type and siret columns to profiles

  ## Changes
  - `account_type` (text): 'individual' or 'professional', only set for merchants
  - `siret` (text): 14-digit company ID, only set when account_type = 'professional'

  ## Notes
  - These fields are internal/admin only — never exposed on public profiles
  - Constraint ensures only valid values are stored for account_type
*/

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS account_type text CHECK (account_type IN ('individual', 'professional')),
  ADD COLUMN IF NOT EXISTS siret text;
