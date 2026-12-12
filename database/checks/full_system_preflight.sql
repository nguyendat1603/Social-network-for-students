-- ============================================================================
-- READ-ONLY PREFLIGHT DIAGNOSTICS (Compatible with BOTH psql and Supabase SQL Editor)
-- Never modifies data. Aggregate counts and catalog metadata only (zero PII/IDs).
-- Safe to run on baseline 01..08, partially migrated, or fully migrated databases.
--
-- Note: Inspecting supabase_migrations.schema_migrations conditionally requires psql
-- (run database/checks/m1_supabase_preflight.sql via psql), or in Supabase SQL Editor
-- run separately:
--   SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version;
-- ============================================================================
BEGIN READ ONLY;
SET LOCAL statement_timeout = '15s';

-- 1. Environment, required extensions, Supabase roles, and role inheritance
SELECT current_database() AS database_name,
       current_user AS session_role,
       current_setting('server_version') AS postgres_version,
       current_setting('transaction_read_only') AS read_only;

SELECT req.extname,
       ext.extversion,
       ext.extnamespace::regnamespace::text AS extension_schema,
       (ext.extname IS NOT NULL) AS installed
FROM (VALUES ('pgcrypto'), ('pg_trgm')) AS req(extname)
LEFT JOIN pg_extension ext ON ext.extname = req.extname
ORDER BY req.extname;

SELECT r.rolname,
       r.rolbypassrls,
       COALESCE(
         (SELECT string_agg(m.rolname, ', ' ORDER BY m.rolname)
          FROM pg_auth_members am
          JOIN pg_roles m ON m.oid = am.roleid
          WHERE am.member = r.oid),
         '(none)'
       ) AS inherited_roles
FROM pg_roles r
WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
ORDER BY r.rolname;

-- 2. Migration progress markers & schema drift summary
SELECT
  EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'reference_url'
  ) AS has_notifications_reference_url,
  (to_regclass('public.identity_sessions') IS NOT NULL
    AND to_regclass('public.users_m1_email_normalized_uq') IS NOT NULL) AS has_m1_202612090900,
  (to_regclass('public.uq_document_course_sha256_active') IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'chk_recruitment_slots_filled_le_needed'
        AND conrelid = to_regclass('public.recruitment_slots')
    )) AS has_dev2_202612101100,
  (to_regclass('public.course_follows') IS NOT NULL
    AND to_regprocedure('public.m2_record_karma(uuid,uuid,text,integer,text,text)') IS NOT NULL) AS has_m2_202612111000,
  (to_regclass('public.m5_admin_audit_logs') IS NOT NULL
    AND to_regprocedure('public.m5_assert_active_catalog(uuid,uuid,uuid)') IS NOT NULL) AS has_m5_202612112300,
  (to_regclass('public.campus_current_application') IS NOT NULL
    AND to_regprocedure('public.campus_workspace(uuid,uuid,boolean)') IS NOT NULL) AS has_integration_202612120900,
  EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_conversations_project_group_has_group'
      AND conrelid = to_regclass('public.conversations')
  ) AS has_hardening_202612121200,
  (to_regclass('supabase_migrations.schema_migrations') IS NOT NULL) AS has_supabase_migration_ledger;

-- 3. Required constraints & unique indexes check (detects missing or renamed constraints)
SELECT req.object_kind,
       req.table_name,
       req.object_name,
       CASE req.object_kind
         WHEN 'constraint' THEN EXISTS (
           SELECT 1 FROM pg_constraint c
           WHERE c.conname = req.object_name
             AND c.conrelid = to_regclass('public.' || req.table_name)
         )
         WHEN 'index' THEN (to_regclass('public.' || req.object_name) IS NOT NULL)
       END AS present,
       req.expected_phase
