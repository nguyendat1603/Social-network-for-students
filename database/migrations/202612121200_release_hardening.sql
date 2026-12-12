-- ============================================================================
-- ADDITIVE RELEASE HARDENING MIGRATION (Step 6 of combined rollout)
-- Apply once after:
--   1. 202612090900_dev1_m1_identity.sql
--   2. 202612101100_dev2_m3_m4_resources_collaboration.sql
--   3. 202612111000_dev1_m2_community.sql
--   4. 202612112300_dev1_m5_administration.sql
--   5. 202612120900_integration_full_system.sql (amended or pre-amendment 58bafca)
--
-- Scope:
--   A. Close legacy per-column privilege exposure on the 7 identity tables and
--      perform a fail-closed table/column/RPC privilege sweep across all 41 tables.
--   B. Add structural CHECK constraints on public.conversations preventing
--      orphaned PROJECT_GROUP rows and invalid type/key mappings.
--   C. Enforce staff self-moderation governance in public.m2_moderate
--      (staff cannot dismiss reports on or restore their own content; audited
--      violation removal remains permitted under the existing Karma contract).
--   D. Low SQL defense-in-depth fixes (pagination clamping and null-safe message copy).
-- ============================================================================
BEGIN;

-- ----------------------------------------------------------------------------
-- 1. PREREQUISITE VERIFICATION (M1, Dev 2, M2, M5, Integration)
-- ----------------------------------------------------------------------------
DO $$
DECLARE missing text[] := ARRAY[]::text[];
BEGIN
  IF to_regclass('public.identity_sessions') IS NULL
     OR to_regclass('public.identity_spent_refresh') IS NULL
     OR to_regclass('public.identity_rate_limits') IS NULL
     OR to_regclass('public.users_m1_email_normalized_uq') IS NULL THEN
    missing := array_append(missing, 'M1 (202612090900_dev1_m1_identity.sql)');
  END IF;

  IF to_regclass('public.uq_document_course_sha256_active') IS NULL
     OR to_regclass('public.idx_documents_status_created') IS NULL
     OR to_regclass('public.idx_messages_conversation_created_desc') IS NULL
     OR to_regclass('public.idx_notifications_recipient_created_desc') IS NULL
     OR NOT EXISTS (
       SELECT 1 FROM pg_constraint
       WHERE conname = 'chk_recruitment_slots_filled_le_needed'
         AND conrelid = to_regclass('public.recruitment_slots')
     ) THEN
    missing := array_append(missing, 'Dev 2 (202612101100_dev2_m3_m4_resources_collaboration.sql)');
  END IF;

  IF to_regclass('public.course_follows') IS NULL
     OR to_regclass('public.m2_answer_notice_claims') IS NULL
     OR to_regprocedure('public.m2_record_karma(uuid,uuid,text,integer,text,text)') IS NULL THEN
    missing := array_append(missing, 'M2 (202612111000_dev1_m2_community.sql)');
  END IF;

  IF to_regclass('public.m5_admin_audit_logs') IS NULL
     OR to_regprocedure('public.m5_assert_active_catalog(uuid,uuid,uuid)') IS NULL
     OR to_regprocedure('public.m5_write_audit(uuid,text,text,text,text,text,uuid,text,text,jsonb,uuid)') IS NULL THEN
    missing := array_append(missing, 'M5 (202612112300_dev1_m5_administration.sql)');
  END IF;

  IF to_regclass('public.campus_current_application') IS NULL
     OR to_regclass('public.campus_one_group_lead') IS NULL
     OR to_regprocedure('public.campus_workspace(uuid,uuid,boolean)') IS NULL
     OR to_regprocedure('public.campus_document_vote(uuid,uuid,public.vote_type)') IS NULL THEN
    missing := array_append(missing, 'Integration (202612120900_integration_full_system.sql)');
  END IF;

  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'Missing release-hardening prerequisites: %. Apply missing migrations in exact order before running 202612121200_release_hardening.sql.',
      array_to_string(missing, ', ');
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. CONVERSATION INTEGRITY GUARD & STRUCTURAL CONSTRAINTS
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.type = 'PROJECT_GROUP'
      AND (c.study_group_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.study_groups g WHERE g.id = c.study_group_id))
  ) THEN
    RAISE EXCEPTION 'Orphaned PROJECT_GROUP conversations exist; resolve manually before applying conversation integrity constraints.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.conversations WHERE study_group_id IS NOT NULL AND type <> 'PROJECT_GROUP')
     OR EXISTS (SELECT 1 FROM public.conversations WHERE direct_pair_key IS NOT NULL AND type <> 'DIRECT')
     OR EXISTS (SELECT 1 FROM public.conversations WHERE type = 'DIRECT' AND direct_pair_key IS NULL)
     OR EXISTS (
       SELECT 1 FROM public.conversations
       WHERE type = 'DIRECT' AND direct_pair_key IS NOT NULL AND (
         direct_pair_key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         OR split_part(direct_pair_key, ':', 1) >= split_part(direct_pair_key, ':', 2)
       )
     )
     OR EXISTS (
       SELECT 1 FROM public.conversations c
       WHERE c.type = 'DIRECT' AND (
         (SELECT count(*) FROM public.conversation_participants p WHERE p.conversation_id = c.id) <> 2
         OR (
           SELECT coalesce(string_agg(p.user_id::text, ':' ORDER BY p.user_id::text), '')
           FROM public.conversation_participants p WHERE p.conversation_id = c.id
         ) <> c.direct_pair_key
       )
     )
     OR EXISTS (
       SELECT 1 FROM (
         SELECT string_agg(p.user_id::text, ':' ORDER BY p.user_id::text) AS pair_key
         FROM public.conversations c
         JOIN public.conversation_participants p ON p.conversation_id = c.id
         WHERE c.type = 'DIRECT'
         GROUP BY c.id
         HAVING count(*) = 2
       ) d
       GROUP BY pair_key
       HAVING count(*) > 1
     ) THEN
    RAISE EXCEPTION 'Invalid conversation type, direct_pair_key, or DIRECT participant mappings exist; run database/checks/full_system_preflight.sql before applying release hardening.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_conversations_project_group_has_group'
      AND conrelid = to_regclass('public.conversations')
  ) THEN
    ALTER TABLE public.conversations
      ADD CONSTRAINT chk_conversations_project_group_has_group
      CHECK (type <> 'PROJECT_GROUP' OR study_group_id IS NOT NULL);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_conversations_group_id_only_project_group'
      AND conrelid = to_regclass('public.conversations')
  ) THEN
    ALTER TABLE public.conversations
      ADD CONSTRAINT chk_conversations_group_id_only_project_group
      CHECK (study_group_id IS NULL OR type = 'PROJECT_GROUP');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_conversations_direct_key_only_direct'
      AND conrelid = to_regclass('public.conversations')
  ) THEN
    ALTER TABLE public.conversations
      ADD CONSTRAINT chk_conversations_direct_key_only_direct
      CHECK (direct_pair_key IS NULL OR type = 'DIRECT');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_conversations_direct_has_pair_key'
      AND conrelid = to_regclass('public.conversations')
  ) THEN
    ALTER TABLE public.conversations
      ADD CONSTRAINT chk_conversations_direct_has_pair_key
      CHECK (type <> 'DIRECT' OR direct_pair_key IS NOT NULL);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_conversations_direct_pair_key_canonical'
      AND conrelid = to_regclass('public.conversations')
  ) THEN
    ALTER TABLE public.conversations
      ADD CONSTRAINT chk_conversations_direct_pair_key_canonical
      CHECK (
        direct_pair_key IS NULL OR (
          direct_pair_key ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          AND split_part(direct_pair_key, ':', 1) < split_part(direct_pair_key, ':', 2)
        )
      );
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. IDENTITY COLUMN-LEVEL & FULL-SCHEMA PRIVILEGE HARDENING (41 PUBLIC TABLES)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  cols text;
  all_tables CONSTANT text[] := ARRAY[
    -- 7 Identity tables (closing legacy per-column privilege gap)
    'users', 'academic_profiles', 'student_verifications', 'user_skills',
    'identity_sessions', 'identity_spent_refresh', 'identity_rate_limits',
    -- Catalog & Karma/Moderation
    'faculties', 'courses', 'lecturers', 'privilege_tiers',
    'content_reports', 'moderation_actions', 'auto_mod_settings', 'karma_ledger', 'm5_admin_audit_logs',
    -- M2 Academic Community
    'posts', 'post_attachments', 'post_course_tags', 'comments', 'votes',
    'course_reviews', 'course_review_aggregates', 'course_follows', 'm2_answer_notice_claims',
    -- M3 Resource Hub
    'documents', 'document_votes', 'document_downloads',
    -- M4 Study Groups & Communication
    'study_groups', 'recruitment_slots', 'group_applications', 'group_members',
    'kanban_tasks', 'group_documents', 'conversations', 'conversation_participants',
    'messages', 'notifications',
    -- Retired historical Marketplace/Housing (retained read-only for history)
    'marketplace_items', 'marketplace_item_images', 'housing_listings'
  ];
  rw_service_tables CONSTANT text[] := ARRAY[
    'users', 'academic_profiles', 'student_verifications', 'user_skills',
    'identity_sessions', 'identity_spent_refresh', 'identity_rate_limits',
    'faculties', 'courses', 'lecturers', 'privilege_tiers',
    'content_reports', 'moderation_actions', 'auto_mod_settings', 'karma_ledger',
    'posts', 'post_attachments', 'post_course_tags', 'comments', 'votes',
    'course_reviews', 'course_review_aggregates', 'course_follows', 'm2_answer_notice_claims',
    'documents', 'document_votes', 'document_downloads',
    'study_groups', 'recruitment_slots', 'group_applications', 'group_members',
    'kanban_tasks', 'group_documents', 'conversations', 'conversation_participants',
    'messages', 'notifications'
  ];
