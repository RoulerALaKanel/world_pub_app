-- Access rules left open from the first migrations, found by testing as a signed-in user.

-- 1. A party could rewrite the other side's price offer, then accept it. The app never updates
--    negotiations: only the RPCs write them.
DROP POLICY IF EXISTS "Parties mark negotiations read" ON negotiations;

-- 2. A participant could rewrite the messages they received: only the read flag may change.
REVOKE UPDATE ON messages FROM anon, authenticated;
GRANT UPDATE (is_read) ON messages TO authenticated;

-- 3. A participant could replace the other one with a third person, who then read the history.
REVOKE UPDATE ON conversations FROM anon, authenticated;
GRANT UPDATE (last_message_at) ON conversations TO authenticated;

-- 4. Permissive policies are OR'ed: this one cancelled the "only after a shared order" policy.
DROP POLICY IF EXISTS "Authenticated users can create conversations" ON conversations;

-- 5. Collaboration history is written by _complete_order only.
DROP POLICY IF EXISTS "Participants can insert collaboration history" ON collaboration_history;

-- 6. A user could create or turn their own identity verification into 'approved'.
DROP POLICY IF EXISTS "Users can update their own pending verifications" ON identity_verifications;
DROP POLICY IF EXISTS "Users can insert their own verifications" ON identity_verifications;
CREATE POLICY "Users can insert their own verifications" ON identity_verifications
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND status = 'pending' AND reviewer_notes IS NOT DISTINCT FROM '' AND reviewed_at IS NULL);
