-- ============================================================================
-- SAFE INITIAL ADMIN PROVISIONING TEMPLATE (Manual Operator Execution Only)
--
-- Requirements:
-- 1. All 6 migrations through 202612121200_release_hardening.sql must be applied.
-- 2. The target person MUST FIRST register and complete real HUST email OTP
--    verification through the live application so their password_hash and
--    verified_at are set through normal authentication.
-- 3. Replace the placeholder email below BEFORE executing in psql or Supabase
--    SQL Editor. NEVER create a default admin password or bypass verification.
-- 4. Fails and rolls back unless EXACTLY ONE verified, active account matches.
-- ============================================================================
BEGIN;
SET LOCAL statement_timeout = '15s';

DO $$
DECLARE
  -- REPLACE THIS PLACEHOLDER with the exact OTP-verified HUST email address:
  v_target_email CONSTANT text := 'REPLACE_WITH_VERIFIED_HUST_EMAIL@hust.edu.vn';
  v_normalized   text := lower(btrim(v_target_email));
  v_match_count  int;
  v_user         public.users%ROWTYPE;
BEGIN
  IF v_normalized = ''
     OR v_normalized = 'replace_with_verified_hust_email@hust.edu.vn'
     OR v_normalized !~ '^[^[:space:]@]+@(hust\.edu\.vn|sis\.hust\.edu\.vn)$' THEN
    RAISE EXCEPTION 'Refusing promotion: replace v_target_email with a real HUST email address (hust.edu.vn or sis.hust.edu.vn).';
  END IF;

  SELECT count(*)::int INTO v_match_count
  FROM public.users
  WHERE lower(btrim(email)) = v_normalized;

  IF v_match_count <> 1 THEN
    RAISE EXCEPTION 'Refusing promotion: expected exactly 1 matching account, found %.', v_match_count;
  END IF;

  SELECT * INTO v_user
  FROM public.users
  WHERE lower(btrim(email)) = v_normalized
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Refusing promotion: target account no longer exists.';
  END IF;

  IF NOT v_user.is_verified_student OR v_user.verified_at IS NULL THEN
    RAISE EXCEPTION 'Refusing promotion: target account is not OTP-verified. Complete live email OTP verification first.';
  END IF;

  IF v_user.password_hash IS NULL OR length(btrim(v_user.password_hash)) = 0 THEN
    RAISE EXCEPTION 'Refusing promotion: target account has no user-set password hash.';
  END IF;

  IF v_user.status <> 'ACTIVE' THEN
    RAISE EXCEPTION 'Refusing promotion: target account status is % (must be ACTIVE).', v_user.status;
  END IF;

  IF v_user.role = 'ADMIN' THEN
    RAISE EXCEPTION 'No-op abort: target account is already ADMIN.';
  END IF;

  UPDATE public.users
  SET role = 'ADMIN'::public.user_role
  WHERE id = v_user.id;

  PERFORM public.m5_write_audit(
    NULL,
    'SYSTEM',
    'USER_SANCTION',
    'PROMOTE_INITIAL_ADMIN',
    'USER',
    v_user.id::text,
    v_user.id,
    'Initial operator promotion of an OTP-verified HUST account to ADMIN.',
    'SUCCESS',
    jsonb_build_object(
      'previousRole', v_user.role,
      'nextRole', 'ADMIN',
      'verifiedAt', v_user.verified_at
    ),
    NULL
  );
END;
$$;

-- Aggregate verification only (no email, user ID, or password hash printed):
SELECT
  (SELECT count(*)::int FROM public.users
   WHERE role = 'ADMIN' AND status IN ('ACTIVE', 'WARNED') AND is_verified_student) AS active_verified_admins,
  (SELECT count(*)::int FROM public.m5_admin_audit_logs
   WHERE action = 'PROMOTE_INITIAL_ADMIN') AS promotion_audit_entries;

COMMIT;
