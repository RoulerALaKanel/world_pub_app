/*
  # Mise à jour du taux de frais de service : 30 % → 17,5 %

  ## Résumé
  Le taux de base des frais de service passe de 30 % à 17,5 % (standard)
  et de 15 % à 8,75 % (exclusif). Le ratio standard/exclusif de 2:1 est conservé.

  ## Modifications

  ### Fonctions recréées
  - `get_effective_commission_rate` : taux standard 0.175, exclusif 0.0875
  - `activate_commission_pack` : idem

  ## Sécurité
  - Aucune modification des politiques RLS
  - DROP FUNCTION + CREATE pour permettre le changement de signature
*/

-- Recréation des fonctions avec les nouveaux taux

DROP FUNCTION IF EXISTS get_effective_commission_rate(uuid);
DROP FUNCTION IF EXISTS activate_commission_pack(integer);

CREATE OR REPLACE FUNCTION get_effective_commission_rate(p_user_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_exclusive    boolean;
  v_active_pack_id  integer;
  v_pack_discount   numeric;
  v_base_rate       numeric;
  v_final_rate      numeric;
BEGIN
  SELECT is_exclusive, active_pack_id
    INTO v_is_exclusive, v_active_pack_id
    FROM wallets
   WHERE user_id = p_user_id;

  IF NOT FOUND THEN
    RETURN 0.175;
  END IF;

  v_base_rate := CASE WHEN v_is_exclusive THEN 0.0875 ELSE 0.175 END;

  IF v_active_pack_id IS NOT NULL THEN
    SELECT COALESCE(discount, 0)
      INTO v_pack_discount
      FROM commission_packs
     WHERE id = v_active_pack_id;
  ELSE
    v_pack_discount := 0;
  END IF;

  v_final_rate := GREATEST(0, v_base_rate - v_pack_discount);
  RETURN v_final_rate;
END;
$$;

CREATE FUNCTION activate_commission_pack(p_pack_id integer)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id       uuid;
  v_wallet        wallets%ROWTYPE;
  v_pack          commission_packs%ROWTYPE;
  v_cost_cents    integer;
  v_new_rate      numeric;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Non authentifié');
  END IF;

  SELECT * INTO v_wallet FROM wallets WHERE user_id = v_user_id;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Portefeuille introuvable');
  END IF;

  SELECT * INTO v_pack FROM commission_packs WHERE id = p_pack_id;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Pack introuvable');
  END IF;

  v_cost_cents := v_pack.price_euros * 100;
  IF v_wallet.balance < v_cost_cents THEN
    RETURN json_build_object('success', false, 'error', 'Solde insuffisant');
  END IF;

  UPDATE wallets
     SET balance        = balance - v_cost_cents,
         total_spent    = total_spent + v_cost_cents,
         active_pack_id = p_pack_id
   WHERE user_id = v_user_id;

  INSERT INTO transactions (user_id, type, amount, description, status)
  VALUES (
    v_user_id,
    'commission',
    v_cost_cents,
    'Activation ' || v_pack.label,
    'completed'
  );

  v_new_rate := CASE WHEN v_wallet.is_exclusive THEN 0.0875 ELSE 0.175 END;
  v_new_rate := GREATEST(0, v_new_rate - v_pack.discount);

  RETURN json_build_object(
    'success',  true,
    'new_rate', v_new_rate,
    'pack_id',  p_pack_id
  );
END;
$$;
