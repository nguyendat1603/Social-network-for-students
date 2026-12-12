-- Apply once after schema/01..08, 202612090900_dev1_m1_identity.sql, and 202612111000_dev1_m2_community.sql.
-- M5 — Administration & Moderation (Developer 1): strictly additive schema, transactional RPCs, audit immutability,
-- sanction expiry, catalog archival, controlled anonymous tracing, and simplified Karma accounting.
BEGIN;

-- ----------------------------------------------------------------------------
-- 1. ADDITIVE SCHEMA: USER SANCTIONS, CATALOG ARCHIVAL, IMMUTABLE ADMIN AUDIT
-- ----------------------------------------------------------------------------

ALTER TABLE public.users
  ADD COLUMN suspended_until timestamptz,
  ADD COLUMN sanction_reason text,
  ADD COLUMN sanction_updated_at timestamptz,
  ADD CONSTRAINT m5_suspended_until_status CHECK (suspended_until IS NULL OR status = 'SUSPENDED');

CREATE INDEX m5_users_suspended_due_idx ON public.users (suspended_until)
  WHERE status = 'SUSPENDED' AND suspended_until IS NOT NULL;
CREATE INDEX m5_users_status_role_idx ON public.users (status, role, created_at DESC, id DESC);
CREATE INDEX m5_users_leaderboard_idx ON public.users (karma_points DESC, created_at ASC, id ASC)
  WHERE is_verified_student = true AND status IN ('ACTIVE', 'WARNED');

CREATE FUNCTION public.m5_clear_suspended_until() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF NEW.status <> 'SUSPENDED' THEN
    NEW.suspended_until := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER m5_clear_suspended_until BEFORE UPDATE OF status ON public.users
  FOR EACH ROW WHEN (NEW.status <> 'SUSPENDED' AND NEW.suspended_until IS NOT NULL)
  EXECUTE FUNCTION public.m5_clear_suspended_until();

ALTER TABLE public.faculties
  ADD COLUMN archived_at timestamptz,
  ADD COLUMN archived_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN archive_reason text;

ALTER TABLE public.courses
  ADD COLUMN archived_at timestamptz,
  ADD COLUMN archived_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN archive_reason text;

ALTER TABLE public.lecturers
  ADD COLUMN archived_at timestamptz,
  ADD COLUMN archived_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN archive_reason text;

CREATE UNIQUE INDEX m5_faculties_code_upper_uq ON public.faculties (upper(btrim(code)));
CREATE UNIQUE INDEX m5_courses_code_upper_uq ON public.courses (upper(btrim(code)));
CREATE UNIQUE INDEX m5_lecturers_email_lower_uq ON public.lecturers (lower(btrim(email)))
  WHERE email IS NOT NULL AND btrim(email) <> '';
CREATE INDEX m5_faculties_active_idx ON public.faculties (code) WHERE archived_at IS NULL;
CREATE INDEX m5_courses_active_idx ON public.courses (faculty_id, code) WHERE archived_at IS NULL;
CREATE INDEX m5_lecturers_active_idx ON public.lecturers (faculty_id, full_name) WHERE archived_at IS NULL;

-- Enforce M5-D02 invariant at DB level: auto-mod can only AUTO_HIDE within valid threshold bounds.
UPDATE public.auto_mod_settings
  SET threshold_count = GREATEST(1, LEAST(50, threshold_count)),
      action_to_take = 'AUTO_HIDE'
  WHERE threshold_count < 1 OR threshold_count > 50 OR action_to_take <> 'AUTO_HIDE';

ALTER TABLE public.auto_mod_settings
  ADD CONSTRAINT m5_auto_mod_threshold_range CHECK (threshold_count BETWEEN 1 AND 50),
  ADD CONSTRAINT m5_auto_mod_action_allowed CHECK (action_to_take = 'AUTO_HIDE');

CREATE INDEX m5_reports_queue_idx ON public.content_reports (status, target_type, target_id, created_at DESC, id DESC);
CREATE INDEX m5_karma_ledger_user_order_idx ON public.karma_ledger (user_id, created_at DESC, id DESC);

