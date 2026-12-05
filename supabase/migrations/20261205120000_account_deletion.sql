/*
  # Account deletion (GDPR erasure)

  Rows are anonymised, never hard deleted: profiles cascade to orders, transactions
  and invoices, which belong to the other party too and must be kept 10 years.
  - delete_account(p_user_id, p_forfeit_balance): service role only, called by the
    `delete-account` edge function, which then soft-deletes the auth user
  - Refused while an order or a withdrawal is open, or while the wallet holds money.
    A balance below the 10 € withdrawal minimum can be waived explicitly
  - Invoices get a snapshot of both parties, and the identity is archived in
    deleted_accounts (no policy: service role / SQL editor only)
  - No new order can involve a deleted account
*/

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS merchant_snapshot jsonb;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS influencer_snapshot jsonb;

CREATE TABLE IF NOT EXISTS deleted_accounts (
  user_id          uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  identity         jsonb NOT NULL,
  forfeited_amount integer NOT NULL DEFAULT 0,
  deleted_at       timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE deleted_accounts ENABLE ROW LEVEL SECURITY;

-- A session opened before the deletion must not write the profile back
CREATE OR REPLACE FUNCTION protect_deleted_profile()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user = 'authenticated' THEN
    IF TG_OP = 'INSERT' THEN
      NEW.deleted_at := NULL;
    ELSIF OLD.deleted_at IS NOT NULL THEN
      RAISE EXCEPTION 'account deleted';
    ELSE
      NEW.deleted_at := NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS profiles_protect_deleted ON profiles;
CREATE TRIGGER profiles_protect_deleted
  BEFORE INSERT OR UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION protect_deleted_profile();

CREATE OR REPLACE FUNCTION refuse_order_with_deleted_account()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- The wallet locks serialise with a delete_account() running at the same time
  PERFORM 1 FROM wallets WHERE user_id IN (NEW.merchant_id, NEW.influencer_id) ORDER BY user_id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM profiles WHERE id IN (NEW.merchant_id, NEW.influencer_id) AND deleted_at IS NOT NULL) THEN
    RAISE EXCEPTION 'account deleted';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS orders_refuse_deleted_account ON orders;
CREATE TRIGGER orders_refuse_deleted_account
  BEFORE INSERT ON orders
  FOR EACH ROW EXECUTE FUNCTION refuse_order_with_deleted_account();

CREATE OR REPLACE FUNCTION delete_account(p_user_id uuid, p_forfeit_balance boolean DEFAULT false)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_profile profiles%ROWTYPE;
  v_wallet  wallets%ROWTYPE;
  v_party   jsonb;
  v_order   uuid;
