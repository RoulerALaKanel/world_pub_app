/*
  # New fee grid: 10 % on the seller + 10 % on the buyer

  Before: 17,5 % taken from the seller's payout (8,75 % exclusive), the buyer
  paid the listed price.
  Now:
  - Seller commission: 10 % (5 % exclusive), taken from the payout as before,
    reduced by the pack subscription:
      Starter −1,5 pt · Essentiel −3 pts · Business −6 pts · Premium −8,5 pts
  - Buyer service fee: 10 % ADDED to the listed price at checkout
    (orders.buyer_fee_rate / buyer_fee_amount, frozen on the order)
  - Cancelled order: the buyer gets the price back plus HALF of the buyer fee;
    World Pub keeps the other half.
  - Negotiated price: the buyer fee follows the new price.

  Orders created before this migration keep buyer_fee_amount = 0.
  Mirrors: src/lib/commission.ts, local-db/rpcs.mjs.
*/

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS buyer_fee_rate   numeric(6,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS buyer_fee_amount integer      NOT NULL DEFAULT 0;

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS buyer_fee_amount integer NOT NULL DEFAULT 0;

UPDATE commission_packs SET discount = 0.015, display_discount = '-1,5 %' WHERE id = 1;
UPDATE commission_packs SET discount = 0.03,  display_discount = '-3 %'   WHERE id = 2;
UPDATE commission_packs SET discount = 0.06,  display_discount = '-6 %'   WHERE id = 3;
UPDATE commission_packs SET discount = 0.085, display_discount = '-8,5 %' WHERE id = 4;

-- ─── Rates ───────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION buyer_fee_rate()
RETURNS numeric LANGUAGE sql IMMUTABLE AS $$ SELECT 0.10::numeric $$;

CREATE OR REPLACE FUNCTION get_effective_commission_rate(p_user_id uuid)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_wallet   wallets%ROWTYPE;
  v_discount numeric := 0;
  v_base     numeric;
BEGIN
  SELECT * INTO v_wallet FROM wallets WHERE user_id = p_user_id;
  IF NOT FOUND THEN
    RETURN 0.10;
  END IF;

  v_base := CASE WHEN v_wallet.is_exclusive THEN 0.05 ELSE 0.10 END;

  IF v_wallet.active_pack_id IS NOT NULL AND v_wallet.pack_expires_at > now() THEN
    SELECT COALESCE(discount, 0) INTO v_discount FROM commission_packs WHERE id = v_wallet.active_pack_id;
  END IF;

  RETURN GREATEST(0, v_base - COALESCE(v_discount, 0));
END;
$$;

-- ─── Order creation: buyer pays price + 10 % ─────────────────────────────────

CREATE OR REPLACE FUNCTION _create_paid_order(
  p_buyer uuid, p_seller uuid, p_items jsonb, p_price integer,
  p_note text, p_source text, p_title text, p_flash_offer_id uuid DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_rate       numeric := get_effective_commission_rate(p_seller);
  v_commission integer := ROUND(p_price * v_rate);
  v_fee_rate   numeric := buyer_fee_rate();
  v_fee        integer := ROUND(p_price * buyer_fee_rate());
  v_order_id   uuid;
BEGIN
  INSERT INTO orders (merchant_id, influencer_id, items, total_price, status, message,
                      commission_rate, commission_amount, buyer_fee_rate, buyer_fee_amount,
                      source, flash_offer_id)
  VALUES (p_buyer, p_seller, p_items, p_price, 'pending', COALESCE(p_note, ''),
          v_rate, v_commission, v_fee_rate, v_fee, p_source, p_flash_offer_id)
  RETURNING id INTO v_order_id;

  UPDATE wallets SET balance = balance - (p_price + v_fee), updated_at = now() WHERE user_id = p_buyer;
  UPDATE wallets SET pending_balance = pending_balance + (p_price - v_commission), updated_at = now()
   WHERE user_id = p_seller;

  INSERT INTO transactions (user_id, type, direction, amount, status, order_id, description, metadata) VALUES
    (p_buyer,  'escrow_in', 'debit',  p_price + v_fee, 'completed', v_order_id,
     'Paiement sous séquestre : ' || p_title,
     jsonb_build_object('source', p_source, 'price', p_price, 'buyer_fee', v_fee, 'buyer_fee_rate', v_fee_rate)),
    (p_seller, 'escrow_in', 'credit', p_price - v_commission, 'pending', v_order_id,
     'Commande reçue, en attente de validation : ' || p_title,
     jsonb_build_object('commission', v_commission, 'commission_rate', v_rate));

  PERFORM _ensure_conversation(p_buyer, p_seller);
  PERFORM _notify(p_seller, 'order', 'Nouvelle commande', p_title, '/orders');
  RETURN v_order_id;
END;
$$;

-- ─── Cancellation: price + half the buyer fee back ───────────────────────────

CREATE OR REPLACE FUNCTION _refund_order(p_order orders)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_net        integer := p_order.total_price - p_order.commission_amount;
  v_fee_kept   integer := p_order.buyer_fee_amount / 2;   -- integer division: World Pub keeps the lower half
  v_refund     integer := p_order.total_price + p_order.buyer_fee_amount - (p_order.buyer_fee_amount / 2);
BEGIN
  UPDATE wallets SET balance = balance + v_refund, updated_at = now() WHERE user_id = p_order.merchant_id;
  UPDATE wallets SET pending_balance = GREATEST(0, pending_balance - v_net), updated_at = now()
   WHERE user_id = p_order.influencer_id;
  INSERT INTO transactions (user_id, type, direction, amount, status, order_id, description, metadata) VALUES
    (p_order.merchant_id,   'refund',     'credit', v_refund, 'completed', p_order.id,
     CASE WHEN v_fee_kept > 0 THEN 'Remboursement de commande annulée (50 % des frais de service conservés)'
          ELSE 'Remboursement de commande annulée' END,
     jsonb_build_object('buyer_fee_kept', v_fee_kept)),
    (p_order.influencer_id, 'escrow_out', 'debit',  v_net,    'cancelled', p_order.id, 'Commande annulée', '{}'::jsonb);
  UPDATE transactions SET status = 'cancelled'
   WHERE order_id = p_order.id AND user_id = p_order.influencer_id AND type = 'escrow_in' AND status = 'pending';
END;
$$;

-- ─── Completion: the buyer's spend includes the fee ──────────────────────────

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
  UPDATE wallets SET total_spent = total_spent + p_order.total_price + p_order.buyer_fee_amount, updated_at = now()
   WHERE user_id = p_order.merchant_id;

  UPDATE transactions SET status = 'completed'
   WHERE order_id = p_order.id AND user_id = p_order.influencer_id AND type = 'escrow_in' AND status = 'pending';
  INSERT INTO transactions (user_id, type, direction, amount, status, order_id, description, metadata)
  VALUES (p_order.influencer_id, 'commission', 'debit', p_order.commission_amount, 'completed', p_order.id,
          'Frais de service World Pub', jsonb_build_object('commission_rate', p_order.commission_rate));

  -- Referral: the seller's referrer earns 10 % of the seller commission World Pub keeps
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

-- ─── Checkout: the balance must cover price + fee ────────────────────────────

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

  -- One order per line, the fee is rounded per order exactly like _create_paid_order
  SELECT COALESCE(SUM(a.price * c.quantity + ROUND(a.price * c.quantity * buyer_fee_rate())), 0) INTO v_total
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
  IF v_balance IS NULL OR v_balance < v_offer.flash_price + ROUND(v_offer.flash_price * buyer_fee_rate()) THEN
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

-- ─── Negotiation: the buyer fee follows the new price ────────────────────────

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
  PERFORM _notify(v_neg.sender_id, 'accepted', 'Proposition acceptée', (v_neg.proposed_price / 100.0)::text || ' €', '/orders');
  RETURN json_build_object('success', true, 'total_price', v_neg.proposed_price);
END;
$$;

-- ─── Invoice: also shows the buyer fee ───────────────────────────────────────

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
                          commission_amount, buyer_fee_amount, total, status, items)
    VALUES (next_invoice_number(),
            v_order.id, v_order.merchant_id, v_order.influencer_id, v_order.total_price, v_order.commission_rate,
            v_order.commission_amount, v_order.buyer_fee_amount, v_order.total_price - v_order.commission_amount,
            'issued', v_order.items)
    RETURNING * INTO v_invoice;
  END IF;
  RETURN json_build_object('success', true, 'invoice', row_to_json(v_invoice));
END;
$$;

REVOKE EXECUTE ON FUNCTION _create_paid_order(uuid, uuid, jsonb, integer, text, text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION _refund_order(orders)                                                  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION _complete_order(orders)                                                FROM PUBLIC, anon, authenticated;
