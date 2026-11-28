-- Add referral columns to profiles
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS referral_code text UNIQUE DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS referred_by uuid REFERENCES profiles(id) DEFAULT NULL;

-- Generate unique codes for existing profiles
UPDATE profiles
SET referral_code = UPPER(SUBSTRING(REPLACE(gen_random_uuid()::text, '-', ''), 1, 8))
WHERE referral_code IS NULL;

-- Add status and total_earned to existing referrals table if missing
ALTER TABLE referrals
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  ADD COLUMN IF NOT EXISTS total_earned integer NOT NULL DEFAULT 0;

-- Index
CREATE INDEX IF NOT EXISTS profiles_referral_code_idx ON profiles(referral_code);

-- RPC: apply referral code at registration
CREATE OR REPLACE FUNCTION apply_referral_code(code text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  referrer profiles%ROWTYPE;
BEGIN
  SELECT * INTO referrer FROM profiles WHERE referral_code = UPPER(code);
  IF NOT FOUND THEN RETURN false; END IF;
  IF referrer.id = auth.uid() THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM referrals WHERE referred_id = auth.uid()) THEN RETURN false; END IF;

  UPDATE profiles SET referred_by = referrer.id WHERE id = auth.uid();

  INSERT INTO referrals (referrer_id, referred_id, bonus_rate)
  VALUES (referrer.id, auth.uid(), 0.10);

  RETURN true;
END;
$$;

-- RPC: increment wallet balance
CREATE OR REPLACE FUNCTION increment_wallet(p_user_id uuid, p_amount integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  UPDATE wallets SET balance = balance + p_amount WHERE user_id = p_user_id;
END;
$$;
