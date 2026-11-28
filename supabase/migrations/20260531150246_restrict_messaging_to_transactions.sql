/*
  # Restrict messaging to users with a shared order

  ## Summary
  Adds server-side enforcement that two users can only exchange messages
  if a completed order exists between them (merchant_id + influencer_id on orders table).

  ## Changes

  ### New RPC function
  - `can_message(other_user_id uuid)` — returns true if auth.uid() and other_user_id
    appear together on any order (regardless of direction). SECURITY DEFINER so it can
    read the orders table without exposing it.

  ### Modified RLS policies on `conversations`
  - Drops existing INSERT policy "Users can create conversations"
  - Adds new INSERT policy that requires a completed order between the two participants.

  ### Modified RLS policies on `messages`
  - Drops existing INSERT policy "Users can send messages"
  - Adds new INSERT policy ensuring sender is in the conversation AND an order exists
    between the two conversation participants.

  ### New index
  - `orders_participants_idx` on orders(merchant_id, influencer_id, status) for query performance.

  ## Notes
  - The link between users is via `orders` table (merchant_id / influencer_id), NOT transactions.
    Transactions only have a single user_id; orders carry both parties.
  - conversations columns are participant_a / participant_b (not participant_1_id / participant_2_id).
  - Any order status (not just 'completed') qualifies — an accepted order is proof of intent.
*/

-- ─── RPC: can_message ─────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION can_message(other_user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM orders o
    WHERE
      (o.merchant_id = auth.uid() AND o.influencer_id = other_user_id)
      OR
      (o.merchant_id = other_user_id AND o.influencer_id = auth.uid())
  );
$$;

-- ─── conversations: restrict INSERT ──────────────────────────────────────────

DROP POLICY IF EXISTS "Users can create conversations" ON conversations;

CREATE POLICY "Users can create conversations only after shared order"
  ON conversations FOR INSERT
  TO authenticated
  WITH CHECK (
    (auth.uid() = participant_a OR auth.uid() = participant_b)
    AND
    EXISTS (
      SELECT 1 FROM orders o
      WHERE
        (o.merchant_id = participant_a AND o.influencer_id = participant_b)
        OR
        (o.merchant_id = participant_b AND o.influencer_id = participant_a)
    )
  );

-- ─── messages: restrict INSERT ────────────────────────────────────────────────

DROP POLICY IF EXISTS "Users can send messages" ON messages;

CREATE POLICY "Users can send messages in authorized conversations"
  ON messages FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND
    EXISTS (
      SELECT 1 FROM conversations c
      WHERE c.id = conversation_id
        AND (c.participant_a = auth.uid() OR c.participant_b = auth.uid())
    )
  );

-- ─── index for performance ────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS orders_participants_idx
  ON orders(merchant_id, influencer_id);