BEGIN
  FOREACH t IN ARRAY all_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    SELECT string_agg(quote_ident(attname), ',') INTO cols
    FROM pg_attribute
    WHERE attrelid = format('public.%I', t)::regclass
      AND attnum > 0
      AND NOT attisdropped;
    IF cols IS NOT NULL THEN
      EXECUTE format('REVOKE ALL (%s) ON public.%I FROM PUBLIC, anon, authenticated', cols, t);
    END IF;
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
  END LOOP;

  FOREACH t IN ARRAY rw_service_tables LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', t);
  END LOOP;

  -- Preserve append-only audit immutability even for service_role.
  REVOKE ALL ON public.m5_admin_audit_logs FROM service_role;
  GRANT SELECT, INSERT ON public.m5_admin_audit_logs TO service_role;

  -- Enforce read-only history retention on retired Marketplace/Housing tables even for service_role.
  REVOKE ALL ON public.marketplace_items, public.marketplace_item_images, public.housing_listings FROM service_role;
  GRANT SELECT ON public.marketplace_items, public.marketplace_item_images, public.housing_listings TO service_role;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. STAFF SELF-MODERATION GOVERNANCE IN public.m2_moderate
--    - Staff cannot dismiss reports against their own content.
--    - Staff cannot restore their own moderated content.
--    - Audited violation removal remains permitted under existing Karma contract.
-- ----------------------------------------------------------------------------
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
    IF p_resolution = 'RESOLVED_DISMISSED' AND v.author_id = p_actor THEN
      PERFORM public.m2_fail(403, 'SELF_MODERATION_FORBIDDEN');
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
    IF v.author_id = p_actor THEN PERFORM public.m2_fail(403, 'SELF_MODERATION_FORBIDDEN'); END IF;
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

