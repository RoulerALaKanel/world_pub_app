-- ─────────────────────────────────────────────────────────────────
-- 1. Fix mutable search_path on 4 functions
-- ─────────────────────────────────────────────────────────────────
ALTER FUNCTION public.can_message(uuid)              SET search_path = public;
ALTER FUNCTION public.update_annonces_updated_at()   SET search_path = public;
ALTER FUNCTION public.apply_referral_code(text)      SET search_path = public;
ALTER FUNCTION public.increment_wallet(uuid, integer) SET search_path = public;

-- ─────────────────────────────────────────────────────────────────
-- 2. Trigger functions – never callable via RPC
--    Revoke EXECUTE from anon + authenticated
-- ─────────────────────────────────────────────────────────────────
REVOKE EXECUTE ON FUNCTION public.update_updated_at()           FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_wallet_for_new_profile() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.check_message_content()       FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_annonces_updated_at()  FROM anon, authenticated;

-- ─────────────────────────────────────────────────────────────────
-- 3. Internal wallet / finance helpers – invoked only by other
--    SECURITY DEFINER functions, not by client code directly.
--    Revoke EXECUTE from anon + authenticated.
-- ─────────────────────────────────────────────────────────────────
REVOKE EXECUTE ON FUNCTION public.credit_balance(uuid, numeric)  FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.debit_balance(uuid, numeric)   FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.increment_wallet(uuid, integer) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.next_invoice_number()          FROM anon, authenticated;

-- ─────────────────────────────────────────────────────────────────
-- 4. User-facing RPCs – authenticated users may call these,
--    but anonymous (unauthenticated) users must not.
-- ─────────────────────────────────────────────────────────────────
REVOKE EXECUTE ON FUNCTION public.activate_commission_pack(integer) FROM anon;
REVOKE EXECUTE ON FUNCTION public.apply_referral_code(text)         FROM anon;
REVOKE EXECUTE ON FUNCTION public.can_message(uuid)                 FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_effective_commission_rate(uuid) FROM anon;
