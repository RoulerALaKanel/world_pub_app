/*
  # Commission System — Packs & Rate Update

  ## Changes

  ### 1. Commission rates updated
  The platform base commission rates change:
  - Standard  : 20 % → 30 %
  - Exclusive : 10 % → 15 %
  Existing invoices are NOT back-dated (historical rates stay as recorded).

  ### 2. New column: wallets.active_pack_id
  Stores which commission reduction pack (1–4) the user has purchased.
  NULL = no pack active.

  ### 3. New table: commission_packs
  Reference table for the 4 purchasable packs.
  Data is insert-once and treated as immutable config.

  | id | label          | price_euros | discount | display_discount |
  |----|----------------|-------------|----------|------------------|
  |  1 | Pack Starter   | 250         | 0.025    | -2.5%            |
  |  2 | Pack Essentiel | 500         | 0.050    | -5%              |
  |  3 | Pack Business  | 1000        | 0.100    | -10%             |
  |  4 | Pack Premium   | 1500        | 0.150    | -15%             |

  ### 4. Security
  - RLS enabled on commission_packs (public read, no user writes)
  - wallets.active_pack_id is set only by the app via authenticated RPC

  ### 5. New function: get_effective_commission_rate(user_id uuid)
  Server-side function that returns the exact commission rate for any user.
  Used by invoice generation to prevent client-side tampering.
*/

-- ── 1. Commission packs reference table ──────────────────────────────────────

CREATE TABLE IF NOT EXISTS commission_packs (
  id               int         PRIMARY KEY,
  label            text        NOT NULL,
  price_euros      int         NOT NULL CHECK (price_euros > 0),
  discount         numeric(5,4) NOT NULL CHECK (discount >= 0 AND discount < 1),
  display_discount text        NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE commission_packs ENABLE ROW LEVEL SECURITY;

-- Everyone can read the pack catalog (it's public product info)
CREATE POLICY "Anyone can view commission packs"
  ON commission_packs FOR SELECT
  TO authenticated
  USING (true);

-- Seed the 4 packs (idempotent)
INSERT INTO commission_packs (id, label, price_euros, discount, display_discount) VALUES
  (1, 'Pack Starter',    250,  0.0250, '-2,5 %'),
  (2, 'Pack Essentiel',  500,  0.0500, '-5 %'  ),
  (3, 'Pack Business',  1000,  0.1000, '-10 %' ),
  (4, 'Pack Premium',   1500,  0.1500, '-15 %' )
ON CONFLICT (id) DO UPDATE
  SET label            = EXCLUDED.label,
      price_euros      = EXCLUDED.price_euros,
      discount         = EXCLUDED.discount,
      display_discount = EXCLUDED.display_discount;

-- ── 2. Add active_pack_id to wallets ─────────────────────────────────────────

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'wallets' AND column_name = 'active_pack_id'
  ) THEN
    ALTER TABLE wallets
      ADD COLUMN active_pack_id int REFERENCES commission_packs(id) ON DELETE SET NULL;
  END IF;
END $$;

-- ── 3. Server-side commission rate function ───────────────────────────────────

CREATE OR REPLACE FUNCTION get_effective_commission_rate(p_user_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_is_exclusive   bool    := false;
  v_pack_discount  numeric := 0;
  v_base_rate      numeric;
  v_final_rate     numeric;
BEGIN
  SELECT w.is_exclusive,
         COALESCE(cp.discount, 0)
    INTO v_is_exclusive, v_pack_discount
    FROM wallets w
    LEFT JOIN commission_packs cp ON cp.id = w.active_pack_id
   WHERE w.user_id = p_user_id;

  -- Base rate: 15% exclusive, 30% standard
  v_base_rate  := CASE WHEN v_is_exclusive THEN 0.15 ELSE 0.30 END;
  v_final_rate := GREATEST(0, v_base_rate - v_pack_discount);

  RETURN v_final_rate;
END;
$$;

-- ── 4. activate_commission_pack(pack_id) — authenticated users only ───────────

CREATE OR REPLACE FUNCTION activate_commission_pack(p_pack_id int)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_pack          commission_packs%ROWTYPE;
  v_wallet_id     uuid;
  v_balance_cents bigint;
  v_price_cents   bigint;
BEGIN
  -- Validate pack exists
  SELECT * INTO v_pack FROM commission_packs WHERE id = p_pack_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Pack introuvable');
  END IF;

  v_price_cents := v_pack.price_euros * 100;

  -- Get caller's wallet
  SELECT id, balance INTO v_wallet_id, v_balance_cents
    FROM wallets WHERE user_id = auth.uid();

  IF v_wallet_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Portefeuille introuvable');
  END IF;

  IF v_balance_cents < v_price_cents THEN
    RETURN jsonb_build_object('success', false, 'error', 'Solde insuffisant');
  END IF;

  -- Debit wallet and activate pack atomically
  UPDATE wallets
     SET balance        = balance - v_price_cents,
         active_pack_id = p_pack_id,
         updated_at     = now()
   WHERE id = v_wallet_id;

  -- Record transaction
  INSERT INTO transactions (user_id, type, direction, amount, status, description, metadata)
  VALUES (
    auth.uid(),
    'payment',
    'debit',
    v_price_cents,
    'completed',
    'Achat ' || v_pack.label,
    jsonb_build_object('pack_id', p_pack_id, 'pack_label', v_pack.label)
  );

  RETURN jsonb_build_object(
    'success',    true,
    'pack_id',    p_pack_id,
    'pack_label', v_pack.label,
    'new_rate',   get_effective_commission_rate(auth.uid())
  );
END;
$$;