-- ----------------------------------------------------------------------------
-- 5. LOW SQL DEFENSE-IN-DEPTH HARDENING (BOUNDED PAGING & NULL-SAFE MESSAGE)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.campus_send_message(p_actor uuid,p_conversation uuid,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE c public.conversations%ROWTYPE; m public.messages%ROWTYPE;
BEGIN
  PERFORM public.m2_actor(p_actor);
  SELECT * INTO c FROM public.conversations WHERE id=p_conversation;
  IF c.type='PROJECT_GROUP' THEN
    IF c.study_group_id IS NULL THEN PERFORM public.m2_fail(403,'FORBIDDEN_CONVERSATION'); END IF;
    PERFORM 1 FROM public.study_groups WHERE id=c.study_group_id FOR UPDATE;
    IF NOT EXISTS(SELECT 1 FROM public.group_members WHERE group_id=c.study_group_id AND user_id=p_actor)
      THEN PERFORM public.m2_fail(403,'FORBIDDEN_CONVERSATION'); END IF;
  END IF;
  IF c.id IS NULL OR NOT EXISTS(SELECT 1 FROM public.conversation_participants
    WHERE conversation_id=c.id AND user_id=p_actor) THEN PERFORM public.m2_fail(403,'FORBIDDEN_CONVERSATION'); END IF;
  IF c.type='DIRECT' AND NOT EXISTS (SELECT 1 FROM public.conversation_participants p JOIN public.users u ON u.id=p.user_id
    WHERE p.conversation_id=c.id AND u.id<>p_actor AND u.is_verified_student AND u.status IN ('ACTIVE','WARNED'))
    THEN PERFORM public.m2_fail(403,'TARGET_USER_UNAVAILABLE'); END IF;
  INSERT INTO public.messages(conversation_id,sender_id,message_type,content,attachment_url,attachment_name)
    VALUES(c.id,p_actor,CASE WHEN p_input->>'fileUrl' IS NOT NULL THEN 'FILE'::public.chat_message_type ELSE 'TEXT' END,
      coalesce(p_input->>'content',''),p_input->>'fileUrl',p_input->>'fileName') RETURNING * INTO m;
  UPDATE public.conversations SET last_message_at=greatest(coalesce(last_message_at,m.created_at),m.created_at) WHERE id=c.id;
  RETURN to_jsonb(m) || jsonb_build_object('sender',(SELECT jsonb_build_object('id',p.user_id,
    'full_name',p.full_name,'avatar_url',p.avatar_url) FROM public.academic_profiles p WHERE p.user_id=p_actor));
END;
$$;

CREATE OR REPLACE FUNCTION public.campus_discover_groups(p_actor uuid,p_filter jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=pg_catalog,public AS $$
DECLARE course uuid := NULLIF(p_filter->>'courseId','')::uuid; requested_code text := p_filter->>'courseCode';
  p int := GREATEST(1, COALESCE((p_filter->>'page')::int, 1));
  l int := LEAST(50, GREATEST(1, COALESCE((p_filter->>'limit')::int, 20)));
  q text := lower(p_filter->>'search'); role_q text := lower(p_filter->>'roleName');
BEGIN
  IF requested_code IS NOT NULL THEN
    SELECT id INTO course FROM public.courses WHERE lower(btrim(courses.code))=lower(requested_code)
      AND (course IS NULL OR id=course);
    IF NOT FOUND THEN PERFORM public.m2_fail(404,'COURSE_NOT_FOUND'); END IF;
  END IF;
  RETURN (WITH filtered AS (
    SELECT g.* FROM public.study_groups g WHERE (course IS NULL OR g.course_id=course)
      AND (p_filter->>'targetGrade' IS NULL OR g.target_grade::text=p_filter->>'targetGrade')
      AND (p_filter->>'onlyRecruiting' IS NULL OR g.is_recruiting=(p_filter->>'onlyRecruiting')::boolean)
      AND (q IS NULL OR strpos(lower(g.name),q)>0 OR strpos(lower(coalesce(g.description,'')),q)>0)
      AND (role_q IS NULL OR EXISTS (SELECT 1 FROM public.recruitment_slots s WHERE s.group_id=g.id
        AND s.retired_at IS NULL AND strpos(lower(s.role_name),role_q)>0))
    ), paged AS (SELECT * FROM filtered ORDER BY created_at DESC,id DESC OFFSET ((p-1)::bigint*l) LIMIT l)
    SELECT jsonb_build_object('meta',jsonb_build_object('page',p,'limit',l,'total',(SELECT count(*) FROM filtered)),
      'items',coalesce(jsonb_agg(to_jsonb(g)||jsonb_build_object('group_name',g.name,'project_topic',g.description,
        'course',(SELECT jsonb_build_object('id',c.id,'code',c.code,'name',c.name) FROM public.courses c WHERE c.id=g.course_id),
        'leader',public.campus_public_user(g.leader_id),
        'slots',(SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.role_name,s.id),'[]')
          FROM public.recruitment_slots s WHERE s.group_id=g.id AND s.retired_at IS NULL),
        'members',CASE WHEN m.user_id IS NOT NULL THEN (SELECT coalesce(jsonb_agg(jsonb_build_object(
          'user_id',x.user_id,'member_role',x.member_role,'assigned_role',x.assigned_position)),'[]')
          FROM public.group_members x WHERE x.group_id=g.id) ELSE '[]'::jsonb END,
        'member_count',(SELECT count(*) FROM public.group_members x WHERE x.group_id=g.id),
        'is_member',m.user_id IS NOT NULL,'my_member_role',m.member_role,
        'my_application_status',(SELECT a.status FROM public.group_applications a
          WHERE a.group_id=g.id AND a.applicant_id=p_actor AND a.superseded_at IS NULL)) ORDER BY g.created_at DESC,g.id DESC),'[]'))
    FROM paged g LEFT JOIN public.group_members m ON m.group_id=g.id AND m.user_id=p_actor);
