/*
  # Fix Security Issues

  ## Summary
  Addresses all flagged security vulnerabilities:

  1. **Function Search Path Mutable** — adds `SET search_path = public` to
     `next_invoice_number`, `update_updated_at`, `create_wallet_for_new_profile`,
     `credit_balance`, `debit_balance`.

  2. **RLS Policy Always True on notifications INSERT** — replaces the
     unrestricted `WITH CHECK (true)` policy with one that only allows a user
     to insert notifications for themselves OR allows the service-role trigger
     path. Authenticated users can only insert for their own user_id.

  3. **Public Bucket Allows Listing (avatars)** — drops the broad
     `Anyone can view avatars` policy and replaces it with a scoped policy
     that requires the object to live in the caller's own folder, preventing
     bucket enumeration while still allowing direct URL access via public bucket.

  4. **anon role can execute SECURITY DEFINER functions** — revokes EXECUTE
     from `anon` on all six affected functions. Only `authenticated` users
     (and `service_role`) retain the ability to call them.
*/

-- ─── 1. Fix mutable search_path on trigger/utility functions ─────────────────

CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_wallet_for_new_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.wallets (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.next_invoice_number()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  seq_val bigint;
  year_str text;
BEGIN
  seq_val  := nextval('public.invoice_seq');
  year_str := to_char(now(), 'YYYY');
  RETURN 'INV-' || year_str || '-' || lpad(seq_val::text, 6, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.credit_balance(p_user_id uuid, p_amount numeric)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles
  SET balance = balance + p_amount
  WHERE id = p_user_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.debit_balance(p_user_id uuid, p_amount numeric)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (SELECT balance FROM public.profiles WHERE id = p_user_id) < p_amount THEN
    RAISE EXCEPTION 'Solde insuffisant';
  END IF;
  UPDATE public.profiles
  SET balance = balance - p_amount
  WHERE id = p_user_id;
END;
$$;

-- ─── 2. Fix notifications INSERT policy (always-true WITH CHECK) ──────────────

DROP POLICY IF EXISTS "System can insert notifications for any user" ON public.notifications;

-- Allow authenticated users to insert only notifications addressed to themselves.
-- Server-side triggers that need to notify other users should run as service_role,
-- which bypasses RLS entirely.
CREATE POLICY "Users can insert own notifications"
  ON public.notifications FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- ─── 3. Fix avatars bucket: replace broad SELECT with per-user scoped policy ──

DROP POLICY IF EXISTS "Anyone can view avatars" ON storage.objects;

-- Users can view objects in their own folder.
-- Direct public URLs still work because the bucket is public — this policy
-- only prevents authenticated clients from listing other users' files.
CREATE POLICY "Users can view own avatars"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'avatars'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- ─── 4. Revoke anon EXECUTE on all SECURITY DEFINER functions ────────────────

REVOKE EXECUTE ON FUNCTION public.activate_commission_pack(integer)            FROM anon;
REVOKE EXECUTE ON FUNCTION public.check_message_content()                      FROM anon;
REVOKE EXECUTE ON FUNCTION public.create_wallet_for_new_profile()              FROM anon;
REVOKE EXECUTE ON FUNCTION public.credit_balance(uuid, numeric)                FROM anon;
REVOKE EXECUTE ON FUNCTION public.debit_balance(uuid, numeric)                 FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_effective_commission_rate(uuid)          FROM anon;
REVOKE EXECUTE ON FUNCTION public.next_invoice_number()                        FROM anon;
REVOKE EXECUTE ON FUNCTION public.update_updated_at()                          FROM anon;
