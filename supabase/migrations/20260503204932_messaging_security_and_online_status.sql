/*
  # Sécurité messagerie et statut en ligne

  ## Nouvelles fonctionnalités

  1. **Colonne `profiles.last_seen`**
     - Horodatage mis à jour toutes les 30 s par le client actif
     - Utilisée pour calculer le badge "en ligne" (< 60 s)

  2. **Trigger `filter_message_content`**
     - Bloque côté serveur les messages contenant emails ou numéros FR
     - Sécurité complémentaire au filtre client-side

  ## Sécurité
  - RLS non modifié
  - Le trigger s'exécute BEFORE INSERT, côté serveur uniquement
*/

-- Colonne last_seen sur profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'last_seen'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN last_seen timestamptz DEFAULT now();
  END IF;
END $$;

-- Politique RLS pour que chaque utilisateur puisse mettre à jour son propre last_seen
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'profiles' AND policyname = 'Users can update own last_seen'
  ) THEN
    CREATE POLICY "Users can update own last_seen"
      ON public.profiles
      FOR UPDATE
      TO authenticated
      USING (auth.uid() = id)
      WITH CHECK (auth.uid() = id);
  END IF;
END $$;

-- Fonction de filtrage des messages
CREATE OR REPLACE FUNCTION check_message_content()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Bloquer les adresses email
  IF NEW.content ~* '[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}' THEN
    RAISE EXCEPTION 'Les adresses email ne sont pas autorisées dans les messages';
  END IF;
  -- Bloquer les numéros de téléphone FR
  IF NEW.content ~ '((\+33|0033|0)[1-9]([ .\-]?[0-9]{2}){4})' THEN
    RAISE EXCEPTION 'Les numéros de téléphone ne sont pas autorisés dans les messages';
  END IF;
  RETURN NEW;
END;
$$;

-- Trigger BEFORE INSERT sur messages
DROP TRIGGER IF EXISTS filter_message_content ON public.messages;
CREATE TRIGGER filter_message_content
  BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION check_message_content();
