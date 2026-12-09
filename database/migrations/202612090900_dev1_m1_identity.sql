-- Apply once after schema/01..08 (including on a fresh install). Backend-issued JWT, not Supabase Auth.
BEGIN;

CREATE UNIQUE INDEX users_m1_email_normalized_uq ON public.users (lower(btrim(email)));

-- Repair legacy accounts left without a profile by the old two-request registration.
INSERT INTO public.academic_profiles (user_id,full_name,anonymous_handle)
SELECT id,'Sinh viên Campus Social','SinhVien_' || replace(gen_random_uuid()::text,'-','')
FROM public.users u
WHERE NOT EXISTS (SELECT 1 FROM public.academic_profiles p WHERE p.user_id=u.id);

ALTER TABLE public.student_verifications
  ADD COLUMN purpose text NOT NULL DEFAULT 'VERIFY' CHECK (purpose IN ('VERIFY','RESET')),
  ADD COLUMN otp_version smallint NOT NULL DEFAULT 0,
  ADD COLUMN invalidated_at timestamptz;
CREATE INDEX m1_verification_current_idx ON public.student_verifications
  (user_id,purpose,created_at DESC,id DESC) WHERE otp_version=1;

CREATE TABLE public.identity_sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  refresh_hash text NOT NULL CHECK (length(refresh_hash)=64),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '30 days',
  revoked_at timestamptz,
  CHECK (expires_at > created_at)
);
CREATE INDEX identity_sessions_by_user ON public.identity_sessions(user_id) WHERE revoked_at IS NULL;
CREATE INDEX identity_sessions_by_expiry ON public.identity_sessions(expires_at);
CREATE TABLE public.identity_spent_refresh (
  session_id uuid REFERENCES public.identity_sessions(id) ON DELETE CASCADE,
  refresh_hash text CHECK (length(refresh_hash)=64),
  PRIMARY KEY(session_id,refresh_hash)
);
CREATE TABLE public.identity_rate_limits (
  key text PRIMARY KEY, window_at timestamptz NOT NULL, hits integer NOT NULL CHECK (hits > 0)
);

ALTER TABLE public.identity_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.identity_spent_refresh ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.identity_rate_limits ENABLE ROW LEVEL SECURITY;

-- The Express serializers are the only public presentation layer for raw identity/content rows.
REVOKE ALL ON public.identity_sessions, public.identity_spent_refresh, public.identity_rate_limits,
  public.users, public.student_verifications, public.academic_profiles, public.user_skills,
  public.posts, public.comments, public.course_reviews, public.votes
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.identity_sessions, public.identity_spent_refresh,
  public.identity_rate_limits, public.users, public.student_verifications, public.academic_profiles,
  public.user_skills, public.posts, public.comments, public.course_reviews, public.votes TO service_role;

CREATE FUNCTION public.m1_take_limit(p_key text, p_seconds integer, p_max integer)
RETURNS boolean LANGUAGE plpgsql SET search_path='' AS $$
DECLARE accepted boolean;
BEGIN
  INSERT INTO public.identity_rate_limits AS r(key,window_at,hits)
    VALUES(p_key,clock_timestamp(),1)
  ON CONFLICT(key) DO UPDATE SET
    window_at=CASE WHEN r.window_at <= clock_timestamp()-make_interval(secs=>p_seconds) THEN clock_timestamp() ELSE r.window_at END,
    hits=CASE WHEN r.window_at <= clock_timestamp()-make_interval(secs=>p_seconds) THEN 1 ELSE r.hits+1 END
  WHERE r.hits < p_max OR r.window_at <= clock_timestamp()-make_interval(secs=>p_seconds)
  RETURNING true INTO accepted;
  RETURN coalesce(accepted,false);
END $$;

CREATE FUNCTION public.m1_credentials(p_email text)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT jsonb_build_object('id',id,'passwordHash',password_hash)
  FROM public.users WHERE lower(btrim(email))=p_email;
$$;

CREATE FUNCTION public.m1_issue_otp(p_email text, p_purpose text, p_digest text,p_other_digest text,
    p_name text, p_password_hash text, p_handle text)
