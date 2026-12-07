/*
  # Close RPC access to internal functions (PUBLIC)

  Migrations 20260509193708 and 20260606005321 revoked EXECUTE from anon and
  authenticated on internal helpers, but not from PUBLIC: Postgres grants EXECUTE to
  PUBLIC on every new function, and anon / authenticated inherit it. Result: anyone,
  even without signing in, could call /rest/v1/rpc/increment_wallet or credit_balance
  and credit an arbitrary wallet.

  - Internal helpers and trigger functions: no API role keeps EXECUTE (triggers and
    SECURITY DEFINER functions that call them run as the owner, unaffected).
  - RPCs used by the app (can_message, apply_referral_code,
    get_effective_commission_rate): signed-in users only.
*/

-- Internal wallet / finance helpers (cf. SERVER_ONLY_RPCS in local-db/rpcs.mjs)
REVOKE EXECUTE ON FUNCTION public.credit_balance(uuid, numeric)   FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.debit_balance(uuid, numeric)    FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.increment_wallet(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.next_invoice_number()           FROM PUBLIC, anon, authenticated;

-- Trigger functions: never callable through the API
REVOKE EXECUTE ON FUNCTION public.update_updated_at()             FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_wallet_for_new_profile() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.check_message_content()         FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_annonces_updated_at()    FROM PUBLIC, anon, authenticated;

-- RPCs for signed-in users only
REVOKE EXECUTE ON FUNCTION public.can_message(uuid)                    FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.apply_referral_code(text)            FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_effective_commission_rate(uuid)  FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.can_message(uuid)                    TO authenticated;
GRANT  EXECUTE ON FUNCTION public.apply_referral_code(text)            TO authenticated;
GRANT  EXECUTE ON FUNCTION public.get_effective_commission_rate(uuid)  TO authenticated;
