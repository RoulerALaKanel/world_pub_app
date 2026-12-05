/*
  # Reporting and blocking users

  - user_blocks: managed by the blocker only. No new message or order is accepted
    between two users if either one blocked the other
  - content_reports: any user can report a profile or a message; administrators
    handle them with admin_list_reports() / resolve_report()
*/

CREATE TABLE IF NOT EXISTS user_blocks (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
ALTER TABLE user_blocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Blockers read their blocks"   ON user_blocks FOR SELECT TO authenticated USING (auth.uid() = blocker_id);
CREATE POLICY "Blockers create their blocks" ON user_blocks FOR INSERT TO authenticated WITH CHECK (auth.uid() = blocker_id);
CREATE POLICY "Blockers remove their blocks" ON user_blocks FOR DELETE TO authenticated USING (auth.uid() = blocker_id);

CREATE TABLE IF NOT EXISTS content_reports (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reported_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  target_type      text NOT NULL CHECK (target_type IN ('profile', 'message')),
  target_id        uuid,
  reason           text NOT NULL CHECK (reason IN ('spam', 'harassment', 'inappropriate', 'fraud', 'other')),
  details          text NOT NULL DEFAULT '' CHECK (length(details) <= 1000),
  snapshot         text,
  status           text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  resolution_note  text,
  resolved_by      uuid REFERENCES profiles(id) ON DELETE SET NULL,
  resolved_at      timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (reporter_id <> reported_user_id)
);
CREATE INDEX IF NOT EXISTS content_reports_status_idx ON content_reports(status, created_at DESC);
ALTER TABLE content_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Reporters read their reports"   ON content_reports FOR SELECT TO authenticated USING (auth.uid() = reporter_id);
CREATE POLICY "Reporters create their reports" ON content_reports FOR INSERT TO authenticated WITH CHECK (auth.uid() = reporter_id);

-- The client cannot choose the status, nor make up the reported message
CREATE OR REPLACE FUNCTION prepare_content_report()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.status := 'open';
  NEW.resolution_note := NULL;
  NEW.resolved_by := NULL;
  NEW.resolved_at := NULL;
  NEW.snapshot := NULL;
  IF NEW.target_type = 'message' THEN
    SELECT m.content INTO NEW.snapshot
      FROM messages m JOIN conversations c ON c.id = m.conversation_id
     WHERE m.id = NEW.target_id AND m.sender_id = NEW.reported_user_id
       AND NEW.reporter_id IN (c.participant_a, c.participant_b);
    IF NOT FOUND THEN RAISE EXCEPTION 'message not found'; END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS content_reports_prepare ON content_reports;
CREATE TRIGGER content_reports_prepare
  BEFORE INSERT ON content_reports
  FOR EACH ROW EXECUTE FUNCTION prepare_content_report();

CREATE OR REPLACE FUNCTION users_blocked(p_a uuid, p_b uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM user_blocks
                  WHERE (blocker_id = p_a AND blocked_id = p_b) OR (blocker_id = p_b AND blocked_id = p_a));
$$;
REVOKE ALL ON FUNCTION users_blocked(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION refuse_blocked_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM conversations c
              WHERE c.id = NEW.conversation_id AND users_blocked(c.participant_a, c.participant_b)) THEN
    RAISE EXCEPTION 'blocked';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS messages_refuse_blocked ON messages;
CREATE TRIGGER messages_refuse_blocked
  BEFORE INSERT ON messages
  FOR EACH ROW EXECUTE FUNCTION refuse_blocked_message();

CREATE OR REPLACE FUNCTION refuse_blocked_order()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF users_blocked(NEW.merchant_id, NEW.influencer_id) THEN RAISE EXCEPTION 'blocked'; END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS orders_refuse_blocked ON orders;
CREATE TRIGGER orders_refuse_blocked
  BEFORE INSERT ON orders
  FOR EACH ROW EXECUTE FUNCTION refuse_blocked_order();

-- A deleted account keeps no block list (reports are kept for moderation)
CREATE OR REPLACE FUNCTION purge_deleted_account_blocks()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM user_blocks WHERE blocker_id = NEW.id OR blocked_id = NEW.id;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS profiles_purge_blocks ON profiles;
CREATE TRIGGER profiles_purge_blocks
  AFTER UPDATE OF deleted_at ON profiles
  FOR EACH ROW WHEN (NEW.deleted_at IS NOT NULL)
  EXECUTE FUNCTION purge_deleted_account_blocks();

CREATE OR REPLACE FUNCTION admin_list_reports(p_status text DEFAULT 'open')
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_admin() THEN RETURN json_build_object('success', false, 'error', 'Accès réservé aux administrateurs'); END IF;
  RETURN json_build_object('success', true, 'reports', COALESCE((
    SELECT json_agg(row_to_json(r)) FROM (
      SELECT c.id, c.reported_user_id, c.target_type, c.reason, c.details, c.snapshot, c.status,
             c.resolution_note, c.created_at,
             a.display_name AS reporter_name, b.display_name AS reported_name
        FROM content_reports c
        JOIN profiles a ON a.id = c.reporter_id
        JOIN profiles b ON b.id = c.reported_user_id
       WHERE p_status = 'all' OR c.status = p_status
       ORDER BY c.created_at DESC LIMIT 200) r), '[]'::json));
END;
$$;

CREATE OR REPLACE FUNCTION resolve_report(p_report_id uuid, p_status text, p_note text DEFAULT '')
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_admin() THEN RETURN json_build_object('success', false, 'error', 'Accès réservé aux administrateurs'); END IF;
  IF p_status NOT IN ('resolved', 'dismissed') THEN
    RETURN json_build_object('success', false, 'error', 'Statut invalide');
  END IF;
  UPDATE content_reports SET status = p_status, resolution_note = LEFT(COALESCE(p_note, ''), 1000),
         resolved_by = auth.uid(), resolved_at = now()
   WHERE id = p_report_id AND status = 'open';
  IF NOT FOUND THEN RETURN json_build_object('success', false, 'error', 'Signalement introuvable ou déjà traité'); END IF;
  RETURN json_build_object('success', true);
END;
$$;
REVOKE ALL ON FUNCTION admin_list_reports(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION resolve_report(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION admin_list_reports(text), resolve_report(uuid, text, text) TO authenticated;