END;
$$;

CREATE OR REPLACE FUNCTION public.campus_resource_query(p_actor uuid,p_document uuid,p_filter jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=pg_catalog,public AS $$
DECLARE course uuid := NULLIF(p_filter->>'courseId','')::uuid; requested_code text := p_filter->>'courseCode';
  p int := GREATEST(1, COALESCE((p_filter->>'page')::int, 1));
  l int := LEAST(50, GREATEST(1, COALESCE((p_filter->>'limit')::int, 20)));
  q text := lower(p_filter->>'q'); doc public.documents%ROWTYPE;
BEGIN
  IF p_document IS NOT NULL THEN
    SELECT * INTO doc FROM public.documents WHERE id=p_document AND status='PUBLISHED';
    IF NOT FOUND THEN PERFORM public.m2_fail(404,'DOCUMENT_NOT_FOUND'); END IF;
    RETURN public.campus_resource_view(doc);
  END IF;
  IF p_actor IS NOT NULL THEN PERFORM public.m2_actor(p_actor); END IF;
  IF requested_code IS NOT NULL THEN
    SELECT id INTO course FROM public.courses WHERE lower(btrim(courses.code))=lower(requested_code)
      AND (course IS NULL OR id=course);
    IF NOT FOUND THEN PERFORM public.m2_fail(404,'COURSE_NOT_FOUND'); END IF;
  END IF;
  RETURN (WITH filtered AS (
    SELECT d AS row,d.id,d.created_at,CASE WHEN p_actor IS NULL THEN d.upvote_count ELSE 0 END AS rank
    FROM public.documents d WHERE
      ((p_actor IS NULL AND d.status='PUBLISHED') OR (d.uploader_id=p_actor AND d.status<>'DELETED'))
      AND (course IS NULL OR d.course_id=course)
      AND (NULLIF(p_filter->>'facultyId','') IS NULL OR d.faculty_id=(p_filter->>'facultyId')::uuid)
      AND (p_filter->>'semester' IS NULL OR d.semester=p_filter->>'semester')
      AND (p_filter->>'docType' IS NULL OR d.doc_type::text=p_filter->>'docType')
      AND (q IS NULL OR strpos(lower(d.title),q)>0 OR strpos(lower(coalesce(d.description,'')),q)>0
        OR strpos(lower(d.file_name),q)>0)
    ), paged AS (SELECT * FROM filtered ORDER BY rank DESC,created_at DESC,id DESC OFFSET ((p-1)::bigint*l) LIMIT l)
    SELECT jsonb_build_object('meta',jsonb_build_object('page',p,'limit',l,'total',(SELECT count(*) FROM filtered)),
      'items',coalesce(jsonb_agg(public.campus_resource_view(row) ORDER BY rank DESC,created_at DESC,id DESC),'[]'))
    FROM paged);
END;
$$;

CREATE OR REPLACE FUNCTION public.campus_notifications(p_actor uuid,p_page int,p_limit int,p_unread boolean)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=pg_catalog,public AS $$
DECLARE
  v_page int := GREATEST(1, COALESCE(p_page, 1));
  v_limit int := LEAST(50, GREATEST(1, COALESCE(p_limit, 20)));
  v_unread boolean := COALESCE(p_unread, false);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id=p_actor AND status IN ('ACTIVE','WARNED'))
    THEN PERFORM public.m2_fail(403,'CONTRIBUTION_FORBIDDEN'); END IF;
  RETURN (WITH inbox AS (
    SELECT * FROM public.notifications WHERE recipient_id=p_actor
  ), page AS (
    SELECT n.*, CASE
      WHEN n.actor_id IS NULL THEN false
      WHEN n.type='POST_REPLY' THEN n.actor_is_public
      WHEN n.type='ANSWER_ACCEPTED' THEN EXISTS (SELECT 1 FROM public.posts p
        WHERE p.author_id=n.actor_id AND NOT p.is_anonymous AND
          CASE WHEN n.reference_type='POST' AND n.reference_id IS NOT NULL THEN p.id=n.reference_id
            ELSE n.reference_url ~* ('^/feed/posts/'||p.id::text||'([/?#]|$)') END)
      ELSE true END AS show_actor
    FROM inbox n WHERE NOT v_unread OR NOT n.is_read ORDER BY created_at DESC,id DESC
      OFFSET ((v_page-1)::bigint*v_limit) LIMIT v_limit
  )
  SELECT jsonb_build_object('items',coalesce(jsonb_agg((to_jsonb(n)-'show_actor'-'actor_is_public')||
      jsonb_build_object('actor_id',CASE WHEN n.show_actor THEN n.actor_id END,'actor',
        CASE WHEN n.show_actor THEN public.campus_public_user(n.actor_id)-'user_id'-'is_verified_student' END)
      ORDER BY n.created_at DESC,n.id DESC),'[]'),
    'unreadCount',(SELECT count(*) FROM inbox WHERE NOT is_read),
    'total',(SELECT count(*) FROM inbox WHERE NOT v_unread OR NOT is_read))
  FROM page n);
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. FUNCTION EXECUTE HARDENING & FAIL-CLOSED EFFECTIVE PRIVILEGE ASSERTION
-- ----------------------------------------------------------------------------
DO $$
DECLARE f record;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS signature
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND (left(p.proname, 3) IN ('m1_', 'm2_', 'm5_')
        OR left(p.proname, 7) = 'campus_'
        OR p.proname = 'set_updated_at')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.signature);
  END LOOP;
