-- Every signed-in user can read every column of `profiles`, so the SIRET was visible to all.
-- It moves to `profile_private`, readable only by its owner (and the service role / SQL editor).
-- Screens keep writing `profiles.siret`: a trigger stores it aside and leaves the column empty,
-- so installed apps need no update.

CREATE TABLE IF NOT EXISTS profile_private (
  user_id    uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  siret      text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE profile_private ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON profile_private FROM anon;

DROP POLICY IF EXISTS "Users can view their own private data" ON profile_private;
CREATE POLICY "Users can view their own private data" ON profile_private
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

INSERT INTO profile_private (user_id, siret)
  SELECT id, siret FROM profiles WHERE COALESCE(siret, '') <> ''
  ON CONFLICT (user_id) DO UPDATE SET siret = excluded.siret;
UPDATE profiles SET siret = NULL WHERE siret IS NOT NULL;

CREATE OR REPLACE FUNCTION store_profile_siret() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() = NEW.id THEN
    IF NEW.siret IS NOT NULL THEN
      INSERT INTO profile_private (user_id, siret) VALUES (NEW.id, NEW.siret)
        ON CONFLICT (user_id) DO UPDATE SET siret = excluded.siret, updated_at = now();
    ELSIF TG_OP = 'UPDATE' THEN
      -- Only a real change of account type forgets it: an upsert must not
      IF NEW.account_type IS DISTINCT FROM OLD.account_type AND NEW.account_type IS DISTINCT FROM 'professional' THEN
        DELETE FROM profile_private WHERE user_id = NEW.id;
      END IF;
    END IF;
  END IF;
  NEW.siret := NULL;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION store_profile_siret() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS profiles_store_siret ON profiles;
CREATE TRIGGER profiles_store_siret
  BEFORE INSERT OR UPDATE OF siret, account_type ON profiles
  FOR EACH ROW EXECUTE FUNCTION store_profile_siret();

-- Same function as 20261205120000, with the SIRET read from its new place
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
            'siret', (SELECT siret FROM profile_private WHERE user_id = p_user_id),
            'personal_data', (SELECT to_jsonb(d) FROM user_personal_data d WHERE d.user_id = p_user_id)),
          COALESCE(v_wallet.balance, 0));

  UPDATE wallets SET balance = 0, active_pack_id = NULL, pack_expires_at = NULL, pack_auto_renew = false,
                     updated_at = now()
   WHERE user_id = p_user_id;
  UPDATE referrals SET status = 'inactive' WHERE referrer_id = p_user_id OR referred_id = p_user_id;

  -- Private data
  DELETE FROM user_personal_data     WHERE user_id = p_user_id;
  DELETE FROM profile_private        WHERE user_id = p_user_id;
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
