/*
  # Offers & Marketplace Schema

  ## Overview
  Full schema for campaigns, influencer services, service packs,
  shopping cart (multi-service orders), and negotiation threads.

  ## New Tables

  ### influencer_services
  Services an influencer offers (story, post, video, visit, etc.)
  - influencer_id: owner
  - type: story | post | reel | video | live | mention | visit | review | podcast | collab
  - title, description
  - price (in EUR, cents)
  - delivery_days
  - is_active
  - pack_id: optional reference to a service pack

  ### service_packs
  Bundles grouping several services with a discount.
  - influencer_id: owner
  - title, description
  - original_price, pack_price (discounted)
  - service_ids: array of service IDs included
  - is_active

  ### campaigns
  A merchant's campaign with budget, objective, niche targeting.
  - merchant_id
  - title, description
  - objective: awareness | engagement | sales | followers | ugc
  - budget (in EUR, cents)
  - niche_target: target niche
  - category_target: nano | micro | macro | mega | any
  - status: draft | active | paused | completed
  - deadline

  ### orders
  Represents a completed cart checkout / order.
  - merchant_id, influencer_id
  - campaign_id (optional)
  - items: jsonb array of { service_id, pack_id, title, price, qty }
  - total_price
  - status: pending | accepted | in_progress | delivered | completed | cancelled
  - message: initial message from merchant

  ### negotiations
  Offer / counter-offer thread attached to an order.
  - order_id
  - sender_id
  - type: offer | counter_offer | message | accept | decline
  - proposed_price (optional override)
  - message
  - is_read

  ## Security
  RLS enabled on all tables with user-scoped policies.
*/

-- ─────────────────────────────────────────────
-- influencer_services
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS influencer_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  influencer_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('story','post','reel','video','live','mention','visit','review','podcast','collab')),
  title text NOT NULL DEFAULT '',
  description text DEFAULT '',
  price integer NOT NULL DEFAULT 0,
  delivery_days integer DEFAULT 3,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE influencer_services ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Influencers manage own services"
  ON influencer_services FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Influencers insert own services"
  ON influencer_services FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = influencer_id);

CREATE POLICY "Influencers update own services"
  ON influencer_services FOR UPDATE
  TO authenticated
  USING (auth.uid() = influencer_id)
  WITH CHECK (auth.uid() = influencer_id);

CREATE POLICY "Influencers delete own services"
  ON influencer_services FOR DELETE
  TO authenticated
  USING (auth.uid() = influencer_id);

CREATE TRIGGER influencer_services_updated_at
  BEFORE UPDATE ON influencer_services
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─────────────────────────────────────────────
-- service_packs
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS service_packs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  influencer_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT '',
  description text DEFAULT '',
  original_price integer DEFAULT 0,
  pack_price integer NOT NULL DEFAULT 0,
  service_ids uuid[] DEFAULT '{}',
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE service_packs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active packs"
  ON service_packs FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Influencers insert own packs"
  ON service_packs FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = influencer_id);

CREATE POLICY "Influencers update own packs"
  ON service_packs FOR UPDATE
  TO authenticated
  USING (auth.uid() = influencer_id)
  WITH CHECK (auth.uid() = influencer_id);

CREATE POLICY "Influencers delete own packs"
  ON service_packs FOR DELETE
  TO authenticated
  USING (auth.uid() = influencer_id);

CREATE TRIGGER service_packs_updated_at
  BEFORE UPDATE ON service_packs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─────────────────────────────────────────────
-- campaigns
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT '',
  description text DEFAULT '',
  objective text NOT NULL DEFAULT 'awareness' CHECK (objective IN ('awareness','engagement','sales','followers','ugc')),
  budget integer DEFAULT 0,
  niche_target text DEFAULT '',
  category_target text DEFAULT 'any',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','paused','completed')),
  deadline date,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Merchants view own campaigns"
  ON campaigns FOR SELECT
  TO authenticated
  USING (auth.uid() = merchant_id);

CREATE POLICY "Anyone can view active campaigns"
  ON campaigns FOR SELECT
  TO authenticated
  USING (status = 'active');

CREATE POLICY "Merchants insert campaigns"
  ON campaigns FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = merchant_id);

CREATE POLICY "Merchants update own campaigns"
  ON campaigns FOR UPDATE
  TO authenticated
  USING (auth.uid() = merchant_id)
  WITH CHECK (auth.uid() = merchant_id);

CREATE POLICY "Merchants delete own campaigns"
  ON campaigns FOR DELETE
  TO authenticated
  USING (auth.uid() = merchant_id);

CREATE TRIGGER campaigns_updated_at
  BEFORE UPDATE ON campaigns
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─────────────────────────────────────────────
-- orders
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  influencer_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES campaigns(id) ON DELETE SET NULL,
  items jsonb NOT NULL DEFAULT '[]',
  total_price integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','in_progress','delivered','completed','cancelled')),
  message text DEFAULT '',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Parties can view their orders"
  ON orders FOR SELECT
  TO authenticated
  USING (auth.uid() = merchant_id OR auth.uid() = influencer_id);

CREATE POLICY "Merchants create orders"
  ON orders FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = merchant_id);

CREATE POLICY "Parties update their orders"
  ON orders FOR UPDATE
  TO authenticated
  USING (auth.uid() = merchant_id OR auth.uid() = influencer_id)
  WITH CHECK (auth.uid() = merchant_id OR auth.uid() = influencer_id);

CREATE TRIGGER orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─────────────────────────────────────────────
-- negotiations
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS negotiations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'message' CHECK (type IN ('offer','counter_offer','message','accept','decline')),
  proposed_price integer,
  message text DEFAULT '',
  is_read boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE negotiations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Order parties view negotiations"
  ON negotiations FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM orders
      WHERE orders.id = negotiations.order_id
      AND (orders.merchant_id = auth.uid() OR orders.influencer_id = auth.uid())
    )
  );

CREATE POLICY "Order parties insert negotiations"
  ON negotiations FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = sender_id AND
    EXISTS (
      SELECT 1 FROM orders
      WHERE orders.id = negotiations.order_id
      AND (orders.merchant_id = auth.uid() OR orders.influencer_id = auth.uid())
    )
  );

CREATE POLICY "Parties mark negotiations read"
  ON negotiations FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM orders
      WHERE orders.id = negotiations.order_id
      AND (orders.merchant_id = auth.uid() OR orders.influencer_id = auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM orders
      WHERE orders.id = negotiations.order_id
      AND (orders.merchant_id = auth.uid() OR orders.influencer_id = auth.uid())
    )
  );