END;
$$;

-- Fail closed if any table, column, inherited role, or RPC grant remains exposed.
DO $$
DECLARE
  exposed_tables text;
  exposed_funcs text;
  missing_service text;
  all_tables CONSTANT text[] := ARRAY[
    'users', 'academic_profiles', 'student_verifications', 'user_skills',
    'identity_sessions', 'identity_spent_refresh', 'identity_rate_limits',
    'faculties', 'courses', 'lecturers', 'privilege_tiers',
    'content_reports', 'moderation_actions', 'auto_mod_settings', 'karma_ledger', 'm5_admin_audit_logs',
    'posts', 'post_attachments', 'post_course_tags', 'comments', 'votes',
    'course_reviews', 'course_review_aggregates', 'course_follows', 'm2_answer_notice_claims',
    'documents', 'document_votes', 'document_downloads',
    'study_groups', 'recruitment_slots', 'group_applications', 'group_members',
    'kanban_tasks', 'group_documents', 'conversations', 'conversation_participants',
    'messages', 'notifications',
    'marketplace_items', 'marketplace_item_images', 'housing_listings'
  ];
BEGIN
  SELECT string_agg(c.relname, ', ' ORDER BY c.relname) INTO exposed_tables
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname = ANY(all_tables)
    AND (
      NOT c.relrowsecurity
      OR has_any_column_privilege('public', c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
      OR has_any_column_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
      OR has_any_column_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
      OR has_table_privilege('public', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      OR has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      OR has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
    );

  IF exposed_tables IS NOT NULL THEN
    RAISE EXCEPTION 'Privilege hardening failed: PUBLIC/anon/authenticated still retain effective table/column access or missing RLS on: %', exposed_tables;
  END IF;

  SELECT string_agg(p.oid::regprocedure::text, ', ' ORDER BY p.oid::regprocedure::text) INTO exposed_funcs
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND (left(p.proname, 3) IN ('m1_', 'm2_', 'm5_')
      OR left(p.proname, 7) = 'campus_'
      OR p.proname = 'set_updated_at')
    AND (
      has_function_privilege('public', p.oid, 'EXECUTE')
      OR has_function_privilege('anon', p.oid, 'EXECUTE')
      OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
      OR NOT has_function_privilege('service_role', p.oid, 'EXECUTE')
    );

  IF exposed_funcs IS NOT NULL THEN
    RAISE EXCEPTION 'RPC privilege hardening failed on functions: %', exposed_funcs;
  END IF;

  SELECT string_agg(c.relname, ', ' ORDER BY c.relname) INTO missing_service
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname = ANY(all_tables)
    AND NOT has_table_privilege('service_role', c.oid, 'SELECT');

  IF missing_service IS NOT NULL THEN
    RAISE EXCEPTION 'service_role lost required SELECT access on: %', missing_service;
  END IF;

  IF NOT has_table_privilege('service_role', 'public.m5_admin_audit_logs', 'INSERT')
     OR has_table_privilege('service_role', 'public.m5_admin_audit_logs', 'UPDATE')
     OR has_table_privilege('service_role', 'public.m5_admin_audit_logs', 'DELETE') THEN
    RAISE EXCEPTION 'Audit immutability grant invariant violated on public.m5_admin_audit_logs.';
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
COMMIT;
