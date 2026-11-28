/*
  # Create Messaging, Notifications, and Collaboration History Schema

  ## Summary
  Adds four new tables to support features 28–31:

  1. New Tables
    - `conversations` — private chat threads between two users (influencer ↔ merchant)
      - `id` (uuid, pk)
      - `participant_a` (uuid, fk profiles)
      - `participant_b` (uuid, fk profiles)
      - `last_message_at` (timestamptz)
      - `created_at` (timestamptz)
    - `messages` — individual chat messages within a conversation
      - `id` (uuid, pk)
      - `conversation_id` (uuid, fk conversations)
      - `sender_id` (uuid, fk profiles)
      - `content` (text)
      - `is_read` (boolean)
      - `created_at` (timestamptz)
    - `notifications` — per-user alerts for messages, orders, offers
      - `id` (uuid, pk)
      - `user_id` (uuid, fk profiles)
      - `type` (text) — 'message' | 'order' | 'offer' | 'accepted' | 'declined' | 'recommendation'
      - `title` (text)
      - `body` (text)
      - `link` (text) — optional deep-link path
      - `is_read` (boolean)
      - `created_at` (timestamptz)
    - `collaboration_history` — denormalized record of every completed/cancelled order for history view
      - `id` (uuid, pk)
      - `order_id` (uuid, fk orders)
      - `merchant_id` (uuid)
      - `influencer_id` (uuid)
      - `influencer_name` (text)
      - `merchant_name` (text)
      - `total_price` (integer)
      - `status` (text) — mirrors order status
      - `services_summary` (text[])
      - `campaign_id` (uuid, nullable)
      - `completed_at` (timestamptz)
      - `created_at` (timestamptz)

  2. Security
    - RLS enabled on all tables
    - Participants can read/write their own conversations and messages
    - Users can only read and update their own notifications
    - Users can read their own collaboration history (as merchant or influencer)

  3. Indexes
    - conversations: participant_a, participant_b
    - messages: conversation_id, sender_id
    - notifications: user_id, is_read
    - collaboration_history: merchant_id, influencer_id
*/

-- ─── conversations ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_a uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  participant_b uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  last_message_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  UNIQUE(participant_a, participant_b)
);

CREATE INDEX IF NOT EXISTS conversations_participant_a_idx ON conversations(participant_a);
CREATE INDEX IF NOT EXISTS conversations_participant_b_idx ON conversations(participant_b);

ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Participants can view their conversations"
  ON conversations FOR SELECT
  TO authenticated
  USING (auth.uid() = participant_a OR auth.uid() = participant_b);

CREATE POLICY "Authenticated users can create conversations"
  ON conversations FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = participant_a OR auth.uid() = participant_b);

CREATE POLICY "Participants can update their conversations"
  ON conversations FOR UPDATE
  TO authenticated
  USING (auth.uid() = participant_a OR auth.uid() = participant_b)
  WITH CHECK (auth.uid() = participant_a OR auth.uid() = participant_b);

-- ─── messages ────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content text NOT NULL DEFAULT '',
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS messages_conversation_id_idx ON messages(conversation_id);
CREATE INDEX IF NOT EXISTS messages_sender_id_idx ON messages(sender_id);

ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Participants can read messages in their conversations"
  ON messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM conversations
      WHERE conversations.id = messages.conversation_id
        AND (conversations.participant_a = auth.uid() OR conversations.participant_b = auth.uid())
    )
  );

CREATE POLICY "Participants can send messages in their conversations"
  ON messages FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND EXISTS (
      SELECT 1 FROM conversations
      WHERE conversations.id = messages.conversation_id
        AND (conversations.participant_a = auth.uid() OR conversations.participant_b = auth.uid())
    )
  );

CREATE POLICY "Recipients can mark messages as read"
  ON messages FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM conversations
      WHERE conversations.id = messages.conversation_id
        AND (conversations.participant_a = auth.uid() OR conversations.participant_b = auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM conversations
      WHERE conversations.id = messages.conversation_id
        AND (conversations.participant_a = auth.uid() OR conversations.participant_b = auth.uid())
    )
  );

-- ─── notifications ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type text NOT NULL DEFAULT 'message',
  title text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  link text NOT NULL DEFAULT '',
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_user_id_idx ON notifications(user_id);
CREATE INDEX IF NOT EXISTS notifications_user_unread_idx ON notifications(user_id, is_read) WHERE is_read = false;

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own notifications"
  ON notifications FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert notifications for any user"
  ON notifications FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Users can mark own notifications as read"
  ON notifications FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ─── collaboration_history ────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS collaboration_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  merchant_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  influencer_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  influencer_name text NOT NULL DEFAULT '',
  merchant_name text NOT NULL DEFAULT '',
  total_price integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'completed',
  services_summary text[] NOT NULL DEFAULT '{}',
  campaign_id uuid REFERENCES campaigns(id) ON DELETE SET NULL,
  completed_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS collab_history_merchant_idx ON collaboration_history(merchant_id);
CREATE INDEX IF NOT EXISTS collab_history_influencer_idx ON collaboration_history(influencer_id);

ALTER TABLE collaboration_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Merchants can view own collaboration history"
  ON collaboration_history FOR SELECT
  TO authenticated
  USING (auth.uid() = merchant_id);

CREATE POLICY "Influencers can view own collaboration history"
  ON collaboration_history FOR SELECT
  TO authenticated
  USING (auth.uid() = influencer_id);

CREATE POLICY "Participants can insert collaboration history"
  ON collaboration_history FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = merchant_id OR auth.uid() = influencer_id);
