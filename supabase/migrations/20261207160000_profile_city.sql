-- "Edit profile" saves the city in `location_display`, while the map, the lists and
-- the invoices read `location`, which no screen writes. Keep `location` in step:
-- empty when the user hides their city.
CREATE OR REPLACE FUNCTION sync_profile_location() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.location_display IS NULL THEN
    RETURN NEW;
  END IF;
  NEW.location := CASE WHEN COALESCE(NEW.show_location, true)
    THEN COALESCE(btrim(NEW.location_display), '') ELSE '' END;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION sync_profile_location() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS profiles_sync_location ON profiles;
CREATE TRIGGER profiles_sync_location
  BEFORE INSERT OR UPDATE OF location_display, show_location ON profiles
  FOR EACH ROW EXECUTE FUNCTION sync_profile_location();

UPDATE profiles SET location_display = location_display WHERE location_display IS NOT NULL;