RETURNS uuid LANGUAGE plpgsql SET search_path='' AS $$
DECLARE u public.users%ROWTYPE; challenge uuid; t timestamptz;
BEGIN
  IF p_purpose='VERIFY' AND p_name IS NOT NULL THEN
    INSERT INTO public.users(email,password_hash) VALUES(p_email,p_password_hash)
      ON CONFLICT ((lower(btrim(email)))) DO NOTHING RETURNING id INTO challenge;
    IF challenge IS NOT NULL THEN
      INSERT INTO public.academic_profiles(user_id,full_name,anonymous_handle) VALUES(challenge,p_name,p_handle);
    END IF;
  END IF;
  SELECT * INTO u FROM public.users WHERE lower(btrim(email))=p_email FOR UPDATE;
  IF NOT FOUND OR u.status NOT IN ('ACTIVE','WARNED')
    OR (p_purpose='VERIFY' AND (u.is_verified_student OR u.password_hash IS NULL)) THEN RETURN NULL; END IF;
  t := clock_timestamp();
  -- Do not reissue the same digits as another still-in-window code for either purpose.
  IF EXISTS (SELECT 1 FROM public.student_verifications WHERE user_id=u.id AND otp_version=1
    AND otp_hash=CASE WHEN purpose=p_purpose THEN p_digest ELSE p_other_digest END
    AND created_at>t-interval '30 minutes')
  THEN RETURN NULL; END IF;
  UPDATE public.student_verifications SET invalidated_at=t
    WHERE user_id=u.id AND purpose=p_purpose AND otp_version=1 AND verified_at IS NULL AND invalidated_at IS NULL;
  INSERT INTO public.student_verifications(user_id,edu_email,purpose,otp_version,otp_hash,expires_at,last_sent_at,created_at)
    VALUES(u.id,p_email,p_purpose,1,p_digest,t+interval '5 minutes',t,t) RETURNING id INTO challenge;
  RETURN challenge;
END $$;

CREATE FUNCTION public.m1_consume_otp(p_email text, p_purpose text, p_digest text,
    p_expected_hash text, p_new_hash text, p_sid uuid, p_refresh_hash text)
RETURNS uuid LANGUAGE plpgsql SET search_path='' AS $$
DECLARE u public.users%ROWTYPE; c public.student_verifications%ROWTYPE; t timestamptz;
BEGIN
  SELECT * INTO u FROM public.users WHERE lower(btrim(email))=p_email FOR UPDATE;
  IF NOT FOUND OR u.status NOT IN ('ACTIVE','WARNED') OR (p_purpose='VERIFY' AND u.is_verified_student)
    THEN RETURN NULL; END IF;
  SELECT * INTO c FROM public.student_verifications WHERE user_id=u.id AND purpose=p_purpose AND otp_version=1
    ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE;
  t := clock_timestamp();
  IF c.id IS NULL OR c.invalidated_at IS NOT NULL OR c.verified_at IS NOT NULL
    OR c.expires_at<=t OR c.attempts>=c.max_attempts THEN RETURN NULL; END IF;
  UPDATE public.student_verifications SET attempts=attempts+1 WHERE id=c.id;
  IF c.otp_hash IS DISTINCT FROM p_digest OR
    (p_purpose='VERIFY' AND (p_expected_hash IS NULL OR u.password_hash IS DISTINCT FROM p_expected_hash))
    THEN RETURN NULL; END IF;
  UPDATE public.student_verifications SET verified_at=t WHERE id=c.id;
  -- Preserve staff role; successful reset never lifts a sanction or marks student verified.
  IF p_purpose='VERIFY' THEN
    UPDATE public.users SET is_verified_student=true,verified_at=t,last_login_at=t,
      role=CASE WHEN role='UNVERIFIED_USER' THEN 'VERIFIED_STUDENT'::public.user_role ELSE role END WHERE id=u.id;
  ELSE
    UPDATE public.users SET password_hash=p_new_hash WHERE id=u.id;
    UPDATE public.student_verifications SET invalidated_at=t
      WHERE user_id=u.id AND verified_at IS NULL AND invalidated_at IS NULL;
  END IF;
  UPDATE public.identity_sessions SET revoked_at=t WHERE user_id=u.id AND revoked_at IS NULL;
  IF p_purpose='VERIFY' THEN
    INSERT INTO public.identity_sessions(id,user_id,refresh_hash) VALUES(p_sid,u.id,p_refresh_hash);
  END IF;
  RETURN u.id;
END $$;

CREATE FUNCTION public.m1_start_session(p_user uuid,p_expected_hash text,p_sid uuid,p_refresh_hash text)
RETURNS text LANGUAGE plpgsql SET search_path='' AS $$
DECLARE u public.users%ROWTYPE;
BEGIN
  SELECT * INTO u FROM public.users WHERE id=p_user FOR UPDATE;
  IF NOT FOUND OR p_expected_hash IS NULL OR u.password_hash IS DISTINCT FROM p_expected_hash THEN RETURN 'invalid'; END IF;
  IF u.status NOT IN ('ACTIVE','WARNED') THEN RETURN 'restricted'; END IF;
  INSERT INTO public.identity_sessions(id,user_id,refresh_hash) VALUES(p_sid,u.id,p_refresh_hash);
  UPDATE public.users SET last_login_at=clock_timestamp() WHERE id=u.id;
  RETURN 'ok';
