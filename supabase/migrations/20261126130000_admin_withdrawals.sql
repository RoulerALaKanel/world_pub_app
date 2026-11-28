/*
  # Manual processing of withdrawals by administrators

  - profiles.is_admin (protected: clients can never set it; grant it from the
    SQL editor / service role: UPDATE profiles SET is_admin = true WHERE id = '…')
  - Admin-only RPCs:
      admin_list_withdrawals(p_status)          pending | completed | cancelled | all
      complete_withdrawal(p_transaction_id, p_reference)
      reject_withdrawal(p_transaction_id, p_reason)   → refunds the wallet
      set_rib_verified(p_user_id, p_verified)
  - Flow: the user requests a withdrawal (request_withdrawal debits the wallet,
    transaction 'withdrawal' / 'pending'); an admin makes the bank transfer
    from the company account, then marks it paid — or rejects it (refund).
*/

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;

-- Same protection as the verification columns (see 20261126120000)
CREATE OR REPLACE FUNCTION protect_profile_privileged_columns()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user <> 'authenticated' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.is_identity_verified := false;
    NEW.verified_badge       := false;
    NEW.verified_platform    := NULL;
    NEW.verified_username    := NULL;
    NEW.verified_at          := NULL;
    NEW.influencer_score     := 0;
    NEW.referred_by          := NULL;
    NEW.referral_code        := UPPER(SUBSTRING(REPLACE(gen_random_uuid()::text, '-', ''), 1, 8));
    NEW.is_admin             := false;
  ELSE
    NEW.is_identity_verified := OLD.is_identity_verified;
    NEW.verified_badge       := OLD.verified_badge;
    NEW.verified_platform    := OLD.verified_platform;
    NEW.verified_username    := OLD.verified_username;
    NEW.verified_at          := OLD.verified_at;
    NEW.influencer_score     := OLD.influencer_score;
    NEW.referred_by          := OLD.referred_by;
    NEW.referral_code        := OLD.referral_code;
    NEW.is_admin             := OLD.is_admin;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT is_admin FROM profiles WHERE id = auth.uid()), false);
$$;

-- ─── List ────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION admin_list_withdrawals(p_status text DEFAULT 'pending')
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_admin() THEN RETURN json_build_object('success', false, 'error', 'Accès réservé aux administrateurs'); END IF;
  RETURN json_build_object('success', true, 'withdrawals', COALESCE((
    SELECT json_agg(row_to_json(w) ORDER BY w.created_at DESC)
    FROM (
      SELECT t.id, t.user_id, t.amount, t.status, t.description, t.metadata, t.created_at,
             p.display_name, p.role,
             d.first_name, d.last_name, d.account_holder, d.iban, d.bic, d.bank_name,
             d.email_contact, COALESCE(d.rib_verified, false) AS rib_verified,
             w.balance AS current_balance
        FROM transactions t
        JOIN profiles p ON p.id = t.user_id
        LEFT JOIN user_personal_data d ON d.user_id = t.user_id
        LEFT JOIN wallets w ON w.user_id = t.user_id
       WHERE t.type = 'withdrawal'
         AND (p_status = 'all' OR t.status = p_status)
       LIMIT 200
    ) w
  ), '[]'::json));
END;
$$;

-- ─── Mark as paid ────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION complete_withdrawal(p_transaction_id uuid, p_reference text DEFAULT '')
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tx transactions%ROWTYPE;
BEGIN
  IF NOT is_admin() THEN RETURN json_build_object('success', false, 'error', 'Accès réservé aux administrateurs'); END IF;
  SELECT * INTO v_tx FROM transactions WHERE id = p_transaction_id AND type = 'withdrawal' FOR UPDATE;
  IF NOT FOUND THEN RETURN json_build_object('success', false, 'error', 'Retrait introuvable'); END IF;
  IF v_tx.status <> 'pending' THEN RETURN json_build_object('success', false, 'error', 'Ce retrait a déjà été traité'); END IF;

  UPDATE transactions
     SET status = 'completed',
         metadata = metadata || jsonb_build_object('paid_at', now(), 'paid_by', auth.uid(),
                                                   'bank_reference', COALESCE(NULLIF(TRIM(p_reference), ''), NULL))
   WHERE id = p_transaction_id;
  PERFORM _notify(v_tx.user_id, 'order', 'Retrait effectué',
                  'Le virement de ' || (v_tx.amount / 100.0)::text || ' € a été envoyé sur votre compte.', '/transactions');
  RETURN json_build_object('success', true);
END;
$$;

-- ─── Reject (refund) ─────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION reject_withdrawal(p_transaction_id uuid, p_reason text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tx transactions%ROWTYPE;
BEGIN
  IF NOT is_admin() THEN RETURN json_build_object('success', false, 'error', 'Accès réservé aux administrateurs'); END IF;
  IF p_reason IS NULL OR TRIM(p_reason) = '' THEN
    RETURN json_build_object('success', false, 'error', 'Indiquez le motif du refus');
  END IF;
  SELECT * INTO v_tx FROM transactions WHERE id = p_transaction_id AND type = 'withdrawal' FOR UPDATE;
  IF NOT FOUND THEN RETURN json_build_object('success', false, 'error', 'Retrait introuvable'); END IF;
  IF v_tx.status <> 'pending' THEN RETURN json_build_object('success', false, 'error', 'Ce retrait a déjà été traité'); END IF;

  UPDATE transactions
     SET status = 'cancelled',
         metadata = metadata || jsonb_build_object('rejected_at', now(), 'rejected_by', auth.uid(), 'reason', TRIM(p_reason))
   WHERE id = p_transaction_id;
  UPDATE wallets SET balance = balance + v_tx.amount, updated_at = now() WHERE user_id = v_tx.user_id;
  INSERT INTO transactions (user_id, type, direction, amount, status, description, metadata)
  VALUES (v_tx.user_id, 'refund', 'credit', v_tx.amount, 'completed', 'Retrait refusé : montant recrédité',
          jsonb_build_object('withdrawal_id', v_tx.id, 'reason', TRIM(p_reason)));
  PERFORM _notify(v_tx.user_id, 'declined', 'Retrait refusé',
                  TRIM(p_reason) || ' — le montant a été recrédité sur votre portefeuille.', '/wallet');
  RETURN json_build_object('success', true);
END;
$$;

-- ─── IBAN verification ───────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION set_rib_verified(p_user_id uuid, p_verified boolean)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_admin() THEN RETURN json_build_object('success', false, 'error', 'Accès réservé aux administrateurs'); END IF;
  UPDATE user_personal_data SET rib_verified = p_verified, updated_at = now() WHERE user_id = p_user_id;
  IF NOT FOUND THEN RETURN json_build_object('success', false, 'error', 'Aucune coordonnée bancaire pour cet utilisateur'); END IF;
  RETURN json_build_object('success', true);
END;
$$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'is_admin()', 'admin_list_withdrawals(text)', 'complete_withdrawal(uuid, text)',
    'reject_withdrawal(uuid, text)', 'set_rib_verified(uuid, boolean)'
  ] LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;