CREATE TABLE public.m5_admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  actor_type text NOT NULL CHECK (actor_type IN ('ADMIN', 'MODERATOR', 'SYSTEM')),
  scope text NOT NULL CHECK (scope IN ('MODERATION', 'USER_SANCTION', 'IDENTITY_TRACE', 'CATALOG', 'SETTINGS')),
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  target_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) > 0),
  result text NOT NULL DEFAULT 'SUCCESS' CHECK (result IN ('SUCCESS', 'NOOP', 'DENIED')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  legacy_action_id uuid UNIQUE REFERENCES public.moderation_actions(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX m5_audit_created_idx ON public.m5_admin_audit_logs (created_at DESC, id DESC);
CREATE INDEX m5_audit_scope_created_idx ON public.m5_admin_audit_logs (scope, created_at DESC, id DESC);
CREATE INDEX m5_audit_action_created_idx ON public.m5_admin_audit_logs (action, created_at DESC, id DESC);
CREATE INDEX m5_audit_target_idx ON public.m5_admin_audit_logs (target_type, target_id, created_at DESC);
CREATE INDEX m5_audit_actor_idx ON public.m5_admin_audit_logs (actor_id, created_at DESC) WHERE actor_id IS NOT NULL;
ALTER TABLE public.m5_admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- Backfill historical moderation_actions into unified audit trail without mutating existing rows.
INSERT INTO public.m5_admin_audit_logs (
  actor_id, actor_type, scope, action, target_type, target_id, target_user_id,
  reason, result, metadata, legacy_action_id, created_at
)
SELECT
  ma.moderator_id,
  CASE
    WHEN ma.moderator_id IS NULL THEN 'SYSTEM'
    WHEN u.role = 'ADMIN' THEN 'ADMIN'
    ELSE 'MODERATOR'
  END,
  CASE
    WHEN ma.action_taken IN ('WARN', 'TEMPORARY_BAN', 'PERMANENT_BAN', 'RESTORE_USER', 'SUSPENSION_EXPIRED') THEN 'USER_SANCTION'
    ELSE 'MODERATION'
  END,
  ma.action_taken,
  ma.target_type,
  ma.target_id,
  ma.target_user_id,
  COALESCE(NULLIF(btrim(ma.reason), ''), 'Hành động kiểm duyệt lịch sử'),
  'SUCCESS',
  CASE WHEN ma.expires_at IS NOT NULL THEN jsonb_build_object('expiresAt', ma.expires_at, 'migrated', true)
    ELSE jsonb_build_object('migrated', true) END,
  ma.id,
  ma.created_at
FROM public.moderation_actions ma
LEFT JOIN public.users u ON u.id = ma.moderator_id
ON CONFLICT (legacy_action_id) DO NOTHING;

CREATE FUNCTION public.m5_immutable_audit() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  RAISE EXCEPTION USING ERRCODE = 'PT403', MESSAGE = 'AUDIT_LOG_IMMUTABLE';
END;
$$;

CREATE TRIGGER m5_audit_immutable BEFORE UPDATE OR DELETE ON public.m5_admin_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.m5_immutable_audit();

-- ----------------------------------------------------------------------------
-- 2. INTERNAL HELPERS
-- ----------------------------------------------------------------------------

CREATE FUNCTION public.m5_try_uuid(p_text text) RETURNS uuid
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, public AS $$
  SELECT CASE
    WHEN p_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN p_text::uuid
    ELSE NULL
  END;
$$;

CREATE FUNCTION public.m5_require_admin(p_actor uuid) RETURNS public.user_role
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public AS $$
DECLARE v_role public.user_role;
BEGIN
  v_role := public.m2_actor(p_actor, true);
  IF v_role <> 'ADMIN' THEN
    PERFORM public.m2_fail(403, 'ADMIN_ROLE_REQUIRED');
  END IF;
  RETURN v_role;
END;
$$;

CREATE FUNCTION public.m5_write_audit(
  p_actor uuid,
  p_actor_type text,
  p_scope text,
  p_action text,
  p_target_type text,
  p_target_id text,
  p_target_user uuid,
  p_reason text,
  p_result text DEFAULT 'SUCCESS',
  p_metadata jsonb DEFAULT '{}'::jsonb,
  p_legacy_action_id uuid DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE v_id uuid;
BEGIN
  INSERT INTO public.m5_admin_audit_logs (
    actor_id, actor_type, scope, action, target_type, target_id,
    target_user_id, reason, result, metadata, legacy_action_id
  )
  VALUES (
    p_actor, p_actor_type, p_scope, p_action, p_target_type, p_target_id,
    p_target_user, btrim(p_reason), p_result, COALESCE(p_metadata, '{}'::jsonb), p_legacy_action_id
  )
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE FUNCTION public.m5_is_anonymous_content(p_type text, p_target_id text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT CASE p_type
    WHEN 'POST' THEN COALESCE((SELECT p.is_anonymous FROM public.posts p WHERE p.id = public.m5_try_uuid(p_target_id)), false)
    WHEN 'COMMENT' THEN COALESCE((SELECT c.is_anonymous FROM public.comments c WHERE c.id = public.m5_try_uuid(p_target_id)), false)
    WHEN 'COURSE_REVIEW' THEN COALESCE((SELECT r.is_anonymous FROM public.course_reviews r WHERE r.id = public.m5_try_uuid(p_target_id)), false)
    ELSE false
  END;
$$;

-- ----------------------------------------------------------------------------
-- 3. SUSPENSION EXPIRY & M1 LIVE ACCOUNT-STATUS INTEGRATION (M5-D06)
-- ----------------------------------------------------------------------------

CREATE FUNCTION public.m5_expire_suspension_if_due(p_user uuid) RETURNS boolean
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_now timestamptz := clock_timestamp();
  v_mod_id uuid;
BEGIN
  SELECT * INTO v_user FROM public.users WHERE id = p_user FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF v_user.status = 'SUSPENDED' AND v_user.suspended_until IS NOT NULL AND v_user.suspended_until <= v_now THEN
    UPDATE public.users
      SET status = 'ACTIVE',
          suspended_until = NULL,
          sanction_reason = NULL,
          sanction_updated_at = v_now
      WHERE id = p_user;

    INSERT INTO public.moderation_actions (
      moderator_id, target_user_id, target_type, target_id, action_taken, reason
    )
    VALUES (
      NULL, p_user, 'USER', p_user::text, 'SUSPENSION_EXPIRED',
      'Hết thời hạn đình chỉ tạm thời theo lịch.'
    )
    RETURNING id INTO v_mod_id;

    PERFORM public.m5_write_audit(
      NULL, 'SYSTEM', 'USER_SANCTION', 'SUSPENSION_EXPIRED', 'USER', p_user::text, p_user,
      'Hết thời hạn đình chỉ tạm thời theo lịch.', 'SUCCESS',
      jsonb_build_object(
        'previousStatus', 'SUSPENDED',
        'nextStatus', 'ACTIVE',
        'expiredAt', v_user.suspended_until
      ),
      v_mod_id
    );
    RETURN true;
  END IF;
  RETURN false;
END;
$$;

CREATE FUNCTION public.m5_expire_due_suspensions(p_user uuid DEFAULT NULL) RETURNS integer
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_id uuid;
  v_count int := 0;
BEGIN
  IF p_user IS NOT NULL THEN
    RETURN CASE WHEN public.m5_expire_suspension_if_due(p_user) THEN 1 ELSE 0 END;
  END IF;
  FOR v_id IN
    SELECT id FROM public.users
    WHERE status = 'SUSPENDED' AND suspended_until IS NOT NULL AND suspended_until <= clock_timestamp()
    ORDER BY id
  LOOP
    IF public.m5_expire_suspension_if_due(v_id) THEN
      v_count := v_count + 1;
    END IF;
  END LOOP;
  RETURN v_count;
END;
$$;

-- Compatible M1 live session check: expires due suspensions without resurrecting revoked sessions.
CREATE OR REPLACE FUNCTION public.m1_live_session(p_sid uuid, p_user uuid)
RETURNS jsonb LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_row record;
BEGIN
  SELECT u.email, u.role, u.is_verified_student, u.status, u.suspended_until,
         p.anonymous_handle,
         (s.revoked_at IS NULL AND s.expires_at > clock_timestamp()) AS session_active
  INTO v_row
  FROM public.identity_sessions s
  JOIN public.users u ON u.id = s.user_id
  LEFT JOIN public.academic_profiles p ON p.user_id = u.id
  WHERE s.id = p_sid AND u.id = p_user;

  IF NOT FOUND THEN RETURN NULL; END IF;

  IF v_row.status = 'SUSPENDED' AND v_row.suspended_until IS NOT NULL AND v_row.suspended_until <= clock_timestamp() THEN
    IF public.m5_expire_suspension_if_due(p_user) THEN
      v_row.status := 'ACTIVE'::public.user_status;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'email', v_row.email,
    'role', v_row.role,
    'isVerifiedStudent', v_row.is_verified_student,
    'status', v_row.status,
    'anonymousHandle', v_row.anonymous_handle,
    'sessionActive', v_row.session_active
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.m1_start_session(p_user uuid, p_expected_hash text, p_sid uuid, p_refresh_hash text)
RETURNS text LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE u public.users%ROWTYPE;
BEGIN
  SELECT * INTO u FROM public.users WHERE id = p_user FOR UPDATE;
  IF NOT FOUND OR p_expected_hash IS NULL OR u.password_hash IS DISTINCT FROM p_expected_hash THEN RETURN 'invalid'; END IF;
  IF u.status = 'SUSPENDED' AND u.suspended_until IS NOT NULL AND u.suspended_until <= clock_timestamp() THEN
    PERFORM public.m5_expire_suspension_if_due(u.id);
    SELECT * INTO u FROM public.users WHERE id = p_user;
  END IF;
  IF u.status NOT IN ('ACTIVE', 'WARNED') THEN RETURN 'restricted'; END IF;
  INSERT INTO public.identity_sessions(id, user_id, refresh_hash) VALUES (p_sid, u.id, p_refresh_hash);
  UPDATE public.users SET last_login_at = clock_timestamp() WHERE id = u.id;
  RETURN 'ok';
END;
$$;

CREATE OR REPLACE FUNCTION public.m1_issue_otp(p_email text, p_purpose text, p_digest text, p_other_digest text,
    p_name text, p_password_hash text, p_handle text)
RETURNS uuid LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE u public.users%ROWTYPE; challenge uuid; t timestamptz;
BEGIN
  IF p_purpose = 'VERIFY' AND p_name IS NOT NULL THEN
    INSERT INTO public.users(email, password_hash) VALUES (p_email, p_password_hash)
      ON CONFLICT ((lower(btrim(email)))) DO NOTHING RETURNING id INTO challenge;
    IF challenge IS NOT NULL THEN
      INSERT INTO public.academic_profiles(user_id, full_name, anonymous_handle) VALUES (challenge, p_name, p_handle);
    END IF;
  END IF;
  SELECT * INTO u FROM public.users WHERE lower(btrim(email)) = p_email FOR UPDATE;
  IF FOUND AND u.status = 'SUSPENDED' AND u.suspended_until IS NOT NULL AND u.suspended_until <= clock_timestamp() THEN
    PERFORM public.m5_expire_suspension_if_due(u.id);
    SELECT * INTO u FROM public.users WHERE id = u.id;
  END IF;
  IF NOT FOUND OR u.status NOT IN ('ACTIVE', 'WARNED')
    OR (p_purpose = 'VERIFY' AND (u.is_verified_student OR u.password_hash IS NULL)) THEN RETURN NULL; END IF;
  t := clock_timestamp();
  IF EXISTS (SELECT 1 FROM public.student_verifications WHERE user_id = u.id AND otp_version = 1
    AND otp_hash = CASE WHEN purpose = p_purpose THEN p_digest ELSE p_other_digest END
    AND created_at > t - interval '30 minutes')
  THEN RETURN NULL; END IF;
  UPDATE public.student_verifications SET invalidated_at = t
    WHERE user_id = u.id AND purpose = p_purpose AND otp_version = 1 AND verified_at IS NULL AND invalidated_at IS NULL;
  INSERT INTO public.student_verifications(user_id, edu_email, purpose, otp_version, otp_hash, expires_at, last_sent_at, created_at)
    VALUES (u.id, p_email, p_purpose, 1, p_digest, t + interval '5 minutes', t, t) RETURNING id INTO challenge;
  RETURN challenge;
END;
$$;

CREATE OR REPLACE FUNCTION public.m1_consume_otp(p_email text, p_purpose text, p_digest text,
    p_expected_hash text, p_new_hash text, p_sid uuid, p_refresh_hash text)
RETURNS uuid LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE u public.users%ROWTYPE; c public.student_verifications%ROWTYPE; t timestamptz;
BEGIN
  SELECT * INTO u FROM public.users WHERE lower(btrim(email)) = p_email FOR UPDATE;
  IF FOUND AND u.status = 'SUSPENDED' AND u.suspended_until IS NOT NULL AND u.suspended_until <= clock_timestamp() THEN
    PERFORM public.m5_expire_suspension_if_due(u.id);
    SELECT * INTO u FROM public.users WHERE id = u.id;
  END IF;
  IF NOT FOUND OR u.status NOT IN ('ACTIVE', 'WARNED') OR (p_purpose = 'VERIFY' AND u.is_verified_student)
    THEN RETURN NULL; END IF;
  SELECT * INTO c FROM public.student_verifications WHERE user_id = u.id AND purpose = p_purpose AND otp_version = 1
    ORDER BY created_at DESC, id DESC LIMIT 1 FOR UPDATE;
  t := clock_timestamp();
  IF c.id IS NULL OR c.invalidated_at IS NOT NULL OR c.verified_at IS NOT NULL
    OR c.expires_at <= t OR c.attempts >= c.max_attempts THEN RETURN NULL; END IF;
  UPDATE public.student_verifications SET attempts = attempts + 1 WHERE id = c.id;
  IF c.otp_hash IS DISTINCT FROM p_digest OR
    (p_purpose = 'VERIFY' AND (p_expected_hash IS NULL OR u.password_hash IS DISTINCT FROM p_expected_hash))
    THEN RETURN NULL; END IF;
  UPDATE public.student_verifications SET verified_at = t WHERE id = c.id;
  IF p_purpose = 'VERIFY' THEN
    UPDATE public.users SET is_verified_student = true, verified_at = t, last_login_at = t,
      role = CASE WHEN role = 'UNVERIFIED_USER' THEN 'VERIFIED_STUDENT'::public.user_role ELSE role END WHERE id = u.id;
  ELSE
    UPDATE public.users SET password_hash = p_new_hash WHERE id = u.id;
    UPDATE public.student_verifications SET invalidated_at = t
      WHERE user_id = u.id AND verified_at IS NULL AND invalidated_at IS NULL;
  END IF;
  UPDATE public.identity_sessions SET revoked_at = t WHERE user_id = u.id AND revoked_at IS NULL;
  IF p_purpose = 'VERIFY' THEN
    INSERT INTO public.identity_sessions(id, user_id, refresh_hash) VALUES (p_sid, u.id, p_refresh_hash);
  END IF;
  RETURN u.id;
END;
$$;

-- Reject switching profile faculty to an archived faculty while preserving existing historical faculty link.
CREATE OR REPLACE FUNCTION public.m1_update_profile(p_user uuid, p_patch jsonb, p_skills jsonb)
RETURNS text LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  u public.users%ROWTYPE;
  profile public.academic_profiles%ROWTYPE;
  v_prev_faculty uuid;
  v_fac_archived timestamptz;
  violated text;
BEGIN
  SELECT * INTO u FROM public.users WHERE id = p_user FOR UPDATE;
  IF NOT FOUND OR u.status NOT IN ('ACTIVE', 'WARNED') THEN RETURN 'restricted'; END IF;
  SELECT * INTO profile FROM public.academic_profiles WHERE user_id = p_user FOR UPDATE;
  IF NOT FOUND THEN RETURN 'missing'; END IF;
  v_prev_faculty := profile.faculty_id;
  profile := jsonb_populate_record(profile, p_patch);
  IF profile.faculty_id IS NOT NULL AND profile.faculty_id IS DISTINCT FROM v_prev_faculty THEN
    SELECT archived_at INTO v_fac_archived FROM public.faculties WHERE id = profile.faculty_id FOR SHARE;
    IF NOT FOUND THEN RETURN 'faculty'; END IF;
    IF v_fac_archived IS NOT NULL THEN RETURN 'faculty_archived'; END IF;
  END IF;
  UPDATE public.academic_profiles SET full_name = profile.full_name, avatar_url = profile.avatar_url,
    student_code = profile.student_code, faculty_id = profile.faculty_id, major = profile.major,
    cohort = profile.cohort, class_name = profile.class_name, career_goal = profile.career_goal, bio = profile.bio
    WHERE user_id = p_user;
  IF p_skills IS NOT NULL THEN
    DELETE FROM public.user_skills WHERE user_id = p_user;
    INSERT INTO public.user_skills(user_id, skill_name, category, proficiency_level)
      SELECT p_user, x.skill_name, x.category, x.proficiency_level FROM jsonb_to_recordset(p_skills)
      AS x(skill_name text, category public.skill_category, proficiency_level public.skill_proficiency);
  END IF;
  RETURN 'ok';
EXCEPTION WHEN unique_violation OR foreign_key_violation THEN
  GET STACKED DIAGNOSTICS violated = CONSTRAINT_NAME;
  CASE violated
    WHEN 'academic_profiles_student_code_key' THEN RETURN 'student_code';
    WHEN 'academic_profiles_faculty_id_fkey' THEN RETURN 'faculty';
    WHEN 'uq_user_skill' THEN RETURN 'skills';
    ELSE RAISE;
  END CASE;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. CATALOG ARCHIVE-AWARE EXTENSIONS FOR M2 & SHARED DEV 2 CONTRACT (M5-D07)
-- ----------------------------------------------------------------------------

CREATE FUNCTION public.m5_assert_active_catalog(
  p_faculty uuid DEFAULT NULL,
  p_course uuid DEFAULT NULL,
  p_lecturer uuid DEFAULT NULL
) RETURNS boolean
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public AS $$
DECLARE
  v_fac public.faculties%ROWTYPE;
  v_course public.courses%ROWTYPE;
  v_lec public.lecturers%ROWTYPE;
BEGIN
  IF p_faculty IS NOT NULL THEN
    SELECT * INTO v_fac FROM public.faculties WHERE id = p_faculty;
    IF NOT FOUND THEN PERFORM public.m2_fail(404, 'FACULTY_NOT_FOUND'); END IF;
    IF v_fac.archived_at IS NOT NULL THEN PERFORM public.m2_fail(409, 'FACULTY_ARCHIVED'); END IF;
  END IF;
  IF p_course IS NOT NULL THEN
    SELECT * INTO v_course FROM public.courses WHERE id = p_course;
    IF NOT FOUND THEN PERFORM public.m2_fail(404, 'COURSE_NOT_FOUND'); END IF;
    IF v_course.archived_at IS NOT NULL THEN PERFORM public.m2_fail(409, 'COURSE_ARCHIVED'); END IF;
    IF p_faculty IS NOT NULL AND v_course.faculty_id <> p_faculty THEN
      PERFORM public.m2_fail(400, 'INVALID_POST_CONTEXT');
    END IF;
  END IF;
  IF p_lecturer IS NOT NULL THEN
    SELECT * INTO v_lec FROM public.lecturers WHERE id = p_lecturer;
    IF NOT FOUND THEN PERFORM public.m2_fail(404, 'LECTURER_NOT_FOUND'); END IF;
    IF v_lec.archived_at IS NOT NULL THEN PERFORM public.m2_fail(409, 'LECTURER_ARCHIVED'); END IF;
    IF p_faculty IS NOT NULL AND v_lec.faculty_id <> p_faculty THEN
      PERFORM public.m2_fail(404, 'LECTURER_NOT_FOUND');
    END IF;
    IF p_course IS NOT NULL AND v_lec.faculty_id <> v_course.faculty_id THEN
      PERFORM public.m2_fail(404, 'LECTURER_NOT_FOUND');
    END IF;
  END IF;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.m2_follows(p_actor uuid, p_code text, p_follow boolean) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_course uuid;
  v_archived timestamptz;
BEGIN
  PERFORM public.m2_actor(p_actor);
  IF p_code IS NULL THEN
    RETURN (SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', c.id, 'code', c.code, 'name', c.name,
      'faculty_id', c.faculty_id, 'credits', c.credits,
      'available', (c.archived_at IS NULL),
      'archived_at', c.archived_at
    ) ORDER BY c.code), '[]'::jsonb)
    FROM public.course_follows f JOIN public.courses c ON c.id = f.course_id
    WHERE f.user_id = p_actor);
  END IF;
  SELECT id, archived_at INTO v_course, v_archived FROM public.courses WHERE code = p_code FOR KEY SHARE;
  IF NOT FOUND AND p_follow THEN PERFORM public.m2_fail(404, 'COURSE_NOT_FOUND'); END IF;
  IF p_follow THEN
    IF v_archived IS NOT NULL THEN PERFORM public.m2_fail(409, 'COURSE_ARCHIVED'); END IF;
    INSERT INTO public.course_follows(user_id, course_id) VALUES (p_actor, v_course) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.course_follows WHERE user_id = p_actor AND course_id = v_course;
  END IF;
  RETURN jsonb_build_object('courseCode', p_code, 'followed', p_follow);
END;
$$;

CREATE OR REPLACE FUNCTION public.m2_save_post(p_actor uuid, p_post uuid, p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v public.posts%ROWTYPE;
  v_course_faculty uuid;
  v_course_archived timestamptz;
  v_fac_archived timestamptz;
  v_role public.user_role;
  v_tags uuid[];
  v_codes text[];
BEGIN
  v_role := public.m2_actor(p_actor);
  IF p_post IS NULL THEN
    v.author_id := p_actor;
    v.feed_scope := (p_input->>'feedScope')::public.feed_scope;
    v.faculty_id := (p_input->>'facultyId')::uuid;
    v.course_id := (p_input->>'courseId')::uuid;
    v.post_type := (p_input->>'postType')::public.post_type;
    v.is_anonymous := (p_input->>'isAnonymous')::boolean;
    IF v.post_type = 'ANNOUNCEMENT' THEN
      IF v_role NOT IN ('ADMIN','MODERATOR') THEN PERFORM public.m2_fail(403, 'ANNOUNCEMENT_FORBIDDEN'); END IF;
      IF v.is_anonymous THEN PERFORM public.m2_fail(400, 'ANNOUNCEMENT_CANNOT_BE_ANONYMOUS'); END IF;
    END IF;
    IF v.course_id IS NOT NULL THEN
      SELECT faculty_id, archived_at INTO v_course_faculty, v_course_archived
        FROM public.courses WHERE id = v.course_id FOR SHARE;
      IF NOT FOUND THEN PERFORM public.m2_fail(404, 'COURSE_NOT_FOUND'); END IF;
      IF v_course_archived IS NOT NULL THEN PERFORM public.m2_fail(409, 'COURSE_ARCHIVED'); END IF;
    END IF;
    IF (v.feed_scope = 'CAMPUS' AND (v.faculty_id IS NOT NULL OR v.course_id IS NOT NULL))
      OR (v.feed_scope = 'DEPARTMENT' AND (v.faculty_id IS NULL OR v.course_id IS NOT NULL))
      OR (v.feed_scope = 'COURSE' AND (v.course_id IS NULL OR (v.faculty_id IS NOT NULL AND v.faculty_id <> v_course_faculty)))
    THEN PERFORM public.m2_fail(400, 'INVALID_POST_CONTEXT'); END IF;
    v.faculty_id := COALESCE(v.faculty_id, v_course_faculty);
    IF v.faculty_id IS NOT NULL THEN
      SELECT archived_at INTO v_fac_archived FROM public.faculties WHERE id = v.faculty_id FOR SHARE;
      IF NOT FOUND THEN PERFORM public.m2_fail(404, 'FACULTY_NOT_FOUND'); END IF;
      IF v_fac_archived IS NOT NULL THEN PERFORM public.m2_fail(409, 'FACULTY_ARCHIVED'); END IF;
    END IF;
    INSERT INTO public.posts(author_id, feed_scope, faculty_id, course_id, post_type, is_anonymous,
      title, content_body, has_latex, has_code)
    VALUES (p_actor, v.feed_scope, v.faculty_id, v.course_id, v.post_type, v.is_anonymous,
      p_input->>'title', p_input->>'contentBody', (p_input->>'hasLatex')::boolean, (p_input->>'hasCode')::boolean)
    RETURNING * INTO v;
  ELSE
    SELECT * INTO v FROM public.posts WHERE id = p_post FOR UPDATE;
    IF NOT FOUND OR v.status <> 'PUBLISHED' THEN PERFORM public.m2_fail(404, 'POST_NOT_FOUND'); END IF;
    IF v.author_id <> p_actor THEN PERFORM public.m2_fail(403, 'POST_OWNER_REQUIRED'); END IF;
    UPDATE public.posts SET title = COALESCE(p_input->>'title', title),
      content_body = COALESCE(p_input->>'contentBody', content_body),
      has_latex = COALESCE((p_input->>'hasLatex')::boolean, has_latex),
      has_code = COALESCE((p_input->>'hasCode')::boolean, has_code)
      WHERE id = v.id RETURNING * INTO v;
  END IF;

  IF p_input ? 'courseTagIds' OR p_post IS NULL THEN
    v_tags := ARRAY(SELECT DISTINCT x::uuid FROM jsonb_array_elements_text(COALESCE(p_input->'courseTagIds','[]')) x);
    IF EXISTS (SELECT FROM unnest(v_tags) x WHERE NOT EXISTS (SELECT FROM public.courses WHERE id = x))
      THEN PERFORM public.m2_fail(404, 'COURSE_TAG_NOT_FOUND'); END IF;
    -- Newly added tags must be active; edits may retain already-attached historical archived tags.
    IF EXISTS (
      SELECT FROM unnest(v_tags) x
      JOIN public.courses c ON c.id = x
      WHERE c.archived_at IS NOT NULL
        AND (p_post IS NULL OR NOT EXISTS (
          SELECT FROM public.post_course_tags t WHERE t.post_id = v.id AND t.course_id = x
        ))
    ) THEN PERFORM public.m2_fail(409, 'COURSE_TAG_ARCHIVED'); END IF;
    DELETE FROM public.post_course_tags t WHERE t.post_id = v.id
      AND NOT (t.course_id = ANY(v_tags) OR t.course_id IS NOT DISTINCT FROM v.course_id);
  END IF;
  v_codes := ARRAY(SELECT DISTINCT upper(m[1]) FROM regexp_matches(v.title || ' ' || v.content_body,
    '#([A-Z]{2,4}[0-9]{3,4}[A-Z]?)(?![[:alnum:]_])', 'gi') m);
  INSERT INTO public.post_course_tags(post_id, course_id)
    SELECT v.id, c.id FROM public.courses c
    WHERE c.id = v.course_id
       OR c.id = ANY(v_tags)
       OR (c.code = ANY(v_codes) AND c.archived_at IS NULL)
    ON CONFLICT DO NOTHING;
  IF p_input ? 'attachments' THEN
    DELETE FROM public.post_attachments WHERE post_id = v.id;
    INSERT INTO public.post_attachments(post_id, file_url, file_name, file_type, file_size)
      SELECT v.id, a->>'fileUrl', a->>'fileName', a->>'fileType', (a->>'fileSize')::int
      FROM jsonb_array_elements(p_input->'attachments') a;
  END IF;
  RETURN public.m2_post_projection(v, p_actor);
END;
$$;

CREATE OR REPLACE FUNCTION public.m2_course_projection(c public.courses) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT (to_jsonb(c) - 'created_at' - 'updated_at' - 'archived_by' - 'archive_reason') || jsonb_build_object(
    'is_archived', (c.archived_at IS NOT NULL),
    'faculty', (SELECT jsonb_build_object('id', id, 'code', code, 'name', name, 'is_archived', (archived_at IS NOT NULL))
                FROM public.faculties WHERE id = c.faculty_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.m2_review_directory(p_faculty uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT jsonb_build_object(
    'courses', COALESCE((SELECT jsonb_agg(public.m2_course_projection(c)
      || jsonb_build_object('aggregate', public.m2_review_aggregate(c.id)) ORDER BY c.code)
      FROM public.courses c
      WHERE c.archived_at IS NULL AND (p_faculty IS NULL OR c.faculty_id = p_faculty)), '[]'::jsonb),
    'lecturers', COALESCE((SELECT jsonb_agg(public.m2_lecturer_projection(l) || jsonb_build_object('faculty',
      jsonb_build_object('id', f.id, 'code', f.code, 'name', f.name)) ORDER BY l.full_name, l.id)
      FROM public.lecturers l JOIN public.faculties f ON f.id = l.faculty_id
      WHERE l.archived_at IS NULL AND f.archived_at IS NULL AND (p_faculty IS NULL OR l.faculty_id = p_faculty)), '[]'::jsonb)
  );
$$;

-- Historical course pages stay readable even when archived; selectable lecturers exclude archived ones.
CREATE OR REPLACE FUNCTION public.m2_review_detail(p_code text) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT jsonb_build_object(
    'course', public.m2_course_projection(c),
    'aggregate', public.m2_review_aggregate(c.id),
    'reviews', COALESCE((SELECT jsonb_agg(public.m2_review_projection(r) ORDER BY r.created_at DESC, r.id DESC)
      FROM public.course_reviews r WHERE r.course_id = c.id AND r.status = 'PUBLISHED'), '[]'::jsonb),
    'lecturers', COALESCE((SELECT jsonb_agg(public.m2_lecturer_projection(l) ORDER BY l.full_name, l.id)
      FROM public.lecturers l WHERE l.faculty_id = c.faculty_id AND l.archived_at IS NULL), '[]'::jsonb)
  )
  FROM public.courses c WHERE c.code = p_code;
$$;

CREATE OR REPLACE FUNCTION public.m2_create_review(p_actor uuid, p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_course uuid := (p_input->>'courseId')::uuid;
  v_lecturer uuid := (p_input->>'lecturerId')::uuid;
  v public.course_reviews%ROWTYPE;
  v_faculty uuid;
  v_course_archived timestamptz;
  v_lec_archived timestamptz;
  v_aggregate jsonb;
BEGIN
  PERFORM public.m2_actor(p_actor);
  SELECT faculty_id, archived_at INTO v_faculty, v_course_archived
    FROM public.courses WHERE id = v_course FOR UPDATE;
  IF NOT FOUND THEN PERFORM public.m2_fail(404, 'COURSE_NOT_FOUND'); END IF;
  IF v_course_archived IS NOT NULL THEN PERFORM public.m2_fail(409, 'COURSE_ARCHIVED'); END IF;
  IF v_lecturer IS NOT NULL THEN
    SELECT archived_at INTO v_lec_archived FROM public.lecturers WHERE id = v_lecturer AND faculty_id = v_faculty FOR SHARE;
    IF NOT FOUND THEN PERFORM public.m2_fail(404, 'LECTURER_NOT_FOUND'); END IF;
    IF v_lec_archived IS NOT NULL THEN PERFORM public.m2_fail(409, 'LECTURER_ARCHIVED'); END IF;
  END IF;
  INSERT INTO public.course_reviews(course_id, lecturer_id, author_id, semester, difficulty_score, workload_score,
    grading_fairness_score, teaching_quality_score, reading_load_score, review_content, tips_for_junior, expected_grade, is_anonymous)
  VALUES (v_course, v_lecturer, p_actor, p_input->>'semester', (p_input->>'difficultyScore')::int,
    (p_input->>'workloadScore')::int, (p_input->>'gradingFairnessScore')::int, (p_input->>'teachingQualityScore')::int,
    (p_input->>'readingLoadScore')::int, p_input->>'reviewContent', p_input->>'tipsForJunior', p_input->>'expectedGrade',
    (p_input->>'isAnonymous')::boolean)
  ON CONFLICT ON CONSTRAINT uq_course_review_per_semester DO NOTHING RETURNING * INTO v;
  IF NOT FOUND THEN PERFORM public.m2_fail(409, 'DUPLICATE_REVIEW'); END IF;
  v_aggregate := public.m2_refresh_review_aggregate(v_course, NULL);
  IF v_lecturer IS NOT NULL THEN PERFORM public.m2_refresh_review_aggregate(v_course, v_lecturer); END IF;
  RETURN jsonb_build_object('review', public.m2_review_projection(v), 'aggregate', v_aggregate);
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. REPORTING, AUTO-MODERATION & FULL MODERATION LIFECYCLE (M5.1 & M5.2)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.m2_moderation_target(p_type text, p_target uuid)
RETURNS TABLE(author_id uuid, status public.content_status, visible boolean)
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE v_root uuid;
BEGIN
  CASE p_type
    WHEN 'POST' THEN
      RETURN QUERY SELECT p.author_id, p.status, p.status = 'PUBLISHED' FROM public.posts p WHERE p.id = p_target FOR UPDATE;
    WHEN 'COMMENT' THEN
      SELECT c.post_id INTO v_root FROM public.comments c WHERE c.id = p_target;
      PERFORM FROM public.posts WHERE id = v_root FOR UPDATE;
      RETURN QUERY SELECT c.author_id, c.status, public.m2_comment_visible(v_root, c.id)
        FROM public.comments c WHERE c.id = p_target;
    WHEN 'COURSE_REVIEW' THEN
      SELECT r.course_id INTO v_root FROM public.course_reviews r WHERE r.id = p_target;
      PERFORM FROM public.courses WHERE id = v_root FOR UPDATE;
      RETURN QUERY SELECT r.author_id, r.status, r.status = 'PUBLISHED' FROM public.course_reviews r WHERE r.id = p_target;
    WHEN 'DOCUMENT' THEN
      RETURN QUERY SELECT d.uploader_id, d.status, d.status = 'PUBLISHED' FROM public.documents d WHERE d.id = p_target FOR UPDATE;
    ELSE PERFORM public.m2_fail(400, 'INVALID_REPORT_TARGET');
  END CASE;
END;
$$;

CREATE OR REPLACE FUNCTION public.m2_set_moderation_status(p_type text, p_target uuid, p_status public.content_status)
RETURNS boolean LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE v_root uuid; v_lecturer uuid;
BEGIN
  -- Never restore owner-removed posts or confirmed-violation DELETED content.
  CASE p_type
    WHEN 'POST' THEN
      UPDATE public.posts SET status = p_status
        WHERE id = p_target AND status <> p_status AND owner_removed_at IS NULL AND status <> 'DELETED'
        RETURNING id INTO v_root;
      IF v_root IS NOT NULL THEN PERFORM public.m2_refresh_thread(v_root); END IF;
    WHEN 'COMMENT' THEN
      UPDATE public.comments SET status = p_status
        WHERE id = p_target AND status <> p_status AND status <> 'DELETED'
        RETURNING post_id INTO v_root;
      IF v_root IS NOT NULL THEN PERFORM public.m2_refresh_thread(v_root); END IF;
    WHEN 'COURSE_REVIEW' THEN
      UPDATE public.course_reviews SET status = p_status
        WHERE id = p_target AND status <> p_status AND status <> 'DELETED'
        RETURNING course_id, lecturer_id INTO v_root, v_lecturer;
      IF v_root IS NOT NULL THEN
        PERFORM public.m2_refresh_review_aggregate(v_root, NULL);
        IF v_lecturer IS NOT NULL THEN PERFORM public.m2_refresh_review_aggregate(v_root, v_lecturer); END IF;
      END IF;
    WHEN 'DOCUMENT' THEN
      UPDATE public.documents SET status = p_status
        WHERE id = p_target AND status <> p_status AND status <> 'DELETED'
        RETURNING id INTO v_root;
    ELSE PERFORM public.m2_fail(400, 'INVALID_REPORT_TARGET');
  END CASE;
  RETURN v_root IS NOT NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.m2_submit_report(p_actor uuid, p_type text, p_target uuid, p_reason text,
  p_description text, p_default_threshold int) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v record;
  v_report public.content_reports%ROWTYPE;
  v_count int;
  v_threshold int;
  v_enabled boolean;
  v_auto_action text;
  v_hidden boolean := false;
  v_mod_id uuid;
BEGIN
  PERFORM public.m2_actor(p_actor);
  IF p_type NOT IN ('POST', 'COMMENT', 'COURSE_REVIEW', 'DOCUMENT') THEN
    PERFORM public.m2_fail(400, 'INVALID_REPORT_TARGET');
  END IF;
  IF p_reason NOT IN ('LEAKED_EXAM', 'HARASSMENT_TOXIC', 'COPYRIGHT_WRONG_DOC', 'SPAM') THEN
    PERFORM public.m2_fail(400, 'INVALID_REPORT_REASON_CODE');
  END IF;

  -- Server-side rate limiting per verified reporter (atomic via M1 rate limit primitive).
  IF NOT public.m1_take_limit('m5:report:60s:' || p_actor::text, 60, 10)
     OR NOT public.m1_take_limit('m5:report:3600s:' || p_actor::text, 3600, 30) THEN
    PERFORM public.m2_fail(429, 'REPORT_RATE_LIMIT');
  END IF;

  SELECT * INTO v FROM public.m2_moderation_target(p_type, p_target);
  IF NOT FOUND OR NOT v.visible THEN PERFORM public.m2_fail(404, 'REPORT_TARGET_NOT_FOUND'); END IF;

  INSERT INTO public.content_reports(reporter_id, target_type, target_id, reason_code, description)
    VALUES (p_actor, p_type, p_target::text, p_reason, NULLIF(btrim(COALESCE(p_description, '')), ''))
    ON CONFLICT ON CONSTRAINT uq_content_reports_reporter_target DO NOTHING RETURNING * INTO v_report;
  IF NOT FOUND THEN PERFORM public.m2_fail(409, 'DUPLICATE_REPORT'); END IF;

  SELECT threshold_count, is_enabled, action_to_take
    INTO v_threshold, v_enabled, v_auto_action
    FROM public.auto_mod_settings WHERE reason_code = p_reason;

  -- Count distinct eligible reporters for this target & reason.
  SELECT count(DISTINCT r.reporter_id) INTO v_count
  FROM public.content_reports r
  JOIN public.users u ON u.id = r.reporter_id
  WHERE r.target_type = p_type
    AND r.target_id = p_target::text
    AND r.status = 'PENDING'
    AND r.reason_code = p_reason
    AND u.is_verified_student
    AND u.status IN ('ACTIVE', 'WARNED');

  IF COALESCE(v_enabled, true)
     AND COALESCE(v_auto_action, 'AUTO_HIDE') = 'AUTO_HIDE'
     AND v_count >= COALESCE(v_threshold, p_default_threshold) THEN
    v_hidden := public.m2_set_moderation_status(p_type, p_target, 'HIDDEN_PENDING_REVIEW');
    IF v_hidden THEN
      INSERT INTO public.moderation_actions(moderator_id, target_user_id, target_type, target_id, action_taken, reason)
        VALUES (NULL, v.author_id, p_type, p_target::text, 'AUTO_HIDE',
          'Tự động tạm ẩn chờ kiểm duyệt: đạt ngưỡng báo cáo (' || p_reason || ', ' || v_count || ' người báo cáo).')
        RETURNING id INTO v_mod_id;
      PERFORM public.m5_write_audit(
        NULL, 'SYSTEM', 'MODERATION', 'AUTO_HIDE', p_type, p_target::text, v.author_id,
        'Tự động tạm ẩn chờ kiểm duyệt: đạt ngưỡng báo cáo (' || p_reason || ').',
        'SUCCESS',
        jsonb_build_object(
          'reasonCode', p_reason,
          'distinctReporters', v_count,
          'threshold', COALESCE(v_threshold, p_default_threshold),
          'previousStatus', v.status,
          'nextStatus', 'HIDDEN_PENDING_REVIEW'
        ),
        v_mod_id
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'report', to_jsonb(v_report),
    'autoHidden', v_hidden,
    'currentReportCount', v_count,
    'recipient', CASE WHEN v_hidden THEN v.author_id END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.m2_moderate(p_actor uuid, p_type text, p_target uuid, p_resolution text,
  p_action text, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_role public.user_role;
  v record;
  v_count int := 0;
  v_changed boolean := false;
  v_action public.moderation_actions%ROWTYPE;
  v_delta int := 0;
  v_effective_action text := p_action;
  v_audit_action text;
  v_reason text := COALESCE(NULLIF(btrim(COALESCE(p_reason, '')), ''), 'Quyết định kiểm duyệt nội dung');
  v_next_status text;
  v_is_anon boolean := false;
BEGIN
  v_role := public.m2_actor(p_actor, true);
  SELECT * INTO v FROM public.m2_moderation_target(p_type, p_target);
  IF NOT FOUND THEN PERFORM public.m2_fail(404, 'REPORT_TARGET_NOT_FOUND'); END IF;
  v_is_anon := public.m5_is_anonymous_content(p_type, p_target::text);
  v_next_status := v.status::text;

  IF p_resolution IS NOT NULL THEN
    IF p_resolution NOT IN ('RESOLVED_DISMISSED', 'RESOLVED_REMOVED') THEN
      PERFORM public.m2_fail(400, 'INVALID_REPORT_STATUS');
    END IF;
    UPDATE public.content_reports
      SET status = p_resolution, reviewed_by = p_actor, reviewed_at = now()
      WHERE target_type = p_type AND target_id = p_target::text AND status = 'PENDING';
    GET DIAGNOSTICS v_count = ROW_COUNT;

    IF v_count = 0 THEN
      RETURN jsonb_build_object(
        'resolvedCount', 0,
        'actionTaken', 'NOOP',
        'action', NULL,
        'recipient', NULL,
        'karmaDelta', 0
      );
    END IF;

    IF p_resolution = 'RESOLVED_DISMISSED' THEN
      IF v.status = 'HIDDEN_PENDING_REVIEW' THEN
        v_changed := public.m2_set_moderation_status(p_type, p_target, 'PUBLISHED');
        IF v_changed THEN v_next_status := 'PUBLISHED'; END IF;
      END IF;
      v_effective_action := CASE WHEN v_changed THEN 'RESTORE_CONTENT' ELSE 'RESOLVE_REPORTS_DISMISSED' END;
      v_audit_action := v_effective_action;
    ELSE
      v_changed := public.m2_set_moderation_status(p_type, p_target, 'DELETED');
      IF v_changed THEN
        v_next_status := 'DELETED';
        v_delta := public.m2_record_karma(v.author_id, p_actor, 'CONTENT_REMOVED_VIOLATION', -20, p_type, p_target::text);
      END IF;
      v_effective_action := 'DELETE_CONTENT';
      v_audit_action := CASE WHEN v_changed THEN 'DELETE_CONTENT' ELSE 'RESOLVE_REPORTS_REMOVED' END;
    END IF;

    INSERT INTO public.moderation_actions(moderator_id, target_user_id, target_type, target_id, action_taken, reason)
      VALUES (p_actor, v.author_id, p_type, p_target::text, v_audit_action, v_reason)
      RETURNING * INTO v_action;
    PERFORM public.m5_write_audit(
      p_actor, v_role::text, 'MODERATION', v_audit_action, p_type, p_target::text, v.author_id,
      v_reason, 'SUCCESS',
      jsonb_build_object(
        'resolution', p_resolution,
        'resolvedReports', v_count,
        'previousStatus', v.status,
        'nextStatus', v_next_status,
        'karmaDelta', v_delta,
        'isAnonymousTarget', v_is_anon
      ),
      v_action.id
    );

    RETURN jsonb_build_object(
      'resolvedCount', v_count,
      'actionTaken', CASE WHEN NOT v_changed THEN 'UPDATED' WHEN v_effective_action = 'DELETE_CONTENT' THEN 'DELETED' ELSE 'RESTORED' END,
      'action', to_jsonb(v_action),
      'recipient', CASE WHEN v_changed AND v_effective_action = 'DELETE_CONTENT' THEN v.author_id ELSE NULL END,
      'karmaDelta', v_delta
    );
  END IF;

  -- Direct moderation actions without explicit resolution parameter.
  IF p_action = 'HIDE_CONTENT' THEN
    IF v.status = 'DELETED' THEN PERFORM public.m2_fail(409, 'CONTENT_ALREADY_REMOVED'); END IF;
    IF v.status = 'HIDDEN_PENDING_REVIEW' THEN PERFORM public.m2_fail(409, 'CONTENT_ALREADY_HIDDEN'); END IF;
    v_changed := public.m2_set_moderation_status(p_type, p_target, 'HIDDEN_PENDING_REVIEW');
    IF NOT v_changed THEN PERFORM public.m2_fail(409, 'INVALID_CONTENT_STATE'); END IF;
    v_next_status := 'HIDDEN_PENDING_REVIEW';
    v_audit_action := 'HIDE_CONTENT';
  ELSIF p_action = 'RESTORE_CONTENT' THEN
    IF v.status = 'DELETED' THEN PERFORM public.m2_fail(409, 'CONTENT_CANNOT_BE_RESTORED'); END IF;
    IF v.status <> 'HIDDEN_PENDING_REVIEW' THEN PERFORM public.m2_fail(409, 'CONTENT_NOT_HIDDEN'); END IF;
    v_changed := public.m2_set_moderation_status(p_type, p_target, 'PUBLISHED');
    IF NOT v_changed THEN PERFORM public.m2_fail(409, 'CONTENT_CANNOT_BE_RESTORED'); END IF;
    UPDATE public.content_reports
      SET status = 'RESOLVED_DISMISSED', reviewed_by = p_actor, reviewed_at = now()
      WHERE target_type = p_type AND target_id = p_target::text AND status = 'PENDING';
    GET DIAGNOSTICS v_count = ROW_COUNT;
    v_next_status := 'PUBLISHED';
    v_audit_action := 'RESTORE_CONTENT';
  ELSIF p_action = 'DELETE_CONTENT' THEN
    v_changed := public.m2_set_moderation_status(p_type, p_target, 'DELETED');
    IF v_changed THEN
      v_next_status := 'DELETED';
      UPDATE public.content_reports
        SET status = 'RESOLVED_REMOVED', reviewed_by = p_actor, reviewed_at = now()
        WHERE target_type = p_type AND target_id = p_target::text AND status = 'PENDING';
      GET DIAGNOSTICS v_count = ROW_COUNT;
      v_delta := public.m2_record_karma(v.author_id, p_actor, 'CONTENT_REMOVED_VIOLATION', -20, p_type, p_target::text);
    END IF;
    v_audit_action := 'DELETE_CONTENT';
  ELSE
    PERFORM public.m2_fail(400, 'INVALID_MODERATION_ACTION');
  END IF;

  IF v_changed THEN
    INSERT INTO public.moderation_actions(moderator_id, target_user_id, target_type, target_id, action_taken, reason)
      VALUES (p_actor, v.author_id, p_type, p_target::text, v_audit_action, v_reason)
      RETURNING * INTO v_action;
    PERFORM public.m5_write_audit(
      p_actor, v_role::text, 'MODERATION', v_audit_action, p_type, p_target::text, v.author_id,
      v_reason, 'SUCCESS',
      jsonb_build_object(
        'resolvedReports', v_count,
        'previousStatus', v.status,
        'nextStatus', v_next_status,
        'karmaDelta', v_delta,
        'isAnonymousTarget', v_is_anon
      ),
      v_action.id
    );
  END IF;

  RETURN jsonb_build_object(
    'resolvedCount', v_count,
    'actionTaken', CASE
      WHEN NOT v_changed THEN 'UPDATED'
      WHEN v_audit_action = 'DELETE_CONTENT' THEN 'DELETED'
      WHEN v_audit_action = 'HIDE_CONTENT' THEN 'HIDDEN'
      ELSE 'RESTORED'
    END,
    'action', CASE WHEN v_changed THEN to_jsonb(v_action) ELSE NULL END,
    'recipient', CASE WHEN v_changed AND v_audit_action IN ('DELETE_CONTENT', 'HIDE_CONTENT') THEN v.author_id ELSE NULL END,
    'karmaDelta', v_delta
  );
END;
$$;

CREATE FUNCTION public.m5_archive_legacy_reports(p_actor uuid, p_type text, p_target text, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_role public.user_role;
  v_count int := 0;
  v_mod_id uuid;
  v_reason text := COALESCE(NULLIF(btrim(COALESCE(p_reason, '')), ''), 'Lưu lịch sử báo cáo: tính năng đã ngừng hỗ trợ.');
BEGIN
  v_role := public.m2_actor(p_actor, true);
  IF p_type NOT IN ('MARKETPLACE_ITEM', 'HOUSING_LISTING') THEN
    PERFORM public.m2_fail(400, 'INVALID_REPORT_TARGET');
  END IF;
  UPDATE public.content_reports
    SET status = 'RESOLVED_DISMISSED', reviewed_by = p_actor, reviewed_at = now()
    WHERE target_type = p_type AND target_id = p_target AND status = 'PENDING';
  GET DIAGNOSTICS v_count = ROW_COUNT;

  IF v_count > 0 THEN
    INSERT INTO public.moderation_actions(moderator_id, target_user_id, target_type, target_id, action_taken, reason)
      VALUES (p_actor, NULL, p_type, p_target, 'ARCHIVE_LEGACY_REPORT', v_reason)
      RETURNING id INTO v_mod_id;
    PERFORM public.m5_write_audit(
      p_actor, v_role::text, 'MODERATION', 'ARCHIVE_LEGACY_REPORT', p_type, p_target, NULL,
      v_reason, 'SUCCESS',
      jsonb_build_object('resolvedReports', v_count, 'legacyRetired', true),
      v_mod_id
    );
  END IF;

  RETURN jsonb_build_object('resolvedCount', v_count, 'actionTaken', 'ARCHIVED_LEGACY');
END;
$$;

-- Target-grouped moderation queue with exact grouped pagination and zero anonymous-author disclosure.
CREATE FUNCTION public.m5_moderation_queue(p_actor uuid, p_filter jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public AS $$
DECLARE
  v_status text := COALESCE(NULLIF(p_filter->>'status', ''), 'PENDING');
  v_type text := NULLIF(p_filter->>'targetType', '');
  v_reason text := NULLIF(p_filter->>'reasonCode', '');
  v_page int := GREATEST(1, COALESCE((p_filter->>'page')::int, 1));
  v_limit int := LEAST(50, GREATEST(1, COALESCE((p_filter->>'limit')::int, 20)));
  v_data jsonb;
BEGIN
  PERFORM public.m2_actor(p_actor, true);
  IF v_status NOT IN ('PENDING', 'RESOLVED_REMOVED', 'RESOLVED_DISMISSED') THEN
    PERFORM public.m2_fail(400, 'INVALID_REPORT_STATUS');
  END IF;

  WITH filtered AS (
    SELECT r.*
    FROM public.content_reports r
    WHERE r.status = v_status
      AND (v_type IS NULL OR r.target_type = v_type)
      AND (v_reason IS NULL OR r.reason_code = v_reason)
  ),
  grouped AS MATERIALIZED (
    SELECT
      f.target_type,
      f.target_id,
      count(*)::int AS report_count,
      count(DISTINCT f.reporter_id)::int AS unique_reporters_count,
      max(f.created_at) AS latest_reported_at,
      (ARRAY_AGG(f.reason_code ORDER BY f.created_at DESC, f.id DESC))[1] AS latest_reason
    FROM filtered f
    GROUP BY f.target_type, f.target_id
  ),
  paged AS (
    SELECT g.*, row_number() OVER (ORDER BY g.latest_reported_at DESC, g.target_type ASC, g.target_id ASC) AS ord
    FROM grouped g
    ORDER BY g.latest_reported_at DESC, g.target_type ASC, g.target_id ASC
    LIMIT v_limit OFFSET (v_page::bigint - 1) * v_limit
  )
  SELECT jsonb_build_object(
    'items', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'target_type', p.target_type,
          'target_id', p.target_id,
          'report_count', p.report_count,
          'unique_reporters_count', p.unique_reporters_count,
          'latest_reason', p.latest_reason,
          'latest_reported_at', p.latest_reported_at,
          'reports', COALESCE((
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', fr.id,
                'reporter_id', fr.reporter_id,
                'target_type', fr.target_type,
                'target_id', fr.target_id,
                'reason_code', fr.reason_code,
                'description', fr.description,
                'status', fr.status,
                'reviewed_by', fr.reviewed_by,
                'reviewed_at', fr.reviewed_at,
                'created_at', fr.created_at,
                'updated_at', fr.updated_at,
                'reporter', CASE WHEN ru.id IS NOT NULL THEN jsonb_build_object(
                  'id', ru.id,
                  'full_name', COALESCE(rap.full_name, 'Sinh viên'),
                  'avatar_url', rap.avatar_url,
                  'is_verified_student', ru.is_verified_student
                ) ELSE NULL END
              ) ORDER BY fr.created_at DESC, fr.id DESC
            )
            FROM filtered fr
            LEFT JOIN public.users ru ON ru.id = fr.reporter_id
            LEFT JOIN public.academic_profiles rap ON rap.user_id = fr.reporter_id
            WHERE fr.target_type = p.target_type AND fr.target_id = p.target_id
          ), '[]'::jsonb),
          'target_content', CASE p.target_type
            WHEN 'POST' THEN (
              SELECT jsonb_build_object(
                'title', po.title,
                'content', po.content_body,
                'is_anonymous', po.is_anonymous,
                'status', po.status,
                'owner_removed', (po.owner_removed_at IS NOT NULL),
                'can_trace_anonymous', po.is_anonymous,
                'author_name', CASE WHEN po.is_anonymous THEN NULL ELSE COALESCE(pap.full_name, 'Sinh viên') END,
                'author_id', CASE WHEN po.is_anonymous THEN NULL ELSE po.author_id END
              )
              FROM public.posts po
              LEFT JOIN public.academic_profiles pap ON pap.user_id = po.author_id
              WHERE po.id = public.m5_try_uuid(p.target_id)
            )
            WHEN 'COMMENT' THEN (
              SELECT jsonb_build_object(
                'title', 'Bình luận',
                'content', cm.content_body,
                'post_id', cm.post_id,
                'is_anonymous', cm.is_anonymous,
                'status', cm.status,
                'owner_removed', false,
                'can_trace_anonymous', cm.is_anonymous,
                'author_name', CASE WHEN cm.is_anonymous THEN NULL ELSE COALESCE(cap.full_name, 'Sinh viên') END,
                'author_id', CASE WHEN cm.is_anonymous THEN NULL ELSE cm.author_id END
              )
              FROM public.comments cm
              LEFT JOIN public.academic_profiles cap ON cap.user_id = cm.author_id
              WHERE cm.id = public.m5_try_uuid(p.target_id)
            )
            WHEN 'COURSE_REVIEW' THEN (
              SELECT jsonb_build_object(
                'title', 'Đánh giá học phần (' || cr.semester || ')',
                'content', cr.review_content,
                'is_anonymous', cr.is_anonymous,
                'status', cr.status,
                'owner_removed', false,
                'can_trace_anonymous', cr.is_anonymous,
                'author_name', CASE WHEN cr.is_anonymous THEN NULL ELSE COALESCE(rap2.full_name, 'Sinh viên') END,
                'author_id', CASE WHEN cr.is_anonymous THEN NULL ELSE cr.author_id END
              )
              FROM public.course_reviews cr
              LEFT JOIN public.academic_profiles rap2 ON rap2.user_id = cr.author_id
              WHERE cr.id = public.m5_try_uuid(p.target_id)
            )
            WHEN 'DOCUMENT' THEN (
              SELECT jsonb_build_object(
                'title', d.title,
                'content', COALESCE(d.description, d.file_name),
                'is_anonymous', false,
                'status', d.status,
                'owner_removed', false,
                'can_trace_anonymous', false,
                'author_name', COALESCE(dap.full_name, 'Sinh viên'),
                'author_id', d.uploader_id
              )
              FROM public.documents d
              LEFT JOIN public.academic_profiles dap ON dap.user_id = d.uploader_id
              WHERE d.id = public.m5_try_uuid(p.target_id)
            )
            WHEN 'MARKETPLACE_ITEM' THEN jsonb_build_object(
              'title', 'Nội dung lịch sử đã ngừng (Marketplace)',
              'content', NULL, 'is_anonymous', false, 'status', 'RETIRED', 'can_trace_anonymous', false
            )
            WHEN 'HOUSING_LISTING' THEN jsonb_build_object(
              'title', 'Nội dung lịch sử đã ngừng (Housing)',
              'content', NULL, 'is_anonymous', false, 'status', 'RETIRED', 'can_trace_anonymous', false
            )
            ELSE NULL
          END
        ) ORDER BY p.ord
      ) FROM paged p
    ), '[]'::jsonb),
    'meta', jsonb_build_object(
      'page', v_page,
      'limit', v_limit,
      'total', (SELECT count(*)::int FROM grouped)
    )
  ) INTO v_data;

  RETURN v_data;
END;
$$;

-- Dedicated controlled anonymous identity tracing with mandatory audit before disclosure (M5-D04).
CREATE FUNCTION public.m5_trace_anonymous_author(p_actor uuid, p_type text, p_target uuid, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_role public.user_role;
  v_reason text := btrim(COALESCE(p_reason, ''));
  v_author uuid;
  v_is_anon boolean;
  v_status public.content_status;
  v_report_count int;
  v_user record;
  v_audit_id uuid;
BEGIN
  v_role := public.m2_actor(p_actor, true);
  IF p_type NOT IN ('POST', 'COMMENT', 'COURSE_REVIEW') THEN
    PERFORM public.m2_fail(400, 'TARGET_NOT_ANONYMOUS');
  END IF;
  IF length(v_reason) < 10 THEN
    PERFORM public.m2_fail(400, 'INVALID_REASON');
  END IF;

  -- Require legitimate moderation context: target must actually have at least one content report.
  SELECT count(*)::int INTO v_report_count
  FROM public.content_reports
  WHERE target_type = p_type AND target_id = p_target::text;
  IF v_report_count < 1 THEN
    PERFORM public.m2_fail(403, 'TRACE_REQUIRES_REPORT');
  END IF;

  CASE p_type
    WHEN 'POST' THEN
      SELECT author_id, is_anonymous, status INTO v_author, v_is_anon, v_status
        FROM public.posts WHERE id = p_target;
    WHEN 'COMMENT' THEN
      SELECT author_id, is_anonymous, status INTO v_author, v_is_anon, v_status
        FROM public.comments WHERE id = p_target;
    WHEN 'COURSE_REVIEW' THEN
      SELECT author_id, is_anonymous, status INTO v_author, v_is_anon, v_status
        FROM public.course_reviews WHERE id = p_target;
  END CASE;

  IF NOT FOUND THEN PERFORM public.m2_fail(404, 'REPORT_TARGET_NOT_FOUND'); END IF;
  IF NOT v_is_anon THEN PERFORM public.m2_fail(400, 'TARGET_NOT_ANONYMOUS'); END IF;

  SELECT u.id, u.email, u.role, u.status, u.is_verified_student, u.karma_points,
         ap.full_name, ap.student_code
  INTO v_user
  FROM public.users u
  LEFT JOIN public.academic_profiles ap ON ap.user_id = u.id
  WHERE u.id = v_author;
  IF NOT FOUND THEN PERFORM public.m2_fail(404, 'USER_NOT_FOUND'); END IF;

  -- Mandatory audit MUST succeed inside this transaction before identity is returned.
  v_audit_id := public.m5_write_audit(
    p_actor, v_role::text, 'IDENTITY_TRACE', 'TRACE_ANONYMOUS_AUTHOR',
    p_type, p_target::text, v_author, v_reason, 'SUCCESS',
    jsonb_build_object(
      'targetStatus', v_status,
      'reportCount', v_report_count,
      'disclosed', true
    ),
    NULL
  );

  -- Return ONLY minimal identity information required for moderation.
  RETURN jsonb_build_object(
    'auditLogId', v_audit_id,
    'targetType', p_type,
    'targetId', p_target,
    'tracedAt', clock_timestamp(),
    'author', jsonb_build_object(
      'userId', v_user.id,
      'fullName', COALESCE(v_user.full_name, 'Sinh viên'),
      'email', v_user.email,
      'studentCode', v_user.student_code,
      'role', v_user.role,
      'accountStatus', v_user.status,
      'isVerifiedStudent', v_user.is_verified_student,
      'karmaPoints', v_user.karma_points
    )
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. USER ADMINISTRATION, SANCTIONS & RESTORATION (M5.3 / M5-D05 & M5-D06)
-- ----------------------------------------------------------------------------

CREATE FUNCTION public.m5_list_users(p_actor uuid, p_filter jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_actor_role public.user_role;
  v_q text := lower(NULLIF(btrim(COALESCE(p_filter->>'q', '')), ''));
  v_status text := NULLIF(p_filter->>'status', '');
  v_role text := NULLIF(p_filter->>'role', '');
  v_verified boolean := CASE WHEN p_filter ? 'verified' AND p_filter->>'verified' IS NOT NULL
    THEN (p_filter->>'verified')::boolean ELSE NULL END;
  v_page int := GREATEST(1, COALESCE((p_filter->>'page')::int, 1));
  v_limit int := LEAST(50, GREATEST(1, COALESCE((p_filter->>'limit')::int, 20)));
  v_data jsonb;
BEGIN
  v_actor_role := public.m2_actor(p_actor, true);
  PERFORM public.m5_expire_due_suspensions(NULL);

  WITH matches AS MATERIALIZED (
    SELECT u.id, u.created_at
    FROM public.users u
    LEFT JOIN public.academic_profiles ap ON ap.user_id = u.id
    WHERE (v_status IS NULL OR u.status::text = v_status)
      AND (v_role IS NULL OR u.role::text = v_role)
      AND (v_verified IS NULL OR u.is_verified_student = v_verified)
      AND (v_q IS NULL
        OR strpos(lower(u.email), v_q) > 0
        OR strpos(lower(COALESCE(ap.full_name, '')), v_q) > 0
        OR strpos(lower(COALESCE(ap.student_code, '')), v_q) > 0)
  ),
  paged AS (
    SELECT id, row_number() OVER (ORDER BY created_at DESC, id DESC) AS ord
    FROM matches
    ORDER BY created_at DESC, id DESC
    LIMIT v_limit OFFSET (v_page::bigint - 1) * v_limit
  )
  SELECT jsonb_build_object(
    'items', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', u.id,
          'email', u.email,
          'role', u.role,
          'status', u.status,
          'isVerifiedStudent', u.is_verified_student,
          'verifiedAt', u.verified_at,
          'karmaPoints', u.karma_points,
          'fullName', COALESCE(ap.full_name, 'Sinh viên'),
          'studentCode', ap.student_code,
          'faculty', CASE WHEN f.id IS NOT NULL THEN jsonb_build_object('id', f.id, 'code', f.code, 'name', f.name) ELSE NULL END,
          'suspendedUntil', u.suspended_until,
          'sanctionReason', u.sanction_reason,
          'sanctionUpdatedAt', u.sanction_updated_at,
          'lastLoginAt', u.last_login_at,
          'createdAt', u.created_at,
          'activeSessionCount', (
            SELECT count(*)::int FROM public.identity_sessions s
            WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > clock_timestamp()
          ),
          'canWarn', (
            u.id <> p_actor
            AND u.status IN ('ACTIVE', 'WARNED')
            AND (v_actor_role = 'ADMIN' OR u.role IN ('UNVERIFIED_USER', 'VERIFIED_STUDENT'))
          ),
          'canSuspend', (
            u.id <> p_actor
            AND u.status IN ('ACTIVE', 'WARNED', 'SUSPENDED')
            AND (v_actor_role = 'ADMIN' OR u.role IN ('UNVERIFIED_USER', 'VERIFIED_STUDENT'))
          ),
          'canBan', (
            u.id <> p_actor
            AND v_actor_role = 'ADMIN'
            AND u.status IN ('ACTIVE', 'WARNED', 'SUSPENDED')
          ),
          'canRestore', (
            u.id <> p_actor
            AND u.status <> 'ACTIVE'
            AND (
              v_actor_role = 'ADMIN'
              OR (u.role IN ('UNVERIFIED_USER', 'VERIFIED_STUDENT') AND u.status IN ('WARNED', 'SUSPENDED'))
            )
          )
        ) ORDER BY pg.ord
      )
      FROM paged pg
      JOIN public.users u ON u.id = pg.id
      LEFT JOIN public.academic_profiles ap ON ap.user_id = u.id
      LEFT JOIN public.faculties f ON f.id = ap.faculty_id
    ), '[]'::jsonb),
    'meta', jsonb_build_object(
      'page', v_page,
      'limit', v_limit,
      'total', (SELECT count(*)::int FROM matches)
    )
  ) INTO v_data;

  RETURN v_data;
END;
$$;

CREATE FUNCTION public.m5_sanction_user(
  p_actor uuid,
  p_target uuid,
  p_action text,
  p_reason text,
  p_duration_days int DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_actor_role public.user_role;
  v_target public.users%ROWTYPE;
  v_reason text := btrim(COALESCE(p_reason, ''));
  v_next_status public.user_status;
  v_expires_at timestamptz := NULL;
  v_now timestamptz;
  v_other_admins int;
  v_action_row public.moderation_actions%ROWTYPE;
  v_audit_action text;
  v_audit_id uuid;
  v_revoked_sessions int := 0;
BEGIN
  IF p_action NOT IN ('WARN', 'TEMPORARY_BAN', 'PERMANENT_BAN') THEN
    PERFORM public.m2_fail(400, 'INVALID_MODERATION_ACTION');
  END IF;
  IF length(v_reason) < 5 THEN
    PERFORM public.m2_fail(400, 'INVALID_REASON');
  END IF;
  IF p_action = 'TEMPORARY_BAN' THEN
    IF p_duration_days IS NULL OR p_duration_days NOT IN (1, 7, 30) THEN
      PERFORM public.m2_fail(400, 'INVALID_SANCTION_DURATION');
    END IF;
  ELSIF p_duration_days IS NOT NULL THEN
    PERFORM public.m2_fail(400, 'INVALID_SANCTION_DURATION');
  END IF;

  IF p_actor = p_target THEN
    PERFORM public.m2_fail(403, 'SELF_SANCTION_FORBIDDEN');
  END IF;

  -- Serialize staff/admin sanctions globally to eliminate last-active-admin race conditions.
  PERFORM pg_advisory_xact_lock(hashtext('campus_m5_admin_sanction_guard'));

  -- Re-check actor live status/role AFTER acquiring lock so a concurrently banned admin cannot proceed.
  v_actor_role := public.m2_actor(p_actor, true);

  -- Expire any due suspensions BEFORE acquiring target row lock to keep lock order monotonic.
  PERFORM public.m5_expire_due_suspensions(NULL);

  SELECT * INTO v_target FROM public.users WHERE id = p_target FOR UPDATE;
  IF NOT FOUND THEN PERFORM public.m2_fail(404, 'USER_NOT_FOUND'); END IF;

  -- Enforce M1/M5 staff permission boundaries.
  IF v_actor_role = 'MODERATOR' THEN
    IF p_action = 'PERMANENT_BAN' THEN
      PERFORM public.m2_fail(403, 'FORBIDDEN_ROLE');
    END IF;
    IF v_target.role NOT IN ('UNVERIFIED_USER', 'VERIFIED_STUDENT') THEN
      PERFORM public.m2_fail(403, 'PROTECTED_STAFF_ACCOUNT');
    END IF;
  END IF;

  -- Last active administrator protection under advisory lock.
  IF v_target.role = 'ADMIN' AND p_action IN ('TEMPORARY_BAN', 'PERMANENT_BAN') THEN
    SELECT count(*)::int INTO v_other_admins
    FROM public.users
    WHERE role = 'ADMIN' AND status IN ('ACTIVE', 'WARNED') AND id <> p_target;
    IF v_other_admins < 1 THEN
      PERFORM public.m2_fail(409, 'LAST_ACTIVE_ADMIN_PROTECTED');
    END IF;
  END IF;

  -- Validate account status transitions.
  IF p_action = 'WARN' THEN
    IF v_target.status NOT IN ('ACTIVE', 'WARNED') THEN
      PERFORM public.m2_fail(409, 'INVALID_STATUS_TRANSITION');
    END IF;
    v_next_status := 'WARNED'::public.user_status;
    v_audit_action := 'WARN_USER';
  ELSIF p_action = 'TEMPORARY_BAN' THEN
    IF v_target.status NOT IN ('ACTIVE', 'WARNED', 'SUSPENDED') THEN
      PERFORM public.m2_fail(409, 'INVALID_STATUS_TRANSITION');
    END IF;
    v_next_status := 'SUSPENDED'::public.user_status;
    v_audit_action := 'SUSPEND_USER';
  ELSE
    IF v_target.status = 'BANNED' THEN
      PERFORM public.m2_fail(409, 'ALREADY_BANNED');
    END IF;
    v_next_status := 'BANNED'::public.user_status;
    v_audit_action := 'BAN_USER';
  END IF;

  v_now := clock_timestamp();
  IF p_action = 'TEMPORARY_BAN' THEN
    v_expires_at := v_now + make_interval(days => p_duration_days);
  END IF;

  UPDATE public.users
    SET status = v_next_status,
        suspended_until = v_expires_at,
        sanction_reason = v_reason,
        sanction_updated_at = v_now
    WHERE id = p_target;

  -- Explicitly revoke all open sessions (even when re-suspending an already suspended account).
  IF v_next_status IN ('SUSPENDED', 'BANNED') THEN
    UPDATE public.identity_sessions
      SET revoked_at = v_now
      WHERE user_id = p_target AND revoked_at IS NULL;
    GET DIAGNOSTICS v_revoked_sessions = ROW_COUNT;
  END IF;

  INSERT INTO public.moderation_actions (
    moderator_id, target_user_id, target_type, target_id, action_taken, reason, expires_at
  )
  VALUES (p_actor, p_target, 'USER', p_target::text, p_action, v_reason, v_expires_at)
  RETURNING * INTO v_action_row;

  v_audit_id := public.m5_write_audit(
    p_actor, v_actor_role::text, 'USER_SANCTION', v_audit_action, 'USER', p_target::text, p_target,
    v_reason, 'SUCCESS',
    jsonb_build_object(
      'previousStatus', v_target.status,
      'nextStatus', v_next_status,
      'durationDays', p_duration_days,
      'expiresAt', v_expires_at,
      'revokedSessions', v_revoked_sessions
    ),
    v_action_row.id
  );

  RETURN jsonb_build_object(
    'user', jsonb_build_object(
      'id', v_target.id,
      'role', v_target.role,
      'status', v_next_status,
      'suspendedUntil', v_expires_at,
      'sanctionReason', v_reason,
      'sanctionUpdatedAt', v_now
    ),
    'action', to_jsonb(v_action_row),
    'auditLogId', v_audit_id,
    'recipient', v_target.id
  );
END;
$$;

CREATE FUNCTION public.m5_restore_user(p_actor uuid, p_target uuid, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_actor_role public.user_role;
  v_target public.users%ROWTYPE;
  v_reason text := btrim(COALESCE(p_reason, ''));
  v_now timestamptz := clock_timestamp();
  v_action_row public.moderation_actions%ROWTYPE;
  v_audit_id uuid;
BEGIN
  IF length(v_reason) < 5 THEN
    PERFORM public.m2_fail(400, 'INVALID_REASON');
  END IF;
  IF p_actor = p_target THEN
    PERFORM public.m2_fail(403, 'SELF_SANCTION_FORBIDDEN');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('campus_m5_admin_sanction_guard'));
  v_actor_role := public.m2_actor(p_actor, true);

  SELECT * INTO v_target FROM public.users WHERE id = p_target FOR UPDATE;
  IF NOT FOUND THEN PERFORM public.m2_fail(404, 'USER_NOT_FOUND'); END IF;

  -- If suspension already naturally expired, record expiry cleanly and reject redundant manual restore.
  IF v_target.status = 'SUSPENDED' AND v_target.suspended_until IS NOT NULL AND v_target.suspended_until <= clock_timestamp() THEN
    PERFORM public.m5_expire_suspension_if_due(p_target);
    SELECT * INTO v_target FROM public.users WHERE id = p_target;
  END IF;

  IF v_target.status = 'ACTIVE' THEN
    PERFORM public.m2_fail(409, 'USER_ALREADY_ACTIVE');
  END IF;

  IF v_actor_role = 'MODERATOR' THEN
    IF v_target.role NOT IN ('UNVERIFIED_USER', 'VERIFIED_STUDENT') THEN
      PERFORM public.m2_fail(403, 'PROTECTED_STAFF_ACCOUNT');
    END IF;
    IF v_target.status = 'BANNED' THEN
      PERFORM public.m2_fail(403, 'FORBIDDEN_ROLE');
    END IF;
  END IF;

  -- Restoration NEVER resurrects revoked sessions.
  UPDATE public.users
    SET status = 'ACTIVE',
        suspended_until = NULL,
        sanction_reason = NULL,
        sanction_updated_at = v_now
    WHERE id = p_target;

  INSERT INTO public.moderation_actions (
    moderator_id, target_user_id, target_type, target_id, action_taken, reason
  )
  VALUES (p_actor, p_target, 'USER', p_target::text, 'RESTORE_USER', v_reason)
  RETURNING * INTO v_action_row;

  v_audit_id := public.m5_write_audit(
    p_actor, v_actor_role::text, 'USER_SANCTION', 'RESTORE_USER', 'USER', p_target::text, p_target,
    v_reason, 'SUCCESS',
    jsonb_build_object(
      'previousStatus', v_target.status,
      'nextStatus', 'ACTIVE',
      'sessionsResurrected', false
    ),
    v_action_row.id
  );

  RETURN jsonb_build_object(
    'user', jsonb_build_object(
      'id', v_target.id,
      'role', v_target.role,
      'status', 'ACTIVE',
      'suspendedUntil', NULL,
      'sanctionReason', NULL,
      'sanctionUpdatedAt', v_now
    ),
    'action', to_jsonb(v_action_row),
    'auditLogId', v_audit_id,
    'recipient', v_target.id
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. ACADEMIC CATALOG ADMINISTRATION (M5.4 / M5-D07, ADMIN-ONLY)
-- ----------------------------------------------------------------------------

CREATE FUNCTION public.m5_catalog_list(p_actor uuid, p_filter jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public AS $$
DECLARE
  v_q text := lower(NULLIF(btrim(COALESCE(p_filter->>'q', '')), ''));
  v_faculty uuid := CASE WHEN NULLIF(p_filter->>'facultyId', '') IS NOT NULL
    THEN (p_filter->>'facultyId')::uuid ELSE NULL END;
  v_include_archived boolean := COALESCE((p_filter->>'includeArchived')::boolean, true);
BEGIN
  PERFORM public.m5_require_admin(p_actor);

  RETURN jsonb_build_object(
    'faculties', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', f.id,
        'code', f.code,
        'name', f.name,
        'description', f.description,
        'archivedAt', f.archived_at,
        'archiveReason', f.archive_reason,
        'isArchived', (f.archived_at IS NOT NULL),
        'activeCoursesCount', (SELECT count(*)::int FROM public.courses c WHERE c.faculty_id = f.id AND c.archived_at IS NULL),
        'activeLecturersCount', (SELECT count(*)::int FROM public.lecturers l WHERE l.faculty_id = f.id AND l.archived_at IS NULL),
        'updatedAt', f.updated_at
      ) ORDER BY (f.archived_at IS NOT NULL), f.code, f.id)
      FROM public.faculties f
      WHERE (v_include_archived OR f.archived_at IS NULL)
        AND (v_q IS NULL OR strpos(lower(f.code), v_q) > 0 OR strpos(lower(f.name), v_q) > 0)
    ), '[]'::jsonb),
    'courses', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', c.id,
        'code', c.code,
        'name', c.name,
        'facultyId', c.faculty_id,
        'facultyCode', f.code,
        'facultyName', f.name,
        'facultyArchived', (f.archived_at IS NOT NULL),
        'credits', c.credits,
        'description', c.description,
        'archivedAt', c.archived_at,
        'archiveReason', c.archive_reason,
        'isArchived', (c.archived_at IS NOT NULL),
        'updatedAt', c.updated_at
      ) ORDER BY (c.archived_at IS NOT NULL), c.code, c.id)
      FROM public.courses c
      JOIN public.faculties f ON f.id = c.faculty_id
      WHERE (v_include_archived OR c.archived_at IS NULL)
        AND (v_faculty IS NULL OR c.faculty_id = v_faculty)
        AND (v_q IS NULL OR strpos(lower(c.code), v_q) > 0 OR strpos(lower(c.name), v_q) > 0)
    ), '[]'::jsonb),
    'lecturers', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', l.id,
        'fullName', l.full_name,
        'email', l.email,
        'facultyId', l.faculty_id,
        'facultyCode', f.code,
        'facultyName', f.name,
        'facultyArchived', (f.archived_at IS NOT NULL),
        'academicTitle', l.academic_title,
        'bio', l.bio,
        'archivedAt', l.archived_at,
        'archiveReason', l.archive_reason,
        'isArchived', (l.archived_at IS NOT NULL),
        'updatedAt', l.updated_at
      ) ORDER BY (l.archived_at IS NOT NULL), l.full_name, l.id)
      FROM public.lecturers l
      JOIN public.faculties f ON f.id = l.faculty_id
      WHERE (v_include_archived OR l.archived_at IS NULL)
        AND (v_faculty IS NULL OR l.faculty_id = v_faculty)
        AND (v_q IS NULL OR strpos(lower(l.full_name), v_q) > 0 OR strpos(lower(COALESCE(l.email, '')), v_q) > 0)
    ), '[]'::jsonb)
  );
