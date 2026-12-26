-- Amounts in notifications were written as « 8.0000000000000000 € »: format them like the app (« 8,00 € »).
-- The functions below are copied from their latest definition; only the amount formatting changes.

CREATE OR REPLACE FUNCTION _euros(p_cents numeric)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT replace(to_char(p_cents / 100.0, 'FM999999999990.00'), '.', ',') || ' €';
$$;
REVOKE EXECUTE ON FUNCTION _euros(numeric) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION propose_order_price(p_order_id uuid, p_price integer, p_message text DEFAULT '')
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid   uuid := auth.uid();
  v_order orders%ROWTYPE;
  v_other uuid;
  v_type  text;
BEGIN
  SELECT * INTO v_order FROM orders WHERE id = p_order_id;
  IF NOT FOUND OR v_uid NOT IN (v_order.merchant_id, v_order.influencer_id) THEN
    RETURN json_build_object('success', false, 'error', 'Accès refusé');
  END IF;
  IF v_order.status <> 'pending' THEN
    RETURN json_build_object('success', false, 'error', 'Le prix ne se négocie que tant que la commande est en attente');
  END IF;
  IF p_price IS NULL OR p_price < 100 THEN
    RETURN json_build_object('success', false, 'error', 'Prix minimum : 1 €');
  END IF;
  v_other := CASE WHEN v_uid = v_order.merchant_id THEN v_order.influencer_id ELSE v_order.merchant_id END;
  v_type  := CASE WHEN EXISTS (SELECT 1 FROM negotiations WHERE order_id = p_order_id AND type IN ('offer', 'counter_offer'))
                  THEN 'counter_offer' ELSE 'offer' END;
  INSERT INTO negotiations (order_id, sender_id, type, proposed_price, message)
  VALUES (p_order_id, v_uid, v_type, p_price, COALESCE(p_message, ''));
  PERFORM _notify(v_other, 'offer', 'Nouvelle proposition de prix', _euros(p_price), '/orders');
  RETURN json_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION respond_order_offer(p_negotiation_id uuid, p_accept boolean)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid        uuid := auth.uid();
  v_neg        negotiations%ROWTYPE;
  v_order      orders%ROWTYPE;
  v_delta      integer;
  v_new_comm   integer;
  v_new_fee    integer;
  v_net_delta  integer;
  v_balance    integer;
BEGIN
  SELECT * INTO v_neg FROM negotiations WHERE id = p_negotiation_id;
  IF NOT FOUND OR v_neg.type NOT IN ('offer', 'counter_offer') THEN
    RETURN json_build_object('success', false, 'error', 'Proposition introuvable');
  END IF;
  SELECT * INTO v_order FROM orders WHERE id = v_neg.order_id FOR UPDATE;
  IF v_uid NOT IN (v_order.merchant_id, v_order.influencer_id) OR v_uid = v_neg.sender_id THEN
    RETURN json_build_object('success', false, 'error', 'Seule l''autre partie peut répondre');
  END IF;
  IF v_order.status <> 'pending' THEN
    RETURN json_build_object('success', false, 'error', 'La commande n''est plus en attente');
  END IF;
  IF EXISTS (SELECT 1 FROM negotiations WHERE order_id = v_order.id AND created_at > v_neg.created_at) THEN
    RETURN json_build_object('success', false, 'error', 'Une proposition plus récente existe');
  END IF;

  IF NOT p_accept THEN
    INSERT INTO negotiations (order_id, sender_id, type, proposed_price) VALUES (v_order.id, v_uid, 'decline', v_neg.proposed_price);
    PERFORM _notify(v_neg.sender_id, 'declined', 'Proposition refusée', '', '/orders');
    RETURN json_build_object('success', true);
  END IF;

  v_new_comm  := ROUND(v_neg.proposed_price * v_order.commission_rate);
  v_new_fee   := ROUND(v_neg.proposed_price * v_order.buyer_fee_rate);
  v_delta     := (v_neg.proposed_price + v_new_fee) - (v_order.total_price + v_order.buyer_fee_amount);
  v_net_delta := (v_neg.proposed_price - v_new_comm) - (v_order.total_price - v_order.commission_amount);

  IF v_delta > 0 THEN
    SELECT balance INTO v_balance FROM wallets WHERE user_id = v_order.merchant_id FOR UPDATE;
    IF v_balance < v_delta THEN
      RETURN json_build_object('success', false, 'error', 'Solde de l''acheteur insuffisant pour ce prix');
    END IF;
  END IF;

  UPDATE wallets SET balance = balance - v_delta, updated_at = now() WHERE user_id = v_order.merchant_id;
  UPDATE wallets SET pending_balance = GREATEST(0, pending_balance + v_net_delta), updated_at = now()
   WHERE user_id = v_order.influencer_id;
  UPDATE transactions SET amount = amount + v_net_delta
   WHERE order_id = v_order.id AND user_id = v_order.influencer_id AND type = 'escrow_in' AND status = 'pending';
  IF v_delta <> 0 THEN
    INSERT INTO transactions (user_id, type, direction, amount, status, order_id, description)
    VALUES (v_order.merchant_id, CASE WHEN v_delta > 0 THEN 'escrow_in' ELSE 'refund' END,
            CASE WHEN v_delta > 0 THEN 'debit' ELSE 'credit' END, ABS(v_delta), 'completed', v_order.id,
            'Ajustement après négociation');
  END IF;

  UPDATE orders SET total_price = v_neg.proposed_price, commission_amount = v_new_comm,
                    buyer_fee_amount = v_new_fee, updated_at = now()
   WHERE id = v_order.id;
  INSERT INTO negotiations (order_id, sender_id, type, proposed_price) VALUES (v_order.id, v_uid, 'accept', v_neg.proposed_price);
  PERFORM _notify(v_neg.sender_id, 'accepted', 'Proposition acceptée', _euros(v_neg.proposed_price), '/orders');
  RETURN json_build_object('success', true, 'total_price', v_neg.proposed_price);
END;
$$;

CREATE OR REPLACE FUNCTION credit_wallet_deposit(p_user_id uuid, p_amount integer, p_payment_ref text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN RETURN json_build_object('success', false, 'error', 'invalid amount'); END IF;
  -- Idempotent: Stripe may deliver the same event several times
  IF EXISTS (SELECT 1 FROM transactions WHERE metadata->>'payment_ref' = p_payment_ref) THEN
    RETURN json_build_object('success', true, 'duplicate', true);
  END IF;
  UPDATE wallets SET balance = balance + p_amount, updated_at = now() WHERE user_id = p_user_id;
  IF NOT FOUND THEN RETURN json_build_object('success', false, 'error', 'wallet not found'); END IF;
  INSERT INTO transactions (user_id, type, direction, amount, status, description, metadata)
  VALUES (p_user_id, 'deposit', 'credit', p_amount, 'completed', 'Crédit du portefeuille par carte',
          jsonb_build_object('payment_ref', p_payment_ref));
  PERFORM _notify(p_user_id, 'order', 'Portefeuille crédité', _euros(p_amount), '/wallet');
  RETURN json_build_object('success', true);
END;
$$;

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
                  'Le virement de ' || _euros(v_tx.amount) || ' a été envoyé sur votre compte.', '/transactions');
  RETURN json_build_object('success', true);
END;
$$;

-- Notifications already stored
UPDATE notifications
   SET body = regexp_replace(body, '(\d+)\.(\d{2})\d* €', '\1,\2 €')
 WHERE body ~ '\d+\.\d{3,} €';