FROM (VALUES
  ('constraint', 'group_applications', 'uq_group_applicant', 'baseline_pre_integration'),
  ('index',      'group_applications', 'campus_current_application', 'integration_202612120900'),
  ('constraint', 'karma_ledger', 'uq_karma_ledger_event', 'baseline'),
  ('constraint', 'content_reports', 'uq_content_reports_reporter_target', 'baseline'),
  ('constraint', 'course_reviews', 'uq_course_review_per_semester', 'baseline'),
  ('constraint', 'course_review_aggregates', 'uq_course_lecturer_aggregate', 'baseline'),
  ('constraint', 'votes', 'uq_user_target_vote', 'baseline'),
  ('constraint', 'user_skills', 'uq_user_skill', 'baseline'),
  ('constraint', 'academic_profiles', 'academic_profiles_student_code_key', 'baseline'),
  ('constraint', 'academic_profiles', 'academic_profiles_faculty_id_fkey', 'baseline'),
  ('constraint', 'documents', 'uq_document_course_sha256', 'baseline_pre_dev2'),
  ('index',      'documents', 'uq_document_course_sha256_active', 'dev2_202612101100'),
  ('constraint', 'recruitment_slots', 'chk_recruitment_slots_filled_le_needed', 'dev2_202612101100'),
  ('index',      'users', 'users_m1_email_normalized_uq', 'm1_202612090900'),
  ('index',      'comments', 'm2_one_accepted_comment', 'm2_202612111000'),
  ('index',      'faculties', 'm5_faculties_code_upper_uq', 'm5_202612112300'),
  ('index',      'courses', 'm5_courses_code_upper_uq', 'm5_202612112300'),
  ('index',      'lecturers', 'm5_lecturers_email_lower_uq', 'm5_202612112300'),
  ('index',      'group_members', 'campus_one_group_lead', 'integration_202612120900'),
  ('constraint', 'conversations', 'chk_conversations_project_group_has_group', 'hardening_202612121200'),
  ('constraint', 'conversations', 'chk_conversations_direct_has_pair_key', 'hardening_202612121200'),
  ('constraint', 'conversations', 'chk_conversations_direct_pair_key_canonical', 'hardening_202612121200')
) AS req(object_kind, table_name, object_name, expected_phase)
ORDER BY req.expected_phase, req.table_name, req.object_name;

-- 4. Blocking data integrity & collision checks (EVERY count MUST be 0 before rollout)
SELECT 'normalized_user_email' AS check_name, count(*)::bigint AS conflicts FROM
  (SELECT lower(btrim(email)) FROM public.users GROUP BY 1 HAVING count(*) > 1) x
UNION ALL SELECT 'normalized_faculty_code', count(*)::bigint FROM
  (SELECT lower(btrim(code)) FROM public.faculties GROUP BY 1 HAVING count(*) > 1) x
UNION ALL SELECT 'normalized_course_code', count(*)::bigint FROM
  (SELECT lower(btrim(code)) FROM public.courses GROUP BY 1 HAVING count(*) > 1) x
UNION ALL SELECT 'normalized_lecturer_email', count(*)::bigint FROM
  (SELECT lower(btrim(email)) FROM public.lecturers WHERE nullif(btrim(email), '') IS NOT NULL GROUP BY 1 HAVING count(*) > 1) x
UNION ALL SELECT 'resource_active_fingerprint', count(*)::bigint FROM
  (SELECT course_id, file_sha256 FROM public.documents WHERE status <> 'DELETED' GROUP BY 1, 2 HAVING count(*) > 1) x
UNION ALL SELECT 'overfilled_recruitment_slots', count(*)::bigint FROM public.recruitment_slots
  WHERE quantity_filled > quantity_needed
UNION ALL SELECT 'applications_with_cross_group_slot', count(*)::bigint FROM public.group_applications a
  JOIN public.recruitment_slots s ON a.slot_id = s.id WHERE a.group_id <> s.group_id
UNION ALL SELECT 'over_capacity_groups_including_lead', count(*)::bigint FROM public.study_groups g WHERE
  (SELECT count(*) FROM public.group_members m WHERE m.group_id = g.id AND m.user_id <> g.leader_id) + 1 > g.max_members
UNION ALL SELECT 'conflicting_group_conversation_type', count(*)::bigint FROM public.conversations
  WHERE study_group_id IS NOT NULL AND type <> 'PROJECT_GROUP'
UNION ALL SELECT 'orphaned_project_group_conversations', count(*)::bigint FROM public.conversations c
  WHERE c.type = 'PROJECT_GROUP'
    AND (c.study_group_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.study_groups g WHERE g.id = c.study_group_id))
UNION ALL SELECT 'orphaned_project_group_participants', count(*)::bigint FROM public.conversation_participants p
  JOIN public.conversations c ON c.id = p.conversation_id
  WHERE c.type = 'PROJECT_GROUP'
    AND (c.study_group_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.study_groups g WHERE g.id = c.study_group_id))
UNION ALL SELECT 'invalid_direct_key_on_non_direct', count(*)::bigint FROM public.conversations
  WHERE direct_pair_key IS NOT NULL AND type <> 'DIRECT'