END;
$$;

CREATE FUNCTION public.m5_catalog_save_faculty(p_actor uuid, p_id uuid, p_input jsonb, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_code text := upper(btrim(COALESCE(p_input->>'code', '')));
  v_name text := btrim(COALESCE(p_input->>'name', ''));
  v_desc text := NULLIF(btrim(COALESCE(p_input->>'description', '')), '');
  v_reason text := COALESCE(NULLIF(btrim(COALESCE(p_reason, '')), ''), CASE WHEN p_id IS NULL THEN 'Tạo mới khoa/viện' ELSE 'Cập nhật khoa/viện' END);
  v_before public.faculties%ROWTYPE;
  v_after public.faculties%ROWTYPE;
BEGIN
  PERFORM public.m5_require_admin(p_actor);
  IF p_id IS NULL THEN
    INSERT INTO public.faculties(code, name, description)
    VALUES (v_code, v_name, v_desc)
    RETURNING * INTO v_after;

    PERFORM public.m5_write_audit(
      p_actor, 'ADMIN', 'CATALOG', 'CATALOG_FACULTY_CREATE', 'FACULTY', v_after.id::text, NULL,
      v_reason, 'SUCCESS',
      jsonb_build_object('after', jsonb_build_object('code', v_after.code, 'name', v_after.name)),
      NULL
    );
  ELSE
    SELECT * INTO v_before FROM public.faculties WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN PERFORM public.m2_fail(404, 'FACULTY_NOT_FOUND'); END IF;
    IF v_before.archived_at IS NOT NULL THEN PERFORM public.m2_fail(409, 'CATALOG_ARCHIVED'); END IF;

    UPDATE public.faculties
      SET code = CASE WHEN p_input ? 'code' THEN v_code ELSE code END,
          name = CASE WHEN p_input ? 'name' THEN v_name ELSE name END,
          description = CASE WHEN p_input ? 'description' THEN v_desc ELSE description END
      WHERE id = p_id
      RETURNING * INTO v_after;

    PERFORM public.m5_write_audit(
      p_actor, 'ADMIN', 'CATALOG', 'CATALOG_FACULTY_UPDATE', 'FACULTY', v_after.id::text, NULL,
      v_reason, 'SUCCESS',
      jsonb_build_object(
        'before', jsonb_build_object('code', v_before.code, 'name', v_before.name),
        'after', jsonb_build_object('code', v_after.code, 'name', v_after.name)
      ),
      NULL
    );
  END IF;

  RETURN jsonb_build_object(
    'id', v_after.id, 'code', v_after.code, 'name', v_after.name,
    'description', v_after.description, 'archivedAt', v_after.archived_at,
    'isArchived', (v_after.archived_at IS NOT NULL), 'updatedAt', v_after.updated_at
  );
EXCEPTION WHEN unique_violation THEN
  PERFORM public.m2_fail(409, 'DUPLICATE_CATALOG_CODE');
END;
$$;

CREATE FUNCTION public.m5_catalog_archive_faculty(p_actor uuid, p_id uuid, p_archive boolean, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_fac public.faculties%ROWTYPE;
  v_reason text := btrim(COALESCE(p_reason, ''));
  v_now timestamptz := clock_timestamp();
BEGIN
  PERFORM public.m5_require_admin(p_actor);
  IF length(v_reason) < 5 THEN PERFORM public.m2_fail(400, 'INVALID_REASON'); END IF;

  SELECT * INTO v_fac FROM public.faculties WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN PERFORM public.m2_fail(404, 'FACULTY_NOT_FOUND'); END IF;

  IF p_archive THEN
    IF v_fac.archived_at IS NOT NULL THEN PERFORM public.m2_fail(409, 'CATALOG_ALREADY_ARCHIVED'); END IF;
    IF EXISTS (SELECT 1 FROM public.courses WHERE faculty_id = p_id AND archived_at IS NULL)
       OR EXISTS (SELECT 1 FROM public.lecturers WHERE faculty_id = p_id AND archived_at IS NULL) THEN
      PERFORM public.m2_fail(409, 'FACULTY_HAS_ACTIVE_CHILDREN');
    END IF;
    UPDATE public.faculties
      SET archived_at = v_now, archived_by = p_actor, archive_reason = v_reason
      WHERE id = p_id RETURNING * INTO v_fac;
    PERFORM public.m5_write_audit(
      p_actor, 'ADMIN', 'CATALOG', 'CATALOG_FACULTY_ARCHIVE', 'FACULTY', v_fac.id::text, NULL,
      v_reason, 'SUCCESS',
      jsonb_build_object('code', v_fac.code, 'name', v_fac.name, 'archivedAt', v_now),
      NULL
    );
  ELSE
    IF v_fac.archived_at IS NULL THEN PERFORM public.m2_fail(409, 'CATALOG_NOT_ARCHIVED'); END IF;
    UPDATE public.faculties
      SET archived_at = NULL, archived_by = NULL, archive_reason = NULL
      WHERE id = p_id RETURNING * INTO v_fac;
    PERFORM public.m5_write_audit(
      p_actor, 'ADMIN', 'CATALOG', 'CATALOG_FACULTY_RESTORE', 'FACULTY', v_fac.id::text, NULL,
      v_reason, 'SUCCESS',
      jsonb_build_object('code', v_fac.code, 'name', v_fac.name),
      NULL
    );
  END IF;

  RETURN jsonb_build_object(
    'id', v_fac.id, 'code', v_fac.code, 'name', v_fac.name,
    'archivedAt', v_fac.archived_at, 'archiveReason', v_fac.archive_reason,
    'isArchived', (v_fac.archived_at IS NOT NULL)
  );
END;
$$;

CREATE FUNCTION public.m5_catalog_save_course(p_actor uuid, p_id uuid, p_input jsonb, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_code text := upper(btrim(COALESCE(p_input->>'code', '')));
  v_name text := btrim(COALESCE(p_input->>'name', ''));
  v_faculty uuid := CASE WHEN p_input ? 'facultyId' AND NULLIF(p_input->>'facultyId', '') IS NOT NULL
    THEN (p_input->>'facultyId')::uuid ELSE NULL END;
  v_credits smallint := CASE WHEN p_input ? 'credits' THEN (p_input->>'credits')::smallint ELSE NULL END;
  v_desc text := NULLIF(btrim(COALESCE(p_input->>'description', '')), '');
  v_reason text := COALESCE(NULLIF(btrim(COALESCE(p_reason, '')), ''), CASE WHEN p_id IS NULL THEN 'Tạo mới học phần' ELSE 'Cập nhật học phần' END);
  v_fac public.faculties%ROWTYPE;
  v_before public.courses%ROWTYPE;
  v_after public.courses%ROWTYPE;
  v_existing_fac uuid;
BEGIN
  PERFORM public.m5_require_admin(p_actor);

  IF p_id IS NULL THEN
    -- Lock order: faculties -> courses.
    SELECT * INTO v_fac FROM public.faculties WHERE id = v_faculty FOR SHARE;
    IF NOT FOUND THEN PERFORM public.m2_fail(404, 'FACULTY_NOT_FOUND'); END IF;
    IF v_fac.archived_at IS NOT NULL THEN PERFORM public.m2_fail(409, 'PARENT_FACULTY_ARCHIVED'); END IF;

    INSERT INTO public.courses(code, name, faculty_id, credits, description)
    VALUES (v_code, v_name, v_faculty, COALESCE(v_credits, 3), v_desc)
    RETURNING * INTO v_after;

    PERFORM public.m5_write_audit(
      p_actor, 'ADMIN', 'CATALOG', 'CATALOG_COURSE_CREATE', 'COURSE', v_after.id::text, NULL,
      v_reason, 'SUCCESS',
      jsonb_build_object('after', jsonb_build_object('code', v_after.code, 'name', v_after.name, 'facultyId', v_after.faculty_id, 'credits', v_after.credits)),
      NULL
    );
  ELSE
    SELECT faculty_id INTO v_existing_fac FROM public.courses WHERE id = p_id;
    IF NOT FOUND THEN PERFORM public.m2_fail(404, 'COURSE_NOT_FOUND'); END IF;
    -- Deterministic lock order: lock involved faculties in UUID order FOR SHARE before locking course FOR UPDATE.
    PERFORM 1 FROM public.faculties
      WHERE id IN (v_existing_fac, COALESCE(v_faculty, v_existing_fac))
      ORDER BY id FOR SHARE;

    IF v_faculty IS NOT NULL THEN
      SELECT * INTO v_fac FROM public.faculties WHERE id = v_faculty;
      IF NOT FOUND THEN PERFORM public.m2_fail(404, 'FACULTY_NOT_FOUND'); END IF;
      IF v_fac.archived_at IS NOT NULL THEN PERFORM public.m2_fail(409, 'PARENT_FACULTY_ARCHIVED'); END IF;
    END IF;

    SELECT * INTO v_before FROM public.courses WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN PERFORM public.m2_fail(404, 'COURSE_NOT_FOUND'); END IF;
    IF v_before.archived_at IS NOT NULL THEN PERFORM public.m2_fail(409, 'CATALOG_ARCHIVED'); END IF;

    UPDATE public.courses
      SET code = CASE WHEN p_input ? 'code' THEN v_code ELSE code END,
          name = CASE WHEN p_input ? 'name' THEN v_name ELSE name END,
          faculty_id = COALESCE(v_faculty, faculty_id),
          credits = COALESCE(v_credits, credits),
          description = CASE WHEN p_input ? 'description' THEN v_desc ELSE description END
      WHERE id = p_id
      RETURNING * INTO v_after;

    PERFORM public.m5_write_audit(
      p_actor, 'ADMIN', 'CATALOG', 'CATALOG_COURSE_UPDATE', 'COURSE', v_after.id::text, NULL,
      v_reason, 'SUCCESS',
      jsonb_build_object(
        'before', jsonb_build_object('code', v_before.code, 'name', v_before.name, 'facultyId', v_before.faculty_id, 'credits', v_before.credits),
        'after', jsonb_build_object('code', v_after.code, 'name', v_after.name, 'facultyId', v_after.faculty_id, 'credits', v_after.credits)
      ),
      NULL
    );
  END IF;

  RETURN jsonb_build_object(
    'id', v_after.id, 'code', v_after.code, 'name', v_after.name,
    'facultyId', v_after.faculty_id, 'credits', v_after.credits,
    'description', v_after.description, 'archivedAt', v_after.archived_at,
    'isArchived', (v_after.archived_at IS NOT NULL), 'updatedAt', v_after.updated_at
  );
EXCEPTION WHEN unique_violation THEN
  PERFORM public.m2_fail(409, 'DUPLICATE_CATALOG_CODE');
END;
$$;

CREATE FUNCTION public.m5_catalog_archive_course(p_actor uuid, p_id uuid, p_archive boolean, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_fac_id uuid;
  v_fac_archived timestamptz;
  v_course public.courses%ROWTYPE;
  v_reason text := btrim(COALESCE(p_reason, ''));
  v_now timestamptz := clock_timestamp();
BEGIN
  PERFORM public.m5_require_admin(p_actor);
  IF length(v_reason) < 5 THEN PERFORM public.m2_fail(400, 'INVALID_REASON'); END IF;

  SELECT faculty_id INTO v_fac_id FROM public.courses WHERE id = p_id;
  IF NOT FOUND THEN PERFORM public.m2_fail(404, 'COURSE_NOT_FOUND'); END IF;
  SELECT archived_at INTO v_fac_archived FROM public.faculties WHERE id = v_fac_id FOR SHARE;
  SELECT * INTO v_course FROM public.courses WHERE id = p_id FOR UPDATE;

  IF p_archive THEN
    IF v_course.archived_at IS NOT NULL THEN PERFORM public.m2_fail(409, 'CATALOG_ALREADY_ARCHIVED'); END IF;
    UPDATE public.courses
      SET archived_at = v_now, archived_by = p_actor, archive_reason = v_reason
      WHERE id = p_id RETURNING * INTO v_course;
    PERFORM public.m5_write_audit(
      p_actor, 'ADMIN', 'CATALOG', 'CATALOG_COURSE_ARCHIVE', 'COURSE', v_course.id::text, NULL,
      v_reason, 'SUCCESS',
      jsonb_build_object('code', v_course.code, 'name', v_course.name, 'archivedAt', v_now),
      NULL
    );
  ELSE
    IF v_course.archived_at IS NULL THEN PERFORM public.m2_fail(409, 'CATALOG_NOT_ARCHIVED'); END IF;
    IF v_fac_archived IS NOT NULL THEN PERFORM public.m2_fail(409, 'PARENT_FACULTY_ARCHIVED'); END IF;
    UPDATE public.courses
      SET archived_at = NULL, archived_by = NULL, archive_reason = NULL
      WHERE id = p_id RETURNING * INTO v_course;
    PERFORM public.m5_write_audit(
      p_actor, 'ADMIN', 'CATALOG', 'CATALOG_COURSE_RESTORE', 'COURSE', v_course.id::text, NULL,
      v_reason, 'SUCCESS',
      jsonb_build_object('code', v_course.code, 'name', v_course.name),
      NULL
    );
  END IF;

  RETURN jsonb_build_object(
    'id', v_course.id, 'code', v_course.code, 'name', v_course.name,
    'facultyId', v_course.faculty_id, 'archivedAt', v_course.archived_at,
    'archiveReason', v_course.archive_reason, 'isArchived', (v_course.archived_at IS NOT NULL)
  );
END;
$$;

CREATE FUNCTION public.m5_catalog_save_lecturer(p_actor uuid, p_id uuid, p_input jsonb, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_name text := btrim(COALESCE(p_input->>'fullName', ''));
  v_email text := NULLIF(lower(btrim(COALESCE(p_input->>'email', ''))), '');
  v_faculty uuid := CASE WHEN p_input ? 'facultyId' AND NULLIF(p_input->>'facultyId', '') IS NOT NULL
    THEN (p_input->>'facultyId')::uuid ELSE NULL END;
  v_title text := COALESCE(NULLIF(btrim(COALESCE(p_input->>'academicTitle', '')), ''), 'Giảng viên');
  v_bio text := NULLIF(btrim(COALESCE(p_input->>'bio', '')), '');
  v_reason text := COALESCE(NULLIF(btrim(COALESCE(p_reason, '')), ''), CASE WHEN p_id IS NULL THEN 'Tạo mới giảng viên' ELSE 'Cập nhật giảng viên' END);
  v_fac public.faculties%ROWTYPE;
  v_before public.lecturers%ROWTYPE;
  v_after public.lecturers%ROWTYPE;
  v_existing_fac uuid;
BEGIN
  PERFORM public.m5_require_admin(p_actor);

  IF p_id IS NULL THEN
    SELECT * INTO v_fac FROM public.faculties WHERE id = v_faculty FOR SHARE;
    IF NOT FOUND THEN PERFORM public.m2_fail(404, 'FACULTY_NOT_FOUND'); END IF;
    IF v_fac.archived_at IS NOT NULL THEN PERFORM public.m2_fail(409, 'PARENT_FACULTY_ARCHIVED'); END IF;

    INSERT INTO public.lecturers(full_name, email, faculty_id, academic_title, bio)
    VALUES (v_name, v_email, v_faculty, v_title, v_bio)
    RETURNING * INTO v_after;

    PERFORM public.m5_write_audit(
      p_actor, 'ADMIN', 'CATALOG', 'CATALOG_LECTURER_CREATE', 'LECTURER', v_after.id::text, NULL,
      v_reason, 'SUCCESS',
      jsonb_build_object('after', jsonb_build_object('fullName', v_after.full_name, 'facultyId', v_after.faculty_id, 'academicTitle', v_after.academic_title)),
      NULL
    );
  ELSE
    SELECT faculty_id INTO v_existing_fac FROM public.lecturers WHERE id = p_id;
    IF NOT FOUND THEN PERFORM public.m2_fail(404, 'LECTURER_NOT_FOUND'); END IF;
    PERFORM 1 FROM public.faculties
      WHERE id IN (v_existing_fac, COALESCE(v_faculty, v_existing_fac))
      ORDER BY id FOR SHARE;

    IF v_faculty IS NOT NULL THEN
      SELECT * INTO v_fac FROM public.faculties WHERE id = v_faculty;
      IF NOT FOUND THEN PERFORM public.m2_fail(404, 'FACULTY_NOT_FOUND'); END IF;
      IF v_fac.archived_at IS NOT NULL THEN PERFORM public.m2_fail(409, 'PARENT_FACULTY_ARCHIVED'); END IF;
    END IF;

    SELECT * INTO v_before FROM public.lecturers WHERE id = p_id FOR UPDATE;
    IF NOT FOUND THEN PERFORM public.m2_fail(404, 'LECTURER_NOT_FOUND'); END IF;
    IF v_before.archived_at IS NOT NULL THEN PERFORM public.m2_fail(409, 'CATALOG_ARCHIVED'); END IF;

    UPDATE public.lecturers
      SET full_name = CASE WHEN p_input ? 'fullName' THEN v_name ELSE full_name END,
          email = CASE WHEN p_input ? 'email' THEN v_email ELSE email END,
          faculty_id = COALESCE(v_faculty, faculty_id),
          academic_title = CASE WHEN p_input ? 'academicTitle' THEN v_title ELSE academic_title END,
          bio = CASE WHEN p_input ? 'bio' THEN v_bio ELSE bio END
      WHERE id = p_id
      RETURNING * INTO v_after;

    PERFORM public.m5_write_audit(
      p_actor, 'ADMIN', 'CATALOG', 'CATALOG_LECTURER_UPDATE', 'LECTURER', v_after.id::text, NULL,
      v_reason, 'SUCCESS',
      jsonb_build_object(
        'before', jsonb_build_object('fullName', v_before.full_name, 'facultyId', v_before.faculty_id),
        'after', jsonb_build_object('fullName', v_after.full_name, 'facultyId', v_after.faculty_id)
      ),
      NULL
    );
  END IF;

  RETURN jsonb_build_object(
    'id', v_after.id, 'fullName', v_after.full_name, 'email', v_after.email,
    'facultyId', v_after.faculty_id, 'academicTitle', v_after.academic_title,
    'bio', v_after.bio, 'archivedAt', v_after.archived_at,
    'isArchived', (v_after.archived_at IS NOT NULL), 'updatedAt', v_after.updated_at
  );
EXCEPTION WHEN unique_violation THEN
  PERFORM public.m2_fail(409, 'DUPLICATE_LECTURER_EMAIL');
END;
$$;

CREATE FUNCTION public.m5_catalog_archive_lecturer(p_actor uuid, p_id uuid, p_archive boolean, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_fac_id uuid;
  v_fac_archived timestamptz;
  v_lec public.lecturers%ROWTYPE;
  v_reason text := btrim(COALESCE(p_reason, ''));
  v_now timestamptz := clock_timestamp();
BEGIN
  PERFORM public.m5_require_admin(p_actor);
  IF length(v_reason) < 5 THEN PERFORM public.m2_fail(400, 'INVALID_REASON'); END IF;

  SELECT faculty_id INTO v_fac_id FROM public.lecturers WHERE id = p_id;
  IF NOT FOUND THEN PERFORM public.m2_fail(404, 'LECTURER_NOT_FOUND'); END IF;
  SELECT archived_at INTO v_fac_archived FROM public.faculties WHERE id = v_fac_id FOR SHARE;
  SELECT * INTO v_lec FROM public.lecturers WHERE id = p_id FOR UPDATE;

  IF p_archive THEN
    IF v_lec.archived_at IS NOT NULL THEN PERFORM public.m2_fail(409, 'CATALOG_ALREADY_ARCHIVED'); END IF;
    UPDATE public.lecturers
      SET archived_at = v_now, archived_by = p_actor, archive_reason = v_reason
      WHERE id = p_id RETURNING * INTO v_lec;
    PERFORM public.m5_write_audit(
      p_actor, 'ADMIN', 'CATALOG', 'CATALOG_LECTURER_ARCHIVE', 'LECTURER', v_lec.id::text, NULL,
      v_reason, 'SUCCESS',
      jsonb_build_object('fullName', v_lec.full_name, 'archivedAt', v_now),
      NULL
    );
  ELSE
    IF v_lec.archived_at IS NULL THEN PERFORM public.m2_fail(409, 'CATALOG_NOT_ARCHIVED'); END IF;
    IF v_fac_archived IS NOT NULL THEN PERFORM public.m2_fail(409, 'PARENT_FACULTY_ARCHIVED'); END IF;
    UPDATE public.lecturers
      SET archived_at = NULL, archived_by = NULL, archive_reason = NULL
      WHERE id = p_id RETURNING * INTO v_lec;
    PERFORM public.m5_write_audit(
      p_actor, 'ADMIN', 'CATALOG', 'CATALOG_LECTURER_RESTORE', 'LECTURER', v_lec.id::text, NULL,
      v_reason, 'SUCCESS',
      jsonb_build_object('fullName', v_lec.full_name),
      NULL
    );
  END IF;

  RETURN jsonb_build_object(
    'id', v_lec.id, 'fullName', v_lec.full_name, 'facultyId', v_lec.faculty_id,
    'archivedAt', v_lec.archived_at, 'archiveReason', v_lec.archive_reason,
    'isArchived', (v_lec.archived_at IS NOT NULL)
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. AUTO-MODERATION SETTINGS WITH MANDATORY AUDIT (M5-D02 & M5-D08)
-- ----------------------------------------------------------------------------

CREATE FUNCTION public.m5_get_auto_mod_settings(p_actor uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public AS $$
BEGIN
  PERFORM public.m2_actor(p_actor, true);
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', s.id,
      'reason_code', s.reason_code,
      'threshold_count', s.threshold_count,
      'action_to_take', s.action_to_take,
      'is_enabled', s.is_enabled,
      'updated_at', s.updated_at,
      'is_retired', (s.reason_code = 'SCAM_HOUSING')
    ) ORDER BY s.reason_code ASC)
    FROM public.auto_mod_settings s
  ), '[]'::jsonb);
END;
$$;

CREATE FUNCTION public.m5_update_auto_mod_setting(
  p_actor uuid,
  p_reason_code text,
  p_threshold int,
  p_enabled boolean,
  p_reason text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  v_before public.auto_mod_settings%ROWTYPE;
  v_after public.auto_mod_settings%ROWTYPE;
  v_audit_reason text := COALESCE(NULLIF(btrim(COALESCE(p_reason, '')), ''), 'Cập nhật ngưỡng tự động tạm ẩn (' || p_reason_code || ')');
BEGIN
  PERFORM public.m5_require_admin(p_actor);
  IF p_reason_code = 'SCAM_HOUSING' THEN PERFORM public.m2_fail(410, 'FEATURE_RETIRED'); END IF;
  IF p_reason_code NOT IN ('LEAKED_EXAM', 'HARASSMENT_TOXIC', 'COPYRIGHT_WRONG_DOC', 'SPAM') THEN
    PERFORM public.m2_fail(400, 'INVALID_REPORT_REASON_CODE');
  END IF;
  IF p_threshold IS NULL OR p_threshold < 1 OR p_threshold > 50 THEN
    PERFORM public.m2_fail(400, 'INVALID_THRESHOLD');
  END IF;

  SELECT * INTO v_before FROM public.auto_mod_settings WHERE reason_code = p_reason_code FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.auto_mod_settings(reason_code, threshold_count, action_to_take, is_enabled)
    VALUES (p_reason_code, p_threshold, 'AUTO_HIDE', COALESCE(p_enabled, true))
    RETURNING * INTO v_after;
  ELSE
    UPDATE public.auto_mod_settings
      SET threshold_count = p_threshold,
          is_enabled = COALESCE(p_enabled, is_enabled),
          action_to_take = 'AUTO_HIDE',
          updated_at = clock_timestamp()
      WHERE reason_code = p_reason_code
      RETURNING * INTO v_after;
  END IF;

  PERFORM public.m5_write_audit(
    p_actor, 'ADMIN', 'SETTINGS', 'AUTO_MOD_SETTING_UPDATE', 'AUTO_MOD_SETTING', p_reason_code, NULL,
    v_audit_reason, 'SUCCESS',
    jsonb_build_object(
      'before', CASE WHEN v_before.id IS NOT NULL THEN jsonb_build_object('thresholdCount', v_before.threshold_count, 'isEnabled', v_before.is_enabled) ELSE NULL END,
      'after', jsonb_build_object('thresholdCount', v_after.threshold_count, 'isEnabled', v_after.is_enabled, 'actionToTake', v_after.action_to_take)
    ),
    NULL
  );

  RETURN to_jsonb(v_after);
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. ADMINISTRATIVE AUDIT QUERIES WITH ROLE SCOPING & ANONYMITY REDACTION (M5.5)
-- ----------------------------------------------------------------------------

CREATE FUNCTION public.m5_list_audit_logs(p_actor uuid, p_filter jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public AS $$
DECLARE
  v_role public.user_role;
  v_scope text := NULLIF(p_filter->>'scope', '');
  v_action text := NULLIF(p_filter->>'action', '');
  v_target_type text := NULLIF(p_filter->>'targetType', '');
  v_target_id text := NULLIF(p_filter->>'targetId', '');
  v_actor_id uuid := CASE WHEN NULLIF(p_filter->>'actorId', '') IS NOT NULL
    THEN (p_filter->>'actorId')::uuid ELSE NULL END;
  v_from timestamptz := CASE WHEN NULLIF(p_filter->>'from', '') IS NOT NULL
    THEN (p_filter->>'from')::timestamptz ELSE NULL END;
  v_to timestamptz := CASE WHEN NULLIF(p_filter->>'to', '') IS NOT NULL
    THEN (p_filter->>'to')::timestamptz ELSE NULL END;
  v_page int := GREATEST(1, COALESCE((p_filter->>'page')::int, 1));
  v_limit int := LEAST(50, GREATEST(1, COALESCE((p_filter->>'limit')::int, 20)));
  v_data jsonb;
BEGIN
  v_role := public.m2_actor(p_actor, true);

  -- Moderators can only access moderation-relevant scopes, never catalog/settings admin audit.
  IF v_role = 'MODERATOR' AND v_scope IN ('CATALOG', 'SETTINGS') THEN
    PERFORM public.m2_fail(403, 'FORBIDDEN_ROLE');
  END IF;

  WITH matches AS MATERIALIZED (
    SELECT a.id, a.created_at
    FROM public.m5_admin_audit_logs a
    WHERE (v_role = 'ADMIN' OR a.scope IN ('MODERATION', 'USER_SANCTION', 'IDENTITY_TRACE'))
      AND (v_scope IS NULL OR a.scope = v_scope)
      AND (v_action IS NULL OR a.action = v_action)
      AND (v_target_type IS NULL OR a.target_type = v_target_type)
      AND (v_target_id IS NULL OR a.target_id = v_target_id)
      AND (v_actor_id IS NULL OR a.actor_id = v_actor_id)
      AND (v_from IS NULL OR a.created_at >= v_from)
      AND (v_to IS NULL OR a.created_at <= v_to)
  ),
  paged AS (
    SELECT id, row_number() OVER (ORDER BY created_at DESC, id DESC) AS ord
    FROM matches
    ORDER BY created_at DESC, id DESC
    LIMIT v_limit OFFSET (v_page::bigint - 1) * v_limit
  )
  SELECT jsonb_build_object(
    'items', COALESCE((
      SELECT jsonb_agg(
        (
          SELECT jsonb_build_object(
            'id', a.id,
            'actor_id', a.actor_id,
            'actor_type', a.actor_type,
            'scope', a.scope,
            'action', a.action,
            'target_type', a.target_type,
            'target_id', a.target_id,
            -- Never leak real author identity of anonymous content or traced author through audit list.
            'is_anonymous_target', v_redacted,
            'target_user_id', CASE WHEN v_redacted THEN NULL ELSE a.target_user_id END,
            'reason', a.reason,
            'result', a.result,
            'metadata', a.metadata,
            'created_at', a.created_at,
            'actor', CASE WHEN a.actor_id IS NOT NULL THEN jsonb_build_object(
              'id', a.actor_id,
              'full_name', COALESCE(aap.full_name, 'Quản trị viên'),
              'role', au.role
            ) ELSE NULL END,
            'target_user', CASE WHEN NOT v_redacted AND a.target_user_id IS NOT NULL THEN jsonb_build_object(
              'id', tu.id,
              'full_name', COALESCE(tap.full_name, 'Sinh viên'),
              'role', tu.role,
              'status', tu.status
            ) ELSE NULL END
          )
          FROM (
            SELECT (
              a.action = 'TRACE_ANONYMOUS_AUTHOR'
              OR COALESCE((a.metadata->>'isAnonymousTarget')::boolean, false)
              OR public.m5_is_anonymous_content(a.target_type, a.target_id)
            ) AS v_redacted
          ) rflag
        ) ORDER BY pg.ord
      )
      FROM paged pg
      JOIN public.m5_admin_audit_logs a ON a.id = pg.id
      LEFT JOIN public.users au ON au.id = a.actor_id
      LEFT JOIN public.academic_profiles aap ON aap.user_id = a.actor_id
      LEFT JOIN public.users tu ON tu.id = a.target_user_id
      LEFT JOIN public.academic_profiles tap ON tap.user_id = a.target_user_id
    ), '[]'::jsonb),
    'meta', jsonb_build_object(
      'page', v_page,
      'limit', v_limit,
      'total', (SELECT count(*)::int FROM matches)
    )
  ) INTO v_data;

  RETURN v_data;
END;
$$;

-- Backward-compatible fixed moderation_actions list (proper academic_profiles join + anonymous redaction).
CREATE FUNCTION public.m5_list_moderation_actions(p_actor uuid, p_page int DEFAULT 1, p_limit int DEFAULT 50)
RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public AS $$
DECLARE
  v_page int := GREATEST(1, COALESCE(p_page, 1));
  v_limit int := LEAST(50, GREATEST(1, COALESCE(p_limit, 50)));
  v_data jsonb;
BEGIN
  PERFORM public.m2_actor(p_actor, true);

  WITH paged AS (
    SELECT ma.id, row_number() OVER (ORDER BY ma.created_at DESC, ma.id DESC) AS ord
    FROM public.moderation_actions ma
    ORDER BY ma.created_at DESC, ma.id DESC
    LIMIT v_limit OFFSET (v_page::bigint - 1) * v_limit
  )
  SELECT jsonb_build_object(
    'items', COALESCE((
      SELECT jsonb_agg(
        (
          SELECT jsonb_build_object(
            'id', ma.id,
            'moderator_id', ma.moderator_id,
            'target_user_id', CASE WHEN v_redacted THEN NULL ELSE ma.target_user_id END,
            'target_type', ma.target_type,
            'target_id', ma.target_id,
            'action_taken', ma.action_taken,
            'reason', ma.reason,
            'expires_at', ma.expires_at,
            'created_at', ma.created_at,
            'is_anonymous_target', v_redacted,
            'moderator', CASE WHEN ma.moderator_id IS NOT NULL THEN jsonb_build_object(
              'id', ma.moderator_id,
              'full_name', COALESCE(map.full_name, 'Quản trị viên')
            ) ELSE NULL END,
            'target_user', CASE WHEN NOT v_redacted AND ma.target_user_id IS NOT NULL THEN jsonb_build_object(
              'id', tu.id,
              'full_name', COALESCE(tap.full_name, 'Sinh viên'),
              'karma_points', tu.karma_points
            ) ELSE NULL END
          )
          FROM (
            SELECT public.m5_is_anonymous_content(ma.target_type, ma.target_id) AS v_redacted
          ) rflag
        ) ORDER BY pg.ord
      )
      FROM paged pg
      JOIN public.moderation_actions ma ON ma.id = pg.id
      LEFT JOIN public.academic_profiles map ON map.user_id = ma.moderator_id
      LEFT JOIN public.users tu ON tu.id = ma.target_user_id
      LEFT JOIN public.academic_profiles tap ON tap.user_id = ma.target_user_id
    ), '[]'::jsonb),
    'meta', jsonb_build_object(
      'page', v_page,
      'limit', v_limit,
      'total', (SELECT count(*)::int FROM public.moderation_actions)
    )
  ) INTO v_data;

  RETURN v_data;
END;
$$;

-- ----------------------------------------------------------------------------
-- 10. SIMPLIFIED ACADEMIC KARMA SUMMARY, HISTORY & LEADERBOARD (M5.6 / M5-D09)
-- ----------------------------------------------------------------------------

CREATE FUNCTION public.m5_karma_summary(p_user uuid, p_page int DEFAULT 1, p_limit int DEFAULT 20)
RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public AS $$
DECLARE
  v_karma int;
  v_page int := GREATEST(1, COALESCE(p_page, 1));
  v_limit int := LEAST(50, GREATEST(1, COALESCE(p_limit, 20)));
  v_stats record;
  v_tier_code text;
  v_badge_label text;
  v_next_points int;
  v_items jsonb;
BEGIN
  SELECT karma_points INTO v_karma FROM public.users WHERE id = p_user;
  IF NOT FOUND THEN PERFORM public.m2_fail(404, 'USER_NOT_FOUND'); END IF;

  IF v_karma < 0 THEN
    v_tier_code := 'COMMUNITY_MEMBER';
    v_badge_label := 'Thành viên cộng đồng';
    v_next_points := 0 - v_karma;
  ELSIF v_karma < 50 THEN
    v_tier_code := 'VERIFIED_MEMBER';
    v_badge_label := 'Verified Student';
    v_next_points := 50 - v_karma;
  ELSIF v_karma < 150 THEN
    v_tier_code := 'ACTIVE_CONTRIBUTOR';
    v_badge_label := 'Active Contributor';
    v_next_points := 150 - v_karma;
  ELSE
    v_tier_code := 'TRUSTED_SCHOLAR';
    v_badge_label := 'Trusted Scholar';
    v_next_points := NULL;
  END IF;

  SELECT
    COALESCE(sum(points_delta) FILTER (WHERE points_delta > 0), 0)::int AS total_earned,
    COALESCE(sum(abs(points_delta)) FILTER (WHERE points_delta < 0), 0)::int AS total_deducted,
    count(*)::int AS total_count,
    count(*) FILTER (WHERE action_type = 'ANSWER_ACCEPTED')::int AS accepted_count,
    COALESCE(sum(points_delta) FILTER (WHERE action_type = 'ANSWER_ACCEPTED'), 0)::int AS accepted_points,
    count(*) FILTER (WHERE action_type = 'POST_OR_COMMENT_UPVOTED')::int AS upvote_count,
    COALESCE(sum(points_delta) FILTER (WHERE action_type = 'POST_OR_COMMENT_UPVOTED'), 0)::int AS upvote_points,
    count(*) FILTER (WHERE action_type = 'DOCUMENT_UPVOTED')::int AS doc_upvote_count,
    COALESCE(sum(points_delta) FILTER (WHERE action_type = 'DOCUMENT_UPVOTED'), 0)::int AS doc_upvote_points,
    count(*) FILTER (WHERE action_type = 'CONTENT_REMOVED_VIOLATION')::int AS violation_count,
    COALESCE(sum(points_delta) FILTER (WHERE action_type = 'CONTENT_REMOVED_VIOLATION'), 0)::int AS violation_points,
    count(*) FILTER (WHERE action_type NOT IN ('ANSWER_ACCEPTED', 'POST_OR_COMMENT_UPVOTED', 'DOCUMENT_UPVOTED', 'CONTENT_REMOVED_VIOLATION'))::int AS other_count,
    COALESCE(sum(points_delta) FILTER (WHERE action_type NOT IN ('ANSWER_ACCEPTED', 'POST_OR_COMMENT_UPVOTED', 'DOCUMENT_UPVOTED', 'CONTENT_REMOVED_VIOLATION')), 0)::int AS other_points
  INTO v_stats
  FROM public.karma_ledger
  WHERE user_id = p_user;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', k.id,
    'user_id', k.user_id,
    'action_type', k.action_type,
    'points_delta', k.points_delta,
    'reference_type', k.reference_type,
    'reference_id', k.reference_id,
    'created_at', k.created_at
  ) ORDER BY k.created_at DESC, k.id DESC), '[]'::jsonb)
  INTO v_items
  FROM (
    SELECT * FROM public.karma_ledger
    WHERE user_id = p_user
    ORDER BY created_at DESC, id DESC
    LIMIT v_limit OFFSET (v_page::bigint - 1) * v_limit
  ) k;

  RETURN jsonb_build_object(
    'currentKarma', v_karma,
    'tier', jsonb_build_object(
      'tierCode', v_tier_code,
      'badgeLabel', v_badge_label,
      'dailyDownloadLimit', NULL,
      'canCreateCustomGroup', true,
      'nextTierPoints', v_next_points
    ),
    'stats', jsonb_build_object(
      'totalEarned', v_stats.total_earned,
      'totalDeducted', v_stats.total_deducted,
      'transactionsCount', v_stats.total_count,
      'breakdown', jsonb_build_object(
        'acceptedAnswers', jsonb_build_object('count', v_stats.accepted_count, 'points', v_stats.accepted_points),
        'positiveVotes', jsonb_build_object('count', v_stats.upvote_count, 'points', v_stats.upvote_points),
        'documentUpvotes', jsonb_build_object('count', v_stats.doc_upvote_count, 'points', v_stats.doc_upvote_points),
        'violationRemovals', jsonb_build_object('count', v_stats.violation_count, 'points', v_stats.violation_points),
        'historicalOther', jsonb_build_object('count', v_stats.other_count, 'points', v_stats.other_points)
      )
    ),
    'recentTransactions', v_items,
    'history', jsonb_build_object(
      'items', v_items,
      'meta', jsonb_build_object('page', v_page, 'limit', v_limit, 'total', v_stats.total_count)
    )
  );
END;
$$;

CREATE FUNCTION public.m5_karma_leaderboard(p_faculty uuid DEFAULT NULL, p_page int DEFAULT 1, p_limit int DEFAULT 20)
RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public AS $$
DECLARE
  v_page int := GREATEST(1, COALESCE(p_page, 1));
  v_limit int := LEAST(50, GREATEST(1, COALESCE(p_limit, 20)));
  v_data jsonb;
BEGIN
  WITH eligible AS MATERIALIZED (
    SELECT
      u.id,
      u.karma_points,
      u.created_at,
      COALESCE(ap.full_name, 'Sinh viên') AS full_name,
      ap.avatar_url,
      ap.major,
      ap.faculty_id,
      f.name AS faculty_name,
      row_number() OVER (ORDER BY u.karma_points DESC, u.created_at ASC, u.id ASC)::int AS rank
    FROM public.users u
    JOIN public.academic_profiles ap ON ap.user_id = u.id
    LEFT JOIN public.faculties f ON f.id = ap.faculty_id
    WHERE u.is_verified_student = true
      AND u.status IN ('ACTIVE', 'WARNED')
      AND (p_faculty IS NULL OR ap.faculty_id = p_faculty)
  ),
  paged AS (
    SELECT * FROM eligible
    ORDER BY rank ASC
    LIMIT v_limit OFFSET (v_page::bigint - 1) * v_limit
  )
  SELECT jsonb_build_object(
    'items', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'rank', p.rank,
        'userId', p.id,
        'fullName', p.full_name,
        'avatarUrl', p.avatar_url,
        'major', p.major,
        'facultyId', p.faculty_id,
        'facultyName', p.faculty_name,
        'karmaPoints', p.karma_points,
        'badgeLabel', CASE
          WHEN p.karma_points >= 150 THEN 'Trusted Scholar'
          WHEN p.karma_points >= 50 THEN 'Active Contributor'
          WHEN p.karma_points >= 0 THEN 'Verified Student'
          ELSE 'Thành viên cộng đồng'
        END
      ) ORDER BY p.rank ASC) FROM paged p
    ), '[]'::jsonb),
    'meta', jsonb_build_object(
      'page', v_page,
      'limit', v_limit,
      'total', (SELECT count(*)::int FROM eligible)
    )
  ) INTO v_data;

  RETURN v_data;
