/*
  # Uploaded media and real ratings

  - avatars bucket (public): size and type limits, owners can delete their files
  - profiles.average_rating / review_count, computed from reviews by a trigger and
    not writable by clients
*/

UPDATE storage.buckets
   SET file_size_limit = 52428800,
       allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime']
 WHERE id = 'avatars';

DROP POLICY IF EXISTS "Users can delete own avatars" ON storage.objects;
CREATE POLICY "Users can delete own avatars"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS average_rating numeric(3,2) NOT NULL DEFAULT 0;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS review_count integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION protect_profile_rating_columns()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user = 'authenticated' THEN
    IF TG_OP = 'INSERT' THEN
      NEW.average_rating := 0;
      NEW.review_count := 0;
    ELSE
      NEW.average_rating := OLD.average_rating;
      NEW.review_count := OLD.review_count;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS profiles_protect_rating ON profiles;
CREATE TRIGGER profiles_protect_rating
  BEFORE INSERT OR UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION protect_profile_rating_columns();

CREATE OR REPLACE FUNCTION refresh_profile_rating(p_user_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE profiles SET
    average_rating = COALESCE((SELECT ROUND(AVG(rating), 2) FROM reviews WHERE reviewed_id = p_user_id), 0),
    review_count   = (SELECT COUNT(*) FROM reviews WHERE reviewed_id = p_user_id)
  WHERE id = p_user_id;
$$;
REVOKE ALL ON FUNCTION refresh_profile_rating(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION reviews_refresh_rating()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN PERFORM refresh_profile_rating(OLD.reviewed_id); END IF;
  IF TG_OP <> 'DELETE' THEN PERFORM refresh_profile_rating(NEW.reviewed_id); END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS reviews_rating ON reviews;
CREATE TRIGGER reviews_rating
  AFTER INSERT OR UPDATE OR DELETE ON reviews
  FOR EACH ROW EXECUTE FUNCTION reviews_refresh_rating();

SELECT refresh_profile_rating(id) FROM profiles;
