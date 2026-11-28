/*
  # Create reviews table

  ## Summary
  Adds a reviews table so users can rate each other after a completed order.

  ## New Tables
  - `reviews`
    - `id` (uuid, PK)
    - `reviewer_id` (uuid) — the user leaving the review, references profiles(id)
    - `reviewed_id` (uuid) — the user being reviewed, references profiles(id)
    - `order_id` (uuid, nullable) — the order this review is tied to, references orders(id)
    - `rating` (integer 1–5)
    - `comment` (text, default empty string)
    - `created_at` (timestamptz)
    - Unique constraint on (reviewer_id, reviewed_id, order_id) to prevent duplicates

  ## Security
  - RLS enabled
  - SELECT: any authenticated user can read reviews
  - INSERT: authenticated users can only create reviews where reviewer_id = auth.uid()
*/

CREATE TABLE IF NOT EXISTS reviews (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reviewer_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reviewed_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  order_id    uuid REFERENCES orders(id),
  rating      integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reviewer_id, reviewed_id, order_id)
);

ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view reviews"
  ON reviews FOR SELECT
  TO authenticated
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Users can create own reviews"
  ON reviews FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = reviewer_id);