UNION ALL SELECT 'invalid_direct_null_pair_key', count(*)::bigint FROM public.conversations
  WHERE type = 'DIRECT' AND direct_pair_key IS NULL
UNION ALL SELECT 'invalid_direct_malformed_or_self_pair_key', count(*)::bigint FROM public.conversations
  WHERE type = 'DIRECT' AND direct_pair_key IS NOT NULL AND (
    direct_pair_key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    OR split_part(direct_pair_key, ':', 1) >= split_part(direct_pair_key, ':', 2)
  )
UNION ALL SELECT 'invalid_direct_participant_mismatch', count(*)::bigint FROM public.conversations c
  WHERE c.type = 'DIRECT' AND (
    (SELECT count(*) FROM public.conversation_participants p WHERE p.conversation_id = c.id) <> 2
    OR (
      c.direct_pair_key IS NOT NULL AND (
        SELECT coalesce(string_agg(p.user_id::text, ':' ORDER BY p.user_id::text), '')
        FROM public.conversation_participants p WHERE p.conversation_id = c.id
      ) <> c.direct_pair_key
    )
  )
UNION ALL SELECT 'duplicate_direct_participant_pairs', count(*)::bigint FROM (
  SELECT pair_key FROM (
    SELECT c.id,
           string_agg(p.user_id::text, ':' ORDER BY p.user_id::text) AS pair_key,
           count(*) AS member_count
    FROM public.conversations c
    JOIN public.conversation_participants p ON p.conversation_id = c.id
    WHERE c.type = 'DIRECT'
    GROUP BY c.id
  ) d
  WHERE d.member_count = 2
  GROUP BY pair_key
  HAVING count(*) > 1
) dup;

-- 5. Historical reconciliation impact preview (informational counts; review before apply)
SELECT 'profiles_missing_to_backfill' AS impact_item, count(*)::bigint AS affected_rows
  FROM public.users u WHERE NOT EXISTS (SELECT 1 FROM public.academic_profiles p WHERE p.user_id = u.id)
UNION ALL SELECT 'auto_mod_settings_to_normalize', count(*)::bigint
  FROM public.auto_mod_settings WHERE threshold_count < 1 OR threshold_count > 50 OR action_to_take <> 'AUTO_HIDE'
UNION ALL SELECT 'group_leaders_missing_member_row', count(*)::bigint
  FROM public.study_groups g
  WHERE NOT EXISTS (SELECT 1 FROM public.group_members m WHERE m.group_id = g.id AND m.user_id = g.leader_id AND m.member_role = 'LEAD')
UNION ALL SELECT 'duplicate_group_lead_flags_to_demote', count(*)::bigint
  FROM public.group_members m JOIN public.study_groups g ON g.id = m.group_id
  WHERE m.user_id <> g.leader_id AND m.member_role = 'LEAD'
UNION ALL SELECT 'groups_missing_project_conversation', count(*)::bigint
  FROM public.study_groups g
  WHERE NOT EXISTS (SELECT 1 FROM public.conversations c WHERE c.study_group_id = g.id AND c.type = 'PROJECT_GROUP')
UNION ALL SELECT 'stale_valid_group_chat_participants_to_remove', count(*)::bigint
  FROM public.conversation_participants p
  JOIN public.conversations c ON c.id = p.conversation_id
  JOIN public.study_groups g ON g.id = c.study_group_id
  WHERE c.type = 'PROJECT_GROUP'
    AND NOT EXISTS (SELECT 1 FROM public.group_members m WHERE m.group_id = g.id AND m.user_id = p.user_id)
UNION ALL SELECT 'missing_valid_group_chat_participants_to_add', count(*)::bigint
  FROM public.group_members m
  JOIN public.conversations c ON c.study_group_id = m.group_id AND c.type = 'PROJECT_GROUP'
  WHERE NOT EXISTS (SELECT 1 FROM public.conversation_participants p WHERE p.conversation_id = c.id AND p.user_id = m.user_id)
UNION ALL SELECT 'moderation_actions_total_for_audit_backfill', count(*)::bigint
  FROM public.moderation_actions;

