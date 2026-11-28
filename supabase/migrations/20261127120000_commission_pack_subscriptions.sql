/*
  # Commission packs become monthly subscriptions

  Before: activate_commission_pack debited the pack price once and the discount
  applied forever. Now each pack is a monthly subscription paid from the wallet
  (same price, per month: 250 / 500 / 1 000 / 1 500 €).

  - wallets.pack_expires_at   end of the paid period (discount applies until then)
  - wallets.pack_auto_renew   renew at expiry (false once the user cancels)
  - activate_commission_pack(p_pack_id)
      · no pack, expired pack or another pack → debits one month, period starts now
        (switching packs is not prorated)
      · same pack still active → only resumes auto-renewal, no debit
  - cancel_commission_pack()  stops renewal; the discount stays until pack_expires_at
  - get_effective_commission_rate ignores an expired pack
  - renew_commission_packs()  (service_role / pg_cron) debits the next month, or
    ends the subscription and notifies the user when the balance is too low.
    Scheduled hourly when pg_cron is installed; otherwise schedule it yourself.

  Existing one-shot packs are honoured for one more month from this migration.
*/

ALTER TABLE wallets
  ADD COLUMN IF NOT EXISTS pack_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS pack_auto_renew boolean NOT NULL DEFAULT false;

UPDATE wallets
   SET pack_expires_at = now() + interval '1 month',
       pack_auto_renew = true
 WHERE active_pack_id IS NOT NULL AND pack_expires_at IS NULL;

-- ─── Effective rate: an expired pack gives no discount ─────────────────────────

CREATE OR REPLACE FUNCTION get_effective_commission_rate(p_user_id uuid)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_wallet   wallets%ROWTYPE;
  v_discount numeric := 0;
  v_base     numeric;
BEGIN
  SELECT * INTO v_wallet FROM wallets WHERE user_id = p_user_id;
  IF NOT FOUND THEN
    RETURN 0.175;
  END IF;

  v_base := CASE WHEN v_wallet.is_exclusive THEN 0.0875 ELSE 0.175 END;

  IF v_wallet.active_pack_id IS NOT NULL AND v_wallet.pack_expires_at > now() THEN
    SELECT COALESCE(discount, 0) INTO v_discount FROM commission_packs WHERE id = v_wallet.active_pack_id;
  END IF;

  RETURN GREATEST(0, v_base - COALESCE(v_discount, 0));
END;
$$;

-- ─── Subscribe / switch / resume ───────────────────────────────────────────────

DROP FUNCTION IF EXISTS activate_commission_pack(integer);

CREATE FUNCTION activate_commission_pack(p_pack_id integer)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid     uuid := auth.uid();
  v_wallet  wallets%ROWTYPE;
  v_pack    commission_packs%ROWTYPE;
  v_cost    integer;
  v_expires timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Non authentifié');
  END IF;

  SELECT * INTO v_wallet FROM wallets WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Portefeuille introuvable');
  END IF;

  SELECT * INTO v_pack FROM commission_packs WHERE id = p_pack_id;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Pack introuvable');
  END IF;

  -- Same pack, period still running: resume renewal without charging again
  IF v_wallet.active_pack_id = p_pack_id AND v_wallet.pack_expires_at > now() THEN
    UPDATE wallets SET pack_auto_renew = true, updated_at = now() WHERE user_id = v_uid;
    RETURN json_build_object('success', true, 'pack_id', p_pack_id, 'resumed', true,
      'expires_at', v_wallet.pack_expires_at,
      'new_rate', get_effective_commission_rate(v_uid));
  END IF;

  v_cost := v_pack.price_euros * 100;
  IF v_wallet.balance < v_cost THEN
    RETURN json_build_object('success', false, 'error', 'Solde insuffisant');
  END IF;

  v_expires := now() + interval '1 month';
  UPDATE wallets
     SET balance         = balance - v_cost,
         total_spent     = total_spent + v_cost,
         active_pack_id  = p_pack_id,
         pack_expires_at = v_expires,
         pack_auto_renew = true,
         updated_at      = now()
   WHERE user_id = v_uid;

  INSERT INTO transactions (user_id, type, direction, amount, status, description, metadata)
  VALUES (v_uid, 'commission', 'debit', v_cost, 'completed',
          'Abonnement ' || v_pack.label || ' (1 mois)',
          jsonb_build_object('pack_id', p_pack_id, 'period_end', v_expires));

  RETURN json_build_object('success', true, 'pack_id', p_pack_id, 'resumed', false,
    'expires_at', v_expires,
    'new_rate', get_effective_commission_rate(v_uid));
