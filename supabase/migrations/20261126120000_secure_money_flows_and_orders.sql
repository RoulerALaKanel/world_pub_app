/*
  # Secure money flows, order lifecycle with escrow, negotiation, reviews, withdrawals

  ## Why
  Until now the client wrote wallet balances, transactions, orders, invoices and
  boosts directly (RLS allowed it). Any signed-in user could credit their own
  wallet. Every money movement now goes through SECURITY DEFINER functions.

  ## Lockdown (RLS)
  - wallets: read-only for users (no INSERT/UPDATE policy; created by trigger)
  - transactions, orders, negotiations, purchases, featured_boosts, invoices,
    reviews, referrals: no direct INSERT/UPDATE from clients any more
  - profiles / user_personal_data: privileged columns (verification, score,
    referral, rib_verified) can only be changed server-side (trigger)

  ## Order lifecycle (orders.merchant_id = buyer, orders.influencer_id = seller)
    pending ──accept──▶ accepted ──start──▶ in_progress ──deliver──▶ delivered ──validate──▶ completed
       │                    └──────────────deliver─────────────────────▲   │
       └─cancel (buyer or seller) → full refund        delivered ──revision──▶ in_progress
  The buyer is debited at checkout; the seller's net amount sits in
  pending_balance (escrow) until the buyer validates delivery.

  ## Commission
  Taken from the seller's payout at the seller's effective rate
  (get_effective_commission_rate). The buyer pays the listed price.

  ## New RPCs (granted to authenticated)
  checkout_cart, purchase_flash_offer, update_order_status, propose_order_price,
  respond_order_offer, submit_review, activate_boost, request_withdrawal,
  generate_invoice, ensure_referral_code
  ## Server-only RPC (service_role)
  credit_wallet_deposit — called by the Stripe webhook
*/

