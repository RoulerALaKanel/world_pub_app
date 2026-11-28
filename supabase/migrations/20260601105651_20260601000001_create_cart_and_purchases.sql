/*
  # Create cart_items and purchases tables

  ## Summary
  Adds shopping cart and purchase history infrastructure for World Pub marketplace.
  Uses table name "purchases" to avoid conflict with the existing "orders" table.

  ## New Tables

  ### cart_items
  Temporary cart entries before checkout.
  - `id` (uuid, primary key)
  - `buyer_id` — references profiles(id)
  - `annonce_id` — references annonces(id)
  - `seller_id` — references profiles(id)
  - `quantity` (integer, default 1)
  - `added_at` (timestamptz)
  - UNIQUE(buyer_id, annonce_id) — prevents duplicate cart entries

  ### purchases
  Permanent record of completed transactions from the cart flow.
  - `id` (uuid, primary key)
  - `buyer_id` / `seller_id` — references profiles(id)
  - `annonce_id` — references annonces(id)
  - `amount` / `commission_amount` / `net_amount` — all in integer cents
  - `status` — pending / completed / cancelled / disputed
  - `payment_method` — wallet / card
  - `note` — optional buyer message
  - `created_at` / `completed_at`

  ## Security
  - RLS enabled on both tables, no open policies
  - cart_items: 4 separate policies (SELECT/INSERT/UPDATE/DELETE) restricted to buyer_id
  - purchases: SELECT for buyer or seller; INSERT for buyer only; UPDATE for buyer or seller

  ## Indexes
  - cart_items.buyer_id
  - purchases.buyer_id, purchases.seller_id, purchases.status
*/

CREATE TABLE IF NOT EXISTS cart_items (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id   uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  annonce_id uuid NOT NULL REFERENCES annonces(id) ON DELETE CASCADE,
  seller_id  uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  quantity   integer NOT NULL DEFAULT 1,
  added_at   timestamptz DEFAULT now(),
  UNIQUE(buyer_id, annonce_id)
);

ALTER TABLE cart_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Buyers view own cart"
  ON cart_items FOR SELECT
  TO authenticated
  USING (auth.uid() = buyer_id);

CREATE POLICY "Buyers add to cart"
  ON cart_items FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = buyer_id);

CREATE POLICY "Buyers update own cart"
  ON cart_items FOR UPDATE
  TO authenticated
  USING (auth.uid() = buyer_id)
  WITH CHECK (auth.uid() = buyer_id);

CREATE POLICY "Buyers remove from cart"
  ON cart_items FOR DELETE
  TO authenticated
  USING (auth.uid() = buyer_id);

CREATE TABLE IF NOT EXISTS purchases (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id          uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  seller_id         uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  annonce_id        uuid NOT NULL REFERENCES annonces(id),
  amount            integer NOT NULL,
  commission_amount integer NOT NULL,
  net_amount        integer NOT NULL,
  status            text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'completed', 'cancelled', 'disputed')),
  payment_method    text NOT NULL DEFAULT 'wallet'
    CHECK (payment_method IN ('wallet', 'card')),
  note              text DEFAULT '',
  created_at        timestamptz DEFAULT now(),
  completed_at      timestamptz
);

ALTER TABLE purchases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Buyers and sellers view purchases"
  ON purchases FOR SELECT
  TO authenticated
  USING (auth.uid() = buyer_id OR auth.uid() = seller_id);

CREATE POLICY "Buyers create purchases"
  ON purchases FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = buyer_id);

CREATE POLICY "Buyers and sellers update purchases"
  ON purchases FOR UPDATE
  TO authenticated
  USING (auth.uid() = buyer_id OR auth.uid() = seller_id)
  WITH CHECK (auth.uid() = buyer_id OR auth.uid() = seller_id);

CREATE INDEX IF NOT EXISTS cart_items_buyer_idx   ON cart_items(buyer_id);
CREATE INDEX IF NOT EXISTS purchases_buyer_idx    ON purchases(buyer_id);
CREATE INDEX IF NOT EXISTS purchases_seller_idx   ON purchases(seller_id);
CREATE INDEX IF NOT EXISTS purchases_status_idx   ON purchases(status);