END $$;

CREATE FUNCTION public.m1_rotate_session(p_sid uuid,p_old text,p_new text)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE s public.identity_sessions%ROWTYPE; u public.users%ROWTYPE; t timestamptz;
BEGIN
  SELECT usr.* INTO u FROM public.users usr JOIN public.identity_sessions sess ON sess.user_id=usr.id
    WHERE sess.id=p_sid FOR UPDATE OF usr;
  IF NOT FOUND THEN RETURN '{"result":"invalid"}'; END IF;
  SELECT * INTO s FROM public.identity_sessions WHERE id=p_sid FOR UPDATE;
  t := clock_timestamp();
  IF NOT FOUND OR s.revoked_at IS NOT NULL OR s.expires_at<=t THEN RETURN '{"result":"invalid"}'; END IF;
  IF s.refresh_hash IS DISTINCT FROM p_old THEN
    IF EXISTS (SELECT 1 FROM public.identity_spent_refresh WHERE session_id=p_sid AND refresh_hash=p_old) THEN
      UPDATE public.identity_sessions SET revoked_at=t WHERE id=p_sid;
    END IF;
    RETURN '{"result":"invalid"}';
  END IF;
  IF u.status NOT IN ('ACTIVE','WARNED') THEN RETURN '{"result":"restricted"}'; END IF;
  INSERT INTO public.identity_spent_refresh VALUES(p_sid,p_old);
  UPDATE public.identity_sessions SET refresh_hash=p_new WHERE id=p_sid;
  RETURN jsonb_build_object('result','ok','userId',u.id,'expiresAt',s.expires_at,
    'profile',public.m1_read_profile(u.id,true));
END $$;

CREATE FUNCTION public.m1_end_session(p_sid uuid,p_hash text,p_actor uuid)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  PERFORM 1 FROM public.users u JOIN public.identity_sessions s ON s.user_id=u.id WHERE s.id=p_sid FOR UPDATE OF u;
  UPDATE public.identity_sessions s SET revoked_at=clock_timestamp()
    WHERE s.id=p_sid AND s.revoked_at IS NULL AND
    (s.user_id=p_actor OR s.refresh_hash=p_hash OR
     EXISTS (SELECT 1 FROM public.identity_spent_refresh x WHERE x.session_id=s.id AND x.refresh_hash=p_hash));
END;
$$;

CREATE FUNCTION public.m1_live_session(p_sid uuid,p_user uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT jsonb_build_object('email',u.email,'role',u.role,'isVerifiedStudent',u.is_verified_student,
    'status',u.status,'anonymousHandle',p.anonymous_handle,
    'sessionActive',s.revoked_at IS NULL AND s.expires_at>statement_timestamp())
  FROM public.identity_sessions s JOIN public.users u ON u.id=s.user_id
  LEFT JOIN public.academic_profiles p ON p.user_id=u.id
  WHERE s.id=p_sid AND u.id=p_user;
$$;

CREATE FUNCTION public.m1_revoke_on_restriction()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  UPDATE public.identity_sessions SET revoked_at=clock_timestamp() WHERE user_id=NEW.id AND revoked_at IS NULL;
  RETURN NEW;
END $$;
CREATE TRIGGER m1_revoke_on_restriction AFTER UPDATE OF status ON public.users
  FOR EACH ROW WHEN (NEW.status IN ('SUSPENDED','BANNED') AND OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.m1_revoke_on_restriction();

CREATE FUNCTION public.m1_read_profile(p_user uuid,p_owner boolean)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT jsonb_build_object('userId',u.id,'role',u.role,'isVerifiedStudent',u.is_verified_student,
    'karmaPoints',u.karma_points,'fullName',p.full_name,'avatarUrl',p.avatar_url,
    'facultyId',p.faculty_id,'faculty',CASE WHEN f.id IS NOT NULL THEN
      jsonb_build_object('id',f.id,'code',f.code,'name',f.name) END,
    'major',p.major,'cohort',p.cohort,'careerGoal',p.career_goal,'bio',p.bio,
    'skills',coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'skillName',s.skill_name,
      'category',s.category,'proficiencyLevel',s.proficiency_level) ORDER BY s.category,s.skill_name)
      FROM public.user_skills s WHERE s.user_id=u.id),'[]'::jsonb))
  || CASE WHEN p_owner THEN jsonb_build_object('email',u.email,'verifiedAt',u.verified_at,
    'accountStatus',u.status,'studentCode',p.student_code,'className',p.class_name,
    'anonymousHandle',p.anonymous_handle,'anonymousAvatar',NULL,'anonymousLastChangedAt',p.anonymous_last_changed_at,
    'updatedAt',p.updated_at) ELSE '{}'::jsonb END
  FROM public.users u JOIN public.academic_profiles p ON p.user_id=u.id
  LEFT JOIN public.faculties f ON f.id=p.faculty_id
  WHERE u.id=p_user AND u.status IN ('ACTIVE','WARNED');