BEGIN
  SELECT * INTO v_wallet FROM wallets WHERE user_id = p_user_id FOR UPDATE;
  SELECT * INTO v_profile FROM profiles WHERE id = p_user_id FOR UPDATE;
  -- No profile yet, or already anonymised (retry after a failed auth deletion)
  IF v_profile.id IS NULL OR v_profile.deleted_at IS NOT NULL THEN
    RETURN json_build_object('success', true);
  END IF;

  IF EXISTS (SELECT 1 FROM orders WHERE p_user_id IN (merchant_id, influencer_id)
                AND status NOT IN ('completed', 'cancelled')) THEN
    RETURN json_build_object('success', false, 'error', 'Terminez ou annulez vos commandes en cours avant de supprimer votre compte');
  END IF;
  IF EXISTS (SELECT 1 FROM transactions WHERE user_id = p_user_id AND type = 'withdrawal' AND status = 'pending') THEN
    RETURN json_build_object('success', false, 'error', 'Un retrait est en cours de traitement : attendez le virement avant de supprimer votre compte');
  END IF;
  IF COALESCE(v_wallet.pending_balance, 0) > 0 THEN
    RETURN json_build_object('success', false, 'error', 'Des fonds sont encore en attente sur votre portefeuille');
  END IF;
  IF COALESCE(v_wallet.balance, 0) >= 1000 THEN
    RETURN json_build_object('success', false, 'error', 'Retirez le solde de votre portefeuille avant de supprimer votre compte');
  END IF;
  IF COALESCE(v_wallet.balance, 0) > 0 AND NOT p_forfeit_balance THEN
    RETURN json_build_object('success', false, 'error', 'Confirmez l''abandon du solde restant pour supprimer votre compte',
                             'forfeit_required', v_wallet.balance);
  END IF;

  -- Invoices: issue the missing ones, then freeze the names they were issued to
  FOR v_order IN SELECT id FROM orders WHERE p_user_id IN (merchant_id, influencer_id) AND status = 'completed' LOOP
    PERFORM generate_invoice(v_order);
  END LOOP;
  v_party := jsonb_build_object('display_name', v_profile.display_name, 'location', v_profile.location);
  UPDATE invoices SET merchant_snapshot = v_party WHERE merchant_id = p_user_id;
  UPDATE invoices SET influencer_snapshot = v_party WHERE influencer_id = p_user_id;

  INSERT INTO deleted_accounts (user_id, identity, forfeited_amount)
  VALUES (p_user_id,
          v_party || jsonb_build_object(
            'email', (SELECT email FROM auth.users WHERE id = p_user_id),
            'siret', v_profile.siret,
            'personal_data', (SELECT to_jsonb(d) FROM user_personal_data d WHERE d.user_id = p_user_id)),
          COALESCE(v_wallet.balance, 0));

  UPDATE wallets SET balance = 0, active_pack_id = NULL, pack_expires_at = NULL, pack_auto_renew = false,
                     updated_at = now()
   WHERE user_id = p_user_id;
  UPDATE referrals SET status = 'inactive' WHERE referrer_id = p_user_id OR referred_id = p_user_id;

  -- Private data
  DELETE FROM user_personal_data     WHERE user_id = p_user_id;
  DELETE FROM identity_verifications WHERE user_id = p_user_id;
  DELETE FROM ai_sessions            WHERE user_id = p_user_id;
  DELETE FROM notifications          WHERE user_id = p_user_id;
  DELETE FROM app_logs               WHERE user_id = p_user_id;
  DELETE FROM flash_offer_saves      WHERE user_id = p_user_id;
  DELETE FROM cart_items             WHERE buyer_id = p_user_id OR seller_id = p_user_id;
  -- Public offers
  DELETE FROM influencer_services    WHERE influencer_id = p_user_id;
  DELETE FROM service_packs          WHERE influencer_id = p_user_id;
  DELETE FROM flash_offers           WHERE seller_id = p_user_id;
  DELETE FROM campaigns              WHERE merchant_id = p_user_id;
  -- Purchases reference annonces: blank them instead of deleting
  UPDATE annonces SET status = 'deleted', title = 'Annonce supprimée', description = '', image_url = NULL,
                      updated_at = now()
   WHERE user_id = p_user_id;

  UPDATE profiles SET
    display_name = 'Compte supprimé', username = NULL, bio = '', avatar_url = '', cover_url = NULL,
    website_url = NULL, location = '', location_display = NULL, languages = '{}', niche = '',
    category = NULL, objectives = '{}', highlights = '[]', social_links = '{}', social_stats = '{}',
    instagram_handle = NULL, tiktok_handle = NULL, youtube_handle = NULL, twitch_handle = NULL,
    snapchat_handle = NULL, kick_handle = NULL, platforms_connected = '{}', account_type = NULL, siret = NULL,
    followers_count = 0, total_followers = 0, total_avg_views = 0, avg_engagement_rate = 0,
    influencer_score = 0, influencer_category = NULL,
    is_identity_verified = false, verified_badge = false, verified_platform = NULL, verified_username = NULL,
    verified_at = NULL, referral_code = NULL, is_admin = false, is_available = false, profile_public = false,
    onboarding_completed = false, deleted_at = now(), updated_at = now()
  WHERE id = p_user_id;

  RETURN json_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION delete_account(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION delete_account(uuid, boolean) TO service_role;
