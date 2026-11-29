/*
  # Restore Data API privileges on the public schema

  Recent Supabase projects no longer grant table privileges to anon / authenticated /
  service_role by default (default ACL for postgres in public = only Dxtm). Every migration
  before this one was written for the historical behaviour where those roles had full
  privileges and RLS did the filtering: without these grants, PostgREST answers
  "permission denied" (42501) on every table, including for service_role (Stripe webhook).

  This restores the historical behaviour:
  - table privileges for the three API roles; access stays governed by RLS, enabled
    on every table (CLAUDE.md rule: RLS + explicit policies on any new table);
  - sequence privileges;
  - the same default privileges for objects created later by postgres in public.

  Function EXECUTE privileges are not touched: the REVOKE / GRANT statements from the
  previous migrations remain authoritative.
*/

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO anon, authenticated, service_role;