-- 6. Effective table, per-column, RLS, and RPC privileges across all public tables/functions
SELECT t.table_name,
       (c.oid IS NOT NULL) AS exists_in_db,
       COALESCE(c.relrowsecurity, false) AS rls_enabled,
       COALESCE(c.relforcerowsecurity, false) AS rls_forced,
       COALESCE((SELECT count(*)::int FROM pg_policies pol WHERE pol.schemaname = 'public' AND pol.tablename = t.table_name), 0) AS rls_policies,
       CASE WHEN c.oid IS NOT NULL THEN has_any_column_privilege('public', c.oid, 'SELECT,INSERT,UPDATE,REFERENCES') OR has_table_privilege('public', c.oid, 'DELETE,TRUNCATE,TRIGGER') ELSE false END AS public_any_priv,
       CASE WHEN c.oid IS NOT NULL THEN has_any_column_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,REFERENCES') OR has_table_privilege('anon', c.oid, 'DELETE,TRUNCATE,TRIGGER') ELSE false END AS anon_any_priv,
       CASE WHEN c.oid IS NOT NULL THEN has_any_column_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,REFERENCES') OR has_table_privilege('authenticated', c.oid, 'DELETE,TRUNCATE,TRIGGER') ELSE false END AS auth_any_priv,
       CASE WHEN c.oid IS NOT NULL THEN has_table_privilege('service_role', c.oid, 'SELECT') ELSE false END AS service_select
FROM unnest(ARRAY[
  'users','academic_profiles','student_verifications','user_skills',
  'identity_sessions','identity_spent_refresh','identity_rate_limits',
  'faculties','courses','lecturers','privilege_tiers',
  'posts','post_attachments','post_course_tags','comments','votes',
  'course_reviews','course_review_aggregates','course_follows','m2_answer_notice_claims',
  'documents','document_votes','document_downloads',
  'study_groups','recruitment_slots','group_applications','group_members','kanban_tasks','group_documents',
  'conversations','conversation_participants','messages','notifications',
  'content_reports','moderation_actions','auto_mod_settings','karma_ledger','m5_admin_audit_logs',
  'marketplace_items','marketplace_item_images','housing_listings'
]) AS t(table_name)
LEFT JOIN pg_class c ON c.oid = to_regclass('public.' || t.table_name)
ORDER BY t.table_name;

SELECT p.oid::regprocedure::text AS function_signature,
       p.prosecdef AS security_definer,
       has_function_privilege('public', p.oid, 'EXECUTE') AS public_exec,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec,
       has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_exec
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND (left(p.proname, 3) IN ('m1_', 'm2_', 'm5_')
    OR left(p.proname, 7) = 'campus_'
    OR p.proname = 'set_updated_at')
ORDER BY 1;

-- 7. Aggregate baseline row counts for before/after preservation comparison
SELECT 'users' AS entity, count(*)::bigint AS row_count FROM public.users
UNION ALL SELECT 'academic_profiles', count(*)::bigint FROM public.academic_profiles
UNION ALL SELECT 'faculties', count(*)::bigint FROM public.faculties
UNION ALL SELECT 'courses', count(*)::bigint FROM public.courses
UNION ALL SELECT 'lecturers', count(*)::bigint FROM public.lecturers
UNION ALL SELECT 'posts', count(*)::bigint FROM public.posts
UNION ALL SELECT 'comments', count(*)::bigint FROM public.comments
UNION ALL SELECT 'course_reviews', count(*)::bigint FROM public.course_reviews
UNION ALL SELECT 'documents', count(*)::bigint FROM public.documents
UNION ALL SELECT 'study_groups', count(*)::bigint FROM public.study_groups
UNION ALL SELECT 'group_members', count(*)::bigint FROM public.group_members
UNION ALL SELECT 'group_applications', count(*)::bigint FROM public.group_applications
UNION ALL SELECT 'conversations', count(*)::bigint FROM public.conversations
UNION ALL SELECT 'conversation_participants', count(*)::bigint FROM public.conversation_participants
UNION ALL SELECT 'messages', count(*)::bigint FROM public.messages
UNION ALL SELECT 'notifications', count(*)::bigint FROM public.notifications
UNION ALL SELECT 'content_reports', count(*)::bigint FROM public.content_reports
UNION ALL SELECT 'moderation_actions', count(*)::bigint FROM public.moderation_actions
UNION ALL SELECT 'karma_ledger', count(*)::bigint FROM public.karma_ledger
UNION ALL SELECT 'marketplace_items', count(*)::bigint FROM public.marketplace_items
UNION ALL SELECT 'housing_listings', count(*)::bigint FROM public.housing_listings;

COMMIT;
