/*
  # Push notifications

  1. `push_tokens`: the Expo push token of each signed-in phone. Written only through
     `register_push_token` / `unregister_push_token` (a token moves to whoever signs in on the phone).
  2. A new private message creates a row in `notifications` for the other participant. The text
     of the message is NOT copied: the notification only says who wrote.
  3. Orders, price offers and counter-offers already create `notifications` rows (`_notify`).
     The `send-push` edge function turns every new row into a push (Database Webhook on INSERT,
     created in the dashboard: see docs/notifications-push.md).
*/

CREATE TABLE IF NOT EXISTS push_tokens (
  token      text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  platform   text NOT NULL DEFAULT 'android',
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_tokens_user_idx ON push_tokens(user_id);

ALTER TABLE push_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users read their push tokens" ON push_tokens;
CREATE POLICY "Users read their push tokens"
  ON push_tokens FOR SELECT TO authenticated USING (auth.uid() = user_id);

GRANT SELECT ON push_tokens TO authenticated;
GRANT ALL ON push_tokens TO service_role;

CREATE OR REPLACE FUNCTION register_push_token(p_token text, p_platform text DEFAULT 'android')
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Non authentifié');
  END IF;
  IF p_token IS NULL OR length(p_token) > 200
     OR p_token !~ '^Expo(nent)?PushToken\[[^\]]+\]$' THEN
    RETURN json_build_object('success', false, 'error', 'Jeton invalide');
  END IF;

  INSERT INTO push_tokens (token, user_id, platform, updated_at)
  VALUES (p_token, v_user, COALESCE(NULLIF(p_platform, ''), 'android'), now())
  ON CONFLICT (token) DO UPDATE
    SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform, updated_at = now();

  -- At most 10 phones per account: the oldest ones are dropped
  DELETE FROM push_tokens
   WHERE user_id = v_user
     AND token NOT IN (SELECT token FROM push_tokens WHERE user_id = v_user ORDER BY updated_at DESC LIMIT 10);

  RETURN json_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION unregister_push_token(p_token text)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Non authentifié');
  END IF;
  DELETE FROM push_tokens WHERE token = p_token AND user_id = auth.uid();
  RETURN json_build_object('success', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION register_push_token(text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION unregister_push_token(text)     FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION register_push_token(text, text) TO authenticated;
GRANT  EXECUTE ON FUNCTION unregister_push_token(text)     TO authenticated;

-- A deleted account no longer receives anything
CREATE OR REPLACE FUNCTION purge_deleted_account_push_tokens()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.deleted_at IS NOT NULL THEN
    DELETE FROM push_tokens WHERE user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION purge_deleted_account_push_tokens() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS profiles_purge_push_tokens ON profiles;
CREATE TRIGGER profiles_purge_push_tokens
  AFTER UPDATE OF deleted_at ON profiles
  FOR EACH ROW EXECUTE FUNCTION purge_deleted_account_push_tokens();

-- New private message -> notification for the other participant (no message text)
CREATE OR REPLACE FUNCTION notify_new_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_to   uuid;
  v_name text;
BEGIN
  BEGIN
    SELECT CASE WHEN participant_a = NEW.sender_id THEN participant_b ELSE participant_a END
      INTO v_to FROM conversations WHERE id = NEW.conversation_id;
    IF v_to IS NULL OR v_to = NEW.sender_id THEN RETURN NEW; END IF;
    IF EXISTS (SELECT 1 FROM profiles WHERE id = v_to AND deleted_at IS NOT NULL) THEN RETURN NEW; END IF;

    SELECT COALESCE(NULLIF(display_name, ''), 'World Pub') INTO v_name FROM profiles WHERE id = NEW.sender_id;
    PERFORM _notify(v_to, 'message', 'Nouveau message', v_name, '/(tabs)/messages/' || NEW.conversation_id::text);
  EXCEPTION WHEN OTHERS THEN
    NULL; -- a notification problem must never stop a message from being sent
  END;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION notify_new_message() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS messages_notify ON messages;
CREATE TRIGGER messages_notify
  AFTER INSERT ON messages
  FOR EACH ROW EXECUTE FUNCTION notify_new_message();