END;
$$;

CREATE FUNCTION public.m5_user_privileges(p_user uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public AS $$
DECLARE
  v_user record;
  v_eligible boolean;
  v_verified_eligible boolean;
  v_karma int;
BEGIN
  SELECT id, karma_points, role, is_verified_student, status
  INTO v_user
  FROM public.users
  WHERE id = p_user;
  IF NOT FOUND THEN PERFORM public.m2_fail(404, 'USER_NOT_FOUND'); END IF;

  v_karma := COALESCE(v_user.karma_points, 0);
  v_eligible := v_user.status IN ('ACTIVE', 'WARNED');
  v_verified_eligible := v_eligible AND v_user.is_verified_student;

  RETURN jsonb_build_object(
    'userId', v_user.id,
    'karmaPoints', v_karma,
    'tierCode', CASE
      WHEN v_karma >= 150 THEN 'TRUSTED_SCHOLAR'
      WHEN v_karma >= 50 THEN 'ACTIVE_CONTRIBUTOR'
      WHEN v_karma >= 0 THEN 'VERIFIED_MEMBER'
      ELSE 'COMMUNITY_MEMBER'
    END,
    'badgeLabel', CASE
      WHEN v_karma >= 150 THEN 'Trusted Scholar'
      WHEN v_karma >= 50 THEN 'Active Contributor'
      WHEN v_karma >= 0 THEN 'Verified Student'
      ELSE 'Thành viên cộng đồng'
    END,
    'isRestricted', (NOT v_eligible),
    'dailyDownloadLimit', NULL,
    'downloadsUsedToday', 0,
    'remainingDownloadsToday', NULL,
    'canCreateCustomGroup', v_verified_eligible,
    'canPost', v_verified_eligible,
    'karmaRestrictionsRetired', true
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 11. EXPLICIT GRANTS & PRIVILEGE HARDENING
-- ----------------------------------------------------------------------------

REVOKE ALL ON public.m5_admin_audit_logs, public.auto_mod_settings, public.karma_ledger,
  public.privilege_tiers, public.content_reports, public.moderation_actions
  FROM PUBLIC, anon, authenticated;

DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT c.relname, string_agg(quote_ident(a.attname), ',') AS columns
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
    WHERE n.nspname = 'public' AND c.relname IN (
      'm5_admin_audit_logs', 'auto_mod_settings', 'karma_ledger',
      'privilege_tiers', 'content_reports', 'moderation_actions'
    )
    GROUP BY c.relname
  LOOP
    EXECUTE format('REVOKE ALL (%s) ON public.%I FROM PUBLIC, anon, authenticated', t.columns, t.relname);
  END LOOP;
END;
$$;

-- Audit log is append-only even at grant level (plus BEFORE UPDATE/DELETE trigger).
REVOKE ALL ON public.m5_admin_audit_logs FROM service_role;
GRANT SELECT, INSERT ON public.m5_admin_audit_logs TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.auto_mod_settings, public.karma_ledger,
  public.privilege_tiers, public.content_reports, public.moderation_actions,
  public.faculties, public.courses, public.lecturers,
  public.users, public.academic_profiles, public.documents TO service_role;

DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS signature FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public' AND left(p.proname, 3) IN ('m1_', 'm2_', 'm5_')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.signature);
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';
COMMIT;