$$;

CREATE FUNCTION public.m1_update_profile(p_user uuid,p_patch jsonb,p_skills jsonb)
RETURNS text LANGUAGE plpgsql SET search_path='' AS $$
DECLARE u public.users%ROWTYPE; profile public.academic_profiles%ROWTYPE; violated text;
BEGIN
  SELECT * INTO u FROM public.users WHERE id=p_user FOR UPDATE;
  IF NOT FOUND OR u.status NOT IN ('ACTIVE','WARNED') THEN RETURN 'restricted'; END IF;
  SELECT * INTO profile FROM public.academic_profiles WHERE user_id=p_user FOR UPDATE;
  IF NOT FOUND THEN RETURN 'missing'; END IF;
  profile := jsonb_populate_record(profile,p_patch);
  UPDATE public.academic_profiles SET full_name=profile.full_name,avatar_url=profile.avatar_url,
    student_code=profile.student_code,faculty_id=profile.faculty_id,major=profile.major,
    cohort=profile.cohort,class_name=profile.class_name,career_goal=profile.career_goal,bio=profile.bio
    WHERE user_id=p_user;
  IF p_skills IS NOT NULL THEN
    DELETE FROM public.user_skills WHERE user_id=p_user;
    INSERT INTO public.user_skills(user_id,skill_name,category,proficiency_level)
      SELECT p_user,x.skill_name,x.category,x.proficiency_level FROM jsonb_to_recordset(p_skills)
      AS x(skill_name text,category public.skill_category,proficiency_level public.skill_proficiency);
  END IF;
  RETURN 'ok';
EXCEPTION WHEN unique_violation OR foreign_key_violation THEN
  GET STACKED DIAGNOSTICS violated=CONSTRAINT_NAME;
  CASE violated
    WHEN 'academic_profiles_student_code_key' THEN RETURN 'student_code';
    WHEN 'academic_profiles_faculty_id_fkey' THEN RETURN 'faculty';
    WHEN 'uq_user_skill' THEN RETURN 'skills';
    ELSE RAISE;
  END CASE;
END $$;

CREATE FUNCTION public.m1_change_handle(p_user uuid,p_handle text)
RETURNS text LANGUAGE plpgsql SET search_path='' AS $$
DECLARE u public.users%ROWTYPE; p public.academic_profiles%ROWTYPE; t timestamptz;
BEGIN
  SELECT * INTO u FROM public.users WHERE id=p_user FOR UPDATE;
  IF NOT FOUND OR u.status NOT IN ('ACTIVE','WARNED') OR NOT u.is_verified_student THEN RETURN 'restricted'; END IF;
  SELECT * INTO p FROM public.academic_profiles WHERE user_id=p_user FOR UPDATE;
  IF NOT FOUND THEN RETURN 'missing'; END IF;
  IF p.anonymous_handle=p_handle THEN RETURN 'ok'; END IF;
  t := clock_timestamp();
  IF p.anonymous_last_changed_at>t-interval '30 days' THEN RETURN 'cooldown'; END IF;
  IF lower(p_handle) IN (lower(split_part(u.email,'@',1)),lower(p.student_code),
    lower(regexp_replace(p.full_name,'[[:space:]]','','g'))) THEN RETURN 'identifying'; END IF;
  UPDATE public.academic_profiles SET anonymous_handle=p_handle, anonymous_avatar=NULL,
    anonymous_last_changed_at=t WHERE user_id=p_user;
  RETURN 'ok';
EXCEPTION WHEN unique_violation THEN RETURN 'taken';
END $$;

-- Supabase creates functions with broad default EXECUTE; restrict every RPC explicitly.
DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS signature FROM pg_proc p
    WHERE p.pronamespace='public'::regnamespace AND left(p.proname,3)='m1_'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.signature);
  END LOOP;
END $$;
COMMIT;