END;
$$;

-- ─── Cancel: no renewal, discount kept until the end of the paid month ─────────

CREATE OR REPLACE FUNCTION cancel_commission_pack()
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_wallet wallets%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Non authentifié');
  END IF;
  SELECT * INTO v_wallet FROM wallets WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND OR v_wallet.active_pack_id IS NULL OR v_wallet.pack_expires_at <= now() THEN
    RETURN json_build_object('success', false, 'error', 'Aucun abonnement actif');
  END IF;
  UPDATE wallets SET pack_auto_renew = false, updated_at = now() WHERE user_id = v_uid;
  RETURN json_build_object('success', true, 'expires_at', v_wallet.pack_expires_at);
END;
$$;

-- ─── Monthly renewal (service_role / pg_cron) ──────────────────────────────────

CREATE OR REPLACE FUNCTION renew_commission_packs()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_wallet  wallets%ROWTYPE;
  v_pack    commission_packs%ROWTYPE;
  v_cost    integer;
  v_expires timestamptz;
  v_renewed integer := 0;
BEGIN
  FOR v_wallet IN
    SELECT * FROM wallets
     WHERE active_pack_id IS NOT NULL AND pack_expires_at <= now()
     FOR UPDATE SKIP LOCKED
  LOOP
    SELECT * INTO v_pack FROM commission_packs WHERE id = v_wallet.active_pack_id;
    v_cost := COALESCE(v_pack.price_euros, 0) * 100;

    IF NOT v_wallet.pack_auto_renew OR v_pack.id IS NULL THEN
      UPDATE wallets SET active_pack_id = NULL, pack_expires_at = NULL, pack_auto_renew = false, updated_at = now()
       WHERE user_id = v_wallet.user_id;
      PERFORM _notify(v_wallet.user_id, 'declined', 'Abonnement terminé',
        'Votre pack de réduction des frais a pris fin.', '/wallet');

    ELSIF v_wallet.balance < v_cost THEN
      UPDATE wallets SET active_pack_id = NULL, pack_expires_at = NULL, pack_auto_renew = false, updated_at = now()
       WHERE user_id = v_wallet.user_id;
      PERFORM _notify(v_wallet.user_id, 'declined', 'Abonnement non renouvelé',
        'Solde insuffisant pour renouveler ' || v_pack.label || '. Rechargez votre portefeuille puis réactivez-le.', '/wallet');

    ELSE
      -- Contiguous periods; if renewal ran very late, restart from now
      v_expires := GREATEST(v_wallet.pack_expires_at, now() - interval '1 day') + interval '1 month';
      UPDATE wallets
         SET balance = balance - v_cost, total_spent = total_spent + v_cost,
             pack_expires_at = v_expires, updated_at = now()
       WHERE user_id = v_wallet.user_id;
      INSERT INTO transactions (user_id, type, direction, amount, status, description, metadata)
      VALUES (v_wallet.user_id, 'commission', 'debit', v_cost, 'completed',
              'Renouvellement ' || v_pack.label || ' (1 mois)',
              jsonb_build_object('pack_id', v_pack.id, 'period_end', v_expires));
      v_renewed := v_renewed + 1;
    END IF;
  END LOOP;
  RETURN v_renewed;
END;
$$;

REVOKE EXECUTE ON FUNCTION activate_commission_pack(integer) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION activate_commission_pack(integer) TO authenticated;
REVOKE EXECUTE ON FUNCTION cancel_commission_pack()          FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION cancel_commission_pack()          TO authenticated;
REVOKE EXECUTE ON FUNCTION renew_commission_packs()          FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION renew_commission_packs()          TO service_role;

-- Hourly renewal when pg_cron is available (Dashboard > Database > Extensions)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('renew-commission-packs', '0 * * * *', 'SELECT public.renew_commission_packs()');
  ELSE
    RAISE NOTICE 'pg_cron absent: schedule SELECT renew_commission_packs() yourself';
  END IF;
END $$;