-- ─── 0. Schema additions ─────────────────────────────────────────────────────

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS commission_rate   numeric(6,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS commission_amount integer      NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS source            text         NOT NULL DEFAULT 'cart',
  ADD COLUMN IF NOT EXISTS flash_offer_id    uuid REFERENCES flash_offers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS delivered_at      timestamptz,
  ADD COLUMN IF NOT EXISTS completed_at      timestamptz,
  ADD COLUMN IF NOT EXISTS cancelled_at      timestamptz;

-- 0.175 did not fit numeric(4,2) (stored as 0.18)
ALTER TABLE invoices ALTER COLUMN commission_rate TYPE numeric(6,4);

-- Screens filter on is_active; the column never existed
ALTER TABLE featured_boosts ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

CREATE UNIQUE INDEX IF NOT EXISTS transactions_payment_ref_uidx
  ON transactions ((metadata->>'payment_ref'))
  WHERE metadata ? 'payment_ref';

-- ─── 1. Lock down direct client writes ───────────────────────────────────────

DROP POLICY IF EXISTS "Users can update own wallet"                ON wallets;
DROP POLICY IF EXISTS "Users can insert own wallet"                ON wallets;
DROP POLICY IF EXISTS "Users can insert own transactions"          ON transactions;
DROP POLICY IF EXISTS "Merchants create orders"                    ON orders;
DROP POLICY IF EXISTS "Parties update their orders"                ON orders;
DROP POLICY IF EXISTS "Order parties insert negotiations"          ON negotiations;
DROP POLICY IF EXISTS "Buyers create purchases"                    ON purchases;
DROP POLICY IF EXISTS "Buyers and sellers update purchases"        ON purchases;
DROP POLICY IF EXISTS "Users can insert own boosts"                ON featured_boosts;
DROP POLICY IF EXISTS "Referrers can update their referral bonuses" ON referrals;
DROP POLICY IF EXISTS "Anyone can create a referral record"        ON referrals;
DROP POLICY IF EXISTS "Participants can create invoices"           ON invoices;
DROP POLICY IF EXISTS "Participants can update invoices"           ON invoices;
DROP POLICY IF EXISTS "Users can create own reviews"               ON reviews;

-- Boosts drive the public "Mis en avant" carousels: everyone may read them
DROP POLICY IF EXISTS "Authenticated users can view active boosts" ON featured_boosts;
CREATE POLICY "Authenticated users can view active boosts"
  ON featured_boosts FOR SELECT TO authenticated
  USING (ends_at > now());

-- ─── 2. Privileged columns: only server code may change them ─────────────────
-- Client requests run as role "authenticated"; SECURITY DEFINER functions and
-- the service role do not, so they are not affected.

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
  ELSE
    NEW.is_identity_verified := OLD.is_identity_verified;
    NEW.verified_badge       := OLD.verified_badge;
    NEW.verified_platform    := OLD.verified_platform;
    NEW.verified_username    := OLD.verified_username;
    NEW.verified_at          := OLD.verified_at;
    NEW.influencer_score     := OLD.influencer_score;
    NEW.referred_by          := OLD.referred_by;
    NEW.referral_code        := OLD.referral_code;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_protect_privileged ON profiles;
CREATE TRIGGER profiles_protect_privileged
  BEFORE INSERT OR UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION protect_profile_privileged_columns();

CREATE OR REPLACE FUNCTION protect_personal_data_privileged_columns()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user = 'authenticated' THEN
    NEW.rib_verified := CASE WHEN TG_OP = 'INSERT' THEN false ELSE OLD.rib_verified END;
    -- Changing the IBAN invalidates a previous verification
    IF TG_OP = 'UPDATE' AND NEW.iban IS DISTINCT FROM OLD.iban THEN
      NEW.rib_verified := false;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS personal_data_protect_privileged ON user_personal_data;
CREATE TRIGGER personal_data_protect_privileged
  BEFORE INSERT OR UPDATE ON user_personal_data
  FOR EACH ROW EXECUTE FUNCTION protect_personal_data_privileged_columns();

REVOKE EXECUTE ON FUNCTION protect_profile_privileged_columns()       FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION protect_personal_data_privileged_columns() FROM PUBLIC, anon, authenticated;

-- ─── 3. Internal helpers (not callable by clients) ───────────────────────────

CREATE OR REPLACE FUNCTION _notify(p_user uuid, p_type text, p_title text, p_body text, p_link text DEFAULT '')
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO notifications (user_id, type, title, body, link)
  VALUES (p_user, p_type, p_title, p_body, COALESCE(p_link, ''));
$$;

CREATE OR REPLACE FUNCTION _ensure_conversation(p_a uuid, p_b uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  SELECT id INTO v_id FROM conversations
   WHERE (participant_a = p_a AND participant_b = p_b)
      OR (participant_a = p_b AND participant_b = p_a)
   LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO conversations (participant_a, participant_b) VALUES (p_a, p_b) RETURNING id INTO v_id;
  END IF;
  RETURN v_id;
END;
$$;

-- Creates an order, moves the buyer's money into escrow. Caller must have
-- locked and checked the buyer's wallet.
CREATE OR REPLACE FUNCTION _create_paid_order(
  p_buyer uuid, p_seller uuid, p_items jsonb, p_price integer,
  p_note text, p_source text, p_title text, p_flash_offer_id uuid DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_rate       numeric := get_effective_commission_rate(p_seller);
  v_commission integer := ROUND(p_price * v_rate);
  v_order_id   uuid;
BEGIN
  INSERT INTO orders (merchant_id, influencer_id, items, total_price, status, message,
                      commission_rate, commission_amount, source, flash_offer_id)
  VALUES (p_buyer, p_seller, p_items, p_price, 'pending', COALESCE(p_note, ''),
          v_rate, v_commission, p_source, p_flash_offer_id)
  RETURNING id INTO v_order_id;

  UPDATE wallets SET balance = balance - p_price, updated_at = now() WHERE user_id = p_buyer;
  UPDATE wallets SET pending_balance = pending_balance + (p_price - v_commission), updated_at = now()
   WHERE user_id = p_seller;

  INSERT INTO transactions (user_id, type, direction, amount, status, order_id, description, metadata) VALUES
    (p_buyer,  'escrow_in', 'debit',  p_price, 'completed', v_order_id,
     'Paiement sous séquestre : ' || p_title, jsonb_build_object('source', p_source)),
    (p_seller, 'escrow_in', 'credit', p_price - v_commission, 'pending', v_order_id,
     'Commande reçue, en attente de validation : ' || p_title,
     jsonb_build_object('commission', v_commission, 'commission_rate', v_rate));

  PERFORM _ensure_conversation(p_buyer, p_seller);
  PERFORM _notify(p_seller, 'order', 'Nouvelle commande', p_title, '/orders');
  RETURN v_order_id;
END;
$$;

CREATE OR REPLACE FUNCTION _refund_order(p_order orders)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_net integer := p_order.total_price - p_order.commission_amount;
BEGIN
  UPDATE wallets SET balance = balance + p_order.total_price, updated_at = now() WHERE user_id = p_order.merchant_id;
  UPDATE wallets SET pending_balance = GREATEST(0, pending_balance - v_net), updated_at = now()
   WHERE user_id = p_order.influencer_id;
  INSERT INTO transactions (user_id, type, direction, amount, status, order_id, description) VALUES
    (p_order.merchant_id,   'refund',     'credit', p_order.total_price, 'completed', p_order.id, 'Remboursement de commande annulée'),
    (p_order.influencer_id, 'escrow_out', 'debit',  v_net,               'cancelled', p_order.id, 'Commande annulée');
  UPDATE transactions SET status = 'cancelled'
   WHERE order_id = p_order.id AND user_id = p_order.influencer_id AND type = 'escrow_in' AND status = 'pending';
END;
$$;

CREATE OR REPLACE FUNCTION _complete_order(p_order orders)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_net      integer := p_order.total_price - p_order.commission_amount;
  v_referral referrals%ROWTYPE;
  v_bonus    integer;
BEGIN
  UPDATE wallets
     SET pending_balance = GREATEST(0, pending_balance - v_net),
         balance         = balance + v_net,
         total_earned    = total_earned + v_net,
         updated_at      = now()
   WHERE user_id = p_order.influencer_id;
  UPDATE wallets SET total_spent = total_spent + p_order.total_price, updated_at = now()
   WHERE user_id = p_order.merchant_id;

  UPDATE transactions SET status = 'completed'
   WHERE order_id = p_order.id AND user_id = p_order.influencer_id AND type = 'escrow_in' AND status = 'pending';
  INSERT INTO transactions (user_id, type, direction, amount, status, order_id, description, metadata)
  VALUES (p_order.influencer_id, 'commission', 'debit', p_order.commission_amount, 'completed', p_order.id,
          'Frais de service World Pub', jsonb_build_object('commission_rate', p_order.commission_rate));

  -- Referral: the seller's referrer earns 10 % of the commission World Pub keeps
  SELECT * INTO v_referral FROM referrals WHERE referred_id = p_order.influencer_id AND status = 'active';
  IF FOUND THEN
    v_bonus := ROUND(p_order.commission_amount * 0.10);
    IF v_bonus > 0 THEN
      UPDATE wallets SET balance = balance + v_bonus, total_earned = total_earned + v_bonus, updated_at = now()
       WHERE user_id = v_referral.referrer_id;
      UPDATE referrals
         SET total_earned = total_earned + v_bonus, total_bonus_earned = total_bonus_earned + v_bonus
       WHERE id = v_referral.id;
      INSERT INTO transactions (user_id, type, direction, amount, status, order_id, description)
      VALUES (v_referral.referrer_id, 'referral_bonus', 'credit', v_bonus, 'completed', p_order.id,
              'Bonus parrainage : 10 % des frais de service');
    END IF;
  END IF;

  INSERT INTO collaboration_history (order_id, merchant_id, influencer_id, influencer_name, merchant_name,
                                     total_price, status, services_summary, completed_at)
  SELECT p_order.id, p_order.merchant_id, p_order.influencer_id,
         COALESCE(s.display_name, ''), COALESCE(b.display_name, ''), p_order.total_price, 'completed',
         ARRAY(SELECT COALESCE(i->>'title', '') FROM jsonb_array_elements(p_order.items) i), now()
    FROM profiles s, profiles b
   WHERE s.id = p_order.influencer_id AND b.id = p_order.merchant_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION _notify(uuid, text, text, text, text)                                  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION _ensure_conversation(uuid, uuid)                                        FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION _create_paid_order(uuid, uuid, jsonb, integer, text, text, text, uuid)  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION _refund_order(orders)                                                   FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION _complete_order(orders)                                                 FROM PUBLIC, anon, authenticated;

-- ─── 4. Checkout ─────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION checkout_cart(p_note text DEFAULT '')
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid     uuid := auth.uid();
  v_balance integer;
  v_total   integer;
  v_item    record;
  v_ids     uuid[] := '{}';
BEGIN
  IF v_uid IS NULL THEN RETURN json_build_object('success', false, 'error', 'Non authentifié'); END IF;

  SELECT balance INTO v_balance FROM wallets WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN RETURN json_build_object('success', false, 'error', 'Portefeuille introuvable'); END IF;

  SELECT COALESCE(SUM(a.price * c.quantity), 0) INTO v_total
    FROM cart_items c JOIN annonces a ON a.id = c.annonce_id
   WHERE c.buyer_id = v_uid AND a.status = 'active' AND a.user_id <> v_uid;

  IF v_total <= 0 THEN RETURN json_build_object('success', false, 'error', 'Panier vide'); END IF;
  IF v_balance < v_total THEN RETURN json_build_object('success', false, 'error', 'Solde insuffisant'); END IF;

  FOR v_item IN
    SELECT c.annonce_id, c.quantity, a.user_id AS seller_id, a.title, a.price
      FROM cart_items c JOIN annonces a ON a.id = c.annonce_id
     WHERE c.buyer_id = v_uid AND a.status = 'active' AND a.user_id <> v_uid
  LOOP
    v_ids := v_ids || _create_paid_order(
      v_uid, v_item.seller_id,
      jsonb_build_array(jsonb_build_object('annonce_id', v_item.annonce_id, 'title', v_item.title,
                                           'unit_price', v_item.price, 'quantity', v_item.quantity)),
      v_item.price * v_item.quantity, p_note, 'cart', v_item.title);
  END LOOP;

  DELETE FROM cart_items WHERE buyer_id = v_uid;
  RETURN json_build_object('success', true, 'order_ids', to_json(v_ids), 'total', v_total);
END;
$$;

CREATE OR REPLACE FUNCTION purchase_flash_offer(p_offer_id uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid     uuid := auth.uid();
  v_offer   flash_offers%ROWTYPE;
  v_balance integer;
  v_order   uuid;
BEGIN
  IF v_uid IS NULL THEN RETURN json_build_object('success', false, 'error', 'Non authentifié'); END IF;
  SELECT * INTO v_offer FROM flash_offers WHERE id = p_offer_id FOR UPDATE;
  IF NOT FOUND OR v_offer.status <> 'active' OR v_offer.valid_until < now() THEN
    RETURN json_build_object('success', false, 'error', 'Offre expirée ou déjà vendue');
  END IF;
  IF v_offer.seller_id = v_uid THEN
    RETURN json_build_object('success', false, 'error', 'Vous ne pouvez pas acheter votre propre offre');
  END IF;
  SELECT balance INTO v_balance FROM wallets WHERE user_id = v_uid FOR UPDATE;
  IF v_balance IS NULL OR v_balance < v_offer.flash_price THEN
    RETURN json_build_object('success', false, 'error', 'Solde insuffisant');
  END IF;

  v_order := _create_paid_order(
    v_uid, v_offer.seller_id,
    jsonb_build_array(jsonb_build_object('flash_offer_id', v_offer.id, 'title', v_offer.title,
                                         'unit_price', v_offer.flash_price, 'quantity', 1)),
    v_offer.flash_price, '', 'flash', v_offer.title, v_offer.id);
  UPDATE flash_offers SET status = 'sold' WHERE id = v_offer.id;
  RETURN json_build_object('success', true, 'order_id', v_order);
END;
$$;

-- ─── 5. Order lifecycle ──────────────────────────────────────────────────────
-- Keep in sync with src/lib/orders.ts (ORDER_TRANSITIONS)

CREATE OR REPLACE FUNCTION update_order_status(p_order_id uuid, p_status text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_order  orders%ROWTYPE;
  v_actor  text;
  v_ok     boolean;
  v_other  uuid;
BEGIN
  IF v_uid IS NULL THEN RETURN json_build_object('success', false, 'error', 'Non authentifié'); END IF;
  SELECT * INTO v_order FROM orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RETURN json_build_object('success', false, 'error', 'Commande introuvable'); END IF;

  IF v_order.influencer_id = v_uid THEN v_actor := 'seller'; v_other := v_order.merchant_id;
  ELSIF v_order.merchant_id = v_uid THEN v_actor := 'buyer'; v_other := v_order.influencer_id;
  ELSE RETURN json_build_object('success', false, 'error', 'Accès refusé');
  END IF;

  v_ok := (v_actor, v_order.status, p_status) IN (
    ('seller', 'pending',     'accepted'),
    ('seller', 'pending',     'cancelled'),
    ('seller', 'accepted',    'in_progress'),
    ('seller', 'accepted',    'delivered'),
    ('seller', 'in_progress', 'delivered'),
    ('buyer',  'pending',     'cancelled'),
    ('buyer',  'delivered',   'completed'),
    ('buyer',  'delivered',   'in_progress')
  );
  IF NOT v_ok THEN
    RETURN json_build_object('success', false, 'error', 'Action impossible pour cette commande');
  END IF;

  UPDATE orders SET
    status       = p_status,
    updated_at   = now(),
    delivered_at = CASE WHEN p_status = 'delivered' THEN now() ELSE delivered_at END,
    completed_at = CASE WHEN p_status = 'completed' THEN now() ELSE completed_at END,
    cancelled_at = CASE WHEN p_status = 'cancelled' THEN now() ELSE cancelled_at END
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  IF p_status = 'cancelled' THEN PERFORM _refund_order(v_order); END IF;
  IF p_status = 'completed' THEN PERFORM _complete_order(v_order); PERFORM generate_invoice(p_order_id); END IF;

  PERFORM _notify(v_other, CASE p_status WHEN 'accepted' THEN 'accepted' WHEN 'cancelled' THEN 'declined' ELSE 'order' END,
    CASE p_status
      WHEN 'accepted'    THEN 'Commande acceptée'
      WHEN 'in_progress' THEN 'Commande en cours'
      WHEN 'delivered'   THEN 'Commande livrée : à valider'
      WHEN 'completed'   THEN 'Commande validée, paiement libéré'
      WHEN 'cancelled'   THEN 'Commande annulée'
    END,
    COALESCE(v_order.items->0->>'title', 'Commande'), '/orders');

  RETURN json_build_object('success', true, 'status', p_status);
END;
$$;

-- ─── 6. Negotiation (only while the order is pending) ────────────────────────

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
  PERFORM _notify(v_other, 'offer', 'Nouvelle proposition de prix', (p_price / 100.0)::text || ' €', '/orders');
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

  v_delta     := v_neg.proposed_price - v_order.total_price;
  v_new_comm  := ROUND(v_neg.proposed_price * v_order.commission_rate);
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

  UPDATE orders SET total_price = v_neg.proposed_price, commission_amount = v_new_comm, updated_at = now()
   WHERE id = v_order.id;
  INSERT INTO negotiations (order_id, sender_id, type, proposed_price) VALUES (v_order.id, v_uid, 'accept', v_neg.proposed_price);
  PERFORM _notify(v_neg.sender_id, 'accepted', 'Proposition acceptée', (v_neg.proposed_price / 100.0)::text || ' €', '/orders');
  RETURN json_build_object('success', true, 'total_price', v_neg.proposed_price);
END;
$$;

-- ─── 7. Reviews (one per party per completed order) ──────────────────────────

CREATE OR REPLACE FUNCTION submit_review(p_order_id uuid, p_rating integer, p_comment text DEFAULT '')
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid   uuid := auth.uid();
  v_order orders%ROWTYPE;
  v_other uuid;
BEGIN
  SELECT * INTO v_order FROM orders WHERE id = p_order_id;
  IF NOT FOUND OR v_uid NOT IN (v_order.merchant_id, v_order.influencer_id) THEN
    RETURN json_build_object('success', false, 'error', 'Accès refusé');
  END IF;
  IF v_order.status <> 'completed' THEN
    RETURN json_build_object('success', false, 'error', 'Vous pourrez laisser un avis une fois la commande validée');
  END IF;
  IF p_rating NOT BETWEEN 1 AND 5 THEN
    RETURN json_build_object('success', false, 'error', 'La note doit être comprise entre 1 et 5');
  END IF;
  v_other := CASE WHEN v_uid = v_order.merchant_id THEN v_order.influencer_id ELSE v_order.merchant_id END;
  INSERT INTO reviews (reviewer_id, reviewed_id, order_id, rating, comment)
  VALUES (v_uid, v_other, p_order_id, p_rating, LEFT(COALESCE(p_comment, ''), 1000))
  ON CONFLICT (reviewer_id, reviewed_id, order_id) DO NOTHING;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Vous avez déjà laissé un avis pour cette commande');
  END IF;
  PERFORM _notify(v_other, 'recommendation', 'Nouvel avis reçu', p_rating::text || '/5', '');
  RETURN json_build_object('success', true);
END;
$$;

-- ─── 8. Boost, withdrawal, invoice, referral code ────────────────────────────

CREATE OR REPLACE FUNCTION activate_boost(p_amount integer)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid     uuid := auth.uid();
  v_balance integer;
  v_role    text;
  v_boost   featured_boosts%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN RETURN json_build_object('success', false, 'error', 'Non authentifié'); END IF;
  IF p_amount IS NULL OR p_amount < 100 THEN RETURN json_build_object('success', false, 'error', 'Montant minimum : 1 €'); END IF;
  SELECT balance INTO v_balance FROM wallets WHERE user_id = v_uid FOR UPDATE;
  IF v_balance IS NULL OR v_balance < p_amount THEN RETURN json_build_object('success', false, 'error', 'Solde insuffisant'); END IF;
  SELECT role INTO v_role FROM profiles WHERE id = v_uid;

  UPDATE wallets SET balance = balance - p_amount, total_spent = total_spent + p_amount, updated_at = now() WHERE user_id = v_uid;
  INSERT INTO featured_boosts (user_id, type, bid_amount, price_paid, is_active, starts_at, ends_at)
  VALUES (v_uid, CASE WHEN v_role = 'merchant' THEN 'campaign' ELSE 'profile' END, p_amount, p_amount, true, now(), now() + interval '24 hours')
  RETURNING * INTO v_boost;
  INSERT INTO transactions (user_id, type, direction, amount, status, description)
  VALUES (v_uid, 'payment', 'debit', p_amount, 'completed', 'Mise en avant 24 h');
  RETURN json_build_object('success', true, 'boost', row_to_json(v_boost));
END;
$$;

CREATE OR REPLACE FUNCTION request_withdrawal(p_amount integer)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid     uuid := auth.uid();
  v_balance integer;
  v_iban    text;
BEGIN
  IF v_uid IS NULL THEN RETURN json_build_object('success', false, 'error', 'Non authentifié'); END IF;
  IF p_amount IS NULL OR p_amount < 1000 THEN RETURN json_build_object('success', false, 'error', 'Retrait minimum : 10 €'); END IF;
  SELECT NULLIF(TRIM(iban), '') INTO v_iban FROM user_personal_data WHERE user_id = v_uid;
  IF v_iban IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Renseignez votre IBAN dans Données personnelles');
  END IF;
  SELECT balance INTO v_balance FROM wallets WHERE user_id = v_uid FOR UPDATE;
  IF v_balance < p_amount THEN RETURN json_build_object('success', false, 'error', 'Solde insuffisant'); END IF;

  UPDATE wallets SET balance = balance - p_amount, updated_at = now() WHERE user_id = v_uid;
  INSERT INTO transactions (user_id, type, direction, amount, status, description, metadata)
  VALUES (v_uid, 'withdrawal', 'debit', p_amount, 'pending', 'Retrait vers IBAN ••' || RIGHT(v_iban, 4),
          jsonb_build_object('iban_last4', RIGHT(v_iban, 4)));
  RETURN json_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION generate_invoice(p_order_id uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid     uuid := auth.uid();
  v_order   orders%ROWTYPE;
  v_invoice invoices%ROWTYPE;
BEGIN
  SELECT * INTO v_order FROM orders WHERE id = p_order_id;
  IF NOT FOUND OR (v_uid IS NOT NULL AND v_uid NOT IN (v_order.merchant_id, v_order.influencer_id)) THEN
    RETURN json_build_object('success', false, 'error', 'Accès refusé');
  END IF;
  IF v_order.status <> 'completed' THEN
    RETURN json_build_object('success', false, 'error', 'La facture est disponible une fois la commande validée');
  END IF;
  SELECT * INTO v_invoice FROM invoices WHERE order_id = p_order_id;
  IF NOT FOUND THEN
    INSERT INTO invoices (invoice_number, order_id, merchant_id, influencer_id, subtotal, commission_rate,
                          commission_amount, total, status, items)
    VALUES (next_invoice_number(),  -- already formatted as INV-YYYY-000001
            v_order.id, v_order.merchant_id, v_order.influencer_id, v_order.total_price, v_order.commission_rate,
            v_order.commission_amount, v_order.total_price - v_order.commission_amount, 'issued', v_order.items)
    RETURNING * INTO v_invoice;
  END IF;
  RETURN json_build_object('success', true, 'invoice', row_to_json(v_invoice));
END;
$$;

CREATE OR REPLACE FUNCTION ensure_referral_code()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_code text;
BEGIN
  SELECT referral_code INTO v_code FROM profiles WHERE id = auth.uid();
  IF v_code IS NULL THEN
    v_code := UPPER(SUBSTRING(REPLACE(gen_random_uuid()::text, '-', ''), 1, 8));
    UPDATE profiles SET referral_code = v_code WHERE id = auth.uid();
  END IF;
  RETURN v_code;
END;
$$;

-- ─── 9. Deposits: called only by the Stripe webhook (service role) ───────────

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
  PERFORM _notify(p_user_id, 'order', 'Portefeuille crédité', (p_amount / 100.0)::text || ' €', '/wallet');
  RETURN json_build_object('success', true);
END;
$$;

-- ─── 10. Grants ──────────────────────────────────────────────────────────────

REVOKE EXECUTE ON FUNCTION credit_wallet_deposit(uuid, integer, text) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION credit_wallet_deposit(uuid, integer, text) TO service_role;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'checkout_cart(text)', 'purchase_flash_offer(uuid)', 'update_order_status(uuid, text)',
    'propose_order_price(uuid, integer, text)', 'respond_order_offer(uuid, boolean)',
    'submit_review(uuid, integer, text)', 'activate_boost(integer)', 'request_withdrawal(integer)',
    'generate_invoice(uuid)', 'ensure_referral_code()'
  ] LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;
