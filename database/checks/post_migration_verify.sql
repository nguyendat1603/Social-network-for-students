-- ============================================================================
-- READ-ONLY POST-MIGRATION VERIFICATION (Compatible with BOTH psql & Supabase SQL Editor)
-- Run after applying all 6 versioned migrations through 202612121200_release_hardening.sql.
-- Every failure counter below MUST equal 0. Aggregate counts only (zero PII/IDs).
-- ============================================================================
BEGIN READ ONLY;
SET LOCAL statement_timeout = '15s';

-- 1. Required schema objects, constraints, triggers, and RPCs (expected missing_count = 0)
WITH expected_objects AS (
  SELECT * FROM (VALUES
    ('table', 'users'), ('table', 'academic_profiles'), ('table', 'student_verifications'), ('table', 'user_skills'),
    ('table', 'identity_sessions'), ('table', 'identity_spent_refresh'), ('table', 'identity_rate_limits'),
    ('table', 'faculties'), ('table', 'courses'), ('table', 'lecturers'), ('table', 'privilege_tiers'),
    ('table', 'posts'), ('table', 'post_attachments'), ('table', 'post_course_tags'), ('table', 'comments'), ('table', 'votes'),
    ('table', 'course_reviews'), ('table', 'course_review_aggregates'), ('table', 'course_follows'), ('table', 'm2_answer_notice_claims'),
    ('table', 'documents'), ('table', 'document_votes'), ('table', 'document_downloads'),
    ('table', 'study_groups'), ('table', 'recruitment_slots'), ('table', 'group_applications'), ('table', 'group_members'),
    ('table', 'kanban_tasks'), ('table', 'group_documents'),
    ('table', 'conversations'), ('table', 'conversation_participants'), ('table', 'messages'), ('table', 'notifications'),
    ('table', 'content_reports'), ('table', 'moderation_actions'), ('table', 'auto_mod_settings'), ('table', 'karma_ledger'), ('table', 'm5_admin_audit_logs'),
    ('table', 'marketplace_items'), ('table', 'marketplace_item_images'), ('table', 'housing_listings'),
    ('index', 'users_m1_email_normalized_uq'),
    ('index', 'uq_document_course_sha256_active'),
    ('index', 'm2_one_accepted_comment'),
    ('index', 'm5_faculties_code_upper_uq'),
    ('index', 'm5_courses_code_upper_uq'),
    ('index', 'm5_lecturers_email_lower_uq'),
    ('index', 'campus_current_application'),
    ('index', 'campus_one_group_lead'),
    ('rpc', 'public.m1_live_session(uuid,uuid)'),
    ('rpc', 'public.m1_rotate_session(uuid,text,text)'),
    ('rpc', 'public.m2_moderate(uuid,text,uuid,text,text,text)'),
    ('rpc', 'public.m2_record_karma(uuid,uuid,text,integer,text,text)'),
    ('rpc', 'public.m5_assert_active_catalog(uuid,uuid,uuid)'),
    ('rpc', 'public.m5_moderation_queue(uuid,jsonb)'),
    ('rpc', 'public.m5_trace_anonymous_author(uuid,text,uuid,text)'),
    ('rpc', 'public.m5_sanction_user(uuid,uuid,text,text,integer)'),
    ('rpc', 'public.campus_document_vote(uuid,uuid,public.vote_type)'),
    ('rpc', 'public.campus_group_command(uuid,uuid,text,jsonb)'),
    ('rpc', 'public.campus_workspace(uuid,uuid,boolean)'),
    ('rpc', 'public.campus_send_message(uuid,uuid,jsonb)'),
    ('rpc', 'public.campus_notifications(uuid,integer,integer,boolean)')
  ) AS v(kind, name)
)
SELECT 'missing_required_objects' AS check_name,
       count(*) FILTER (WHERE NOT present)::bigint AS failure_count,
       coalesce(string_agg(name, ', ' ORDER BY name) FILTER (WHERE NOT present), '') AS details
FROM (
  SELECT kind, name,
         CASE kind
           WHEN 'table' THEN to_regclass('public.' || name) IS NOT NULL
           WHEN 'index' THEN to_regclass('public.' || name) IS NOT NULL
           WHEN 'rpc'   THEN to_regprocedure(name) IS NOT NULL
         END AS present
  FROM expected_objects
) q
UNION ALL
SELECT 'missing_required_constraints',
       count(*) FILTER (WHERE NOT present)::bigint,
       coalesce(string_agg(tbl || '.' || con, ', ' ORDER BY tbl, con) FILTER (WHERE NOT present), '')
FROM (
  SELECT tbl, con,
         EXISTS (
           SELECT 1 FROM pg_constraint c
           WHERE c.conname = con AND c.conrelid = to_regclass('public.' || tbl)
         ) AS present
  FROM (VALUES
    ('recruitment_slots', 'chk_recruitment_slots_filled_le_needed'),
    ('users', 'm5_suspended_until_status'),
    ('auto_mod_settings', 'm5_auto_mod_threshold_range'),
    ('auto_mod_settings', 'm5_auto_mod_action_allowed'),
    ('conversations', 'chk_conversations_project_group_has_group'),
    ('conversations', 'chk_conversations_group_id_only_project_group'),
    ('conversations', 'chk_conversations_direct_key_only_direct'),
    ('conversations', 'chk_conversations_direct_has_pair_key'),
    ('conversations', 'chk_conversations_direct_pair_key_canonical')
  ) AS req(tbl, con)
) c
UNION ALL
SELECT 'missing_rls_or_public_anon_auth_table_or_column_grants',
       count(*)::bigint,
       coalesce(string_agg(c.relname, ', ' ORDER BY c.relname), '')
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname = ANY(ARRAY[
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
  ])
  AND (
    NOT c.relrowsecurity
    OR has_any_column_privilege('public', c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
    OR has_any_column_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
    OR has_any_column_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
    OR has_table_privilege('public', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
    OR has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
    OR has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
  )
UNION ALL
SELECT 'exposed_rpc_execute_or_missing_service_execute',
       count(*)::bigint,
       coalesce(string_agg(p.oid::regprocedure::text, ', ' ORDER BY p.oid::regprocedure::text), '')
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
  )
UNION ALL
SELECT 'service_role_missing_required_access',
       count(*)::bigint,
       coalesce(string_agg(tbl, ', ' ORDER BY tbl), '')
FROM (
  SELECT unnest(ARRAY[
    'users','academic_profiles','student_verifications','user_skills',
    'identity_sessions','identity_spent_refresh','identity_rate_limits',
    'faculties','courses','lecturers','privilege_tiers',
    'posts','post_attachments','post_course_tags','comments','votes',
    'course_reviews','course_review_aggregates','course_follows','m2_answer_notice_claims',
    'documents','document_votes','document_downloads',
    'study_groups','recruitment_slots','group_applications','group_members','kanban_tasks','group_documents',
    'conversations','conversation_participants','messages','notifications',
    'content_reports','moderation_actions','auto_mod_settings','karma_ledger'
  ]) AS tbl
) s
WHERE NOT (
  has_table_privilege('service_role', 'public.' || s.tbl, 'SELECT')
  AND has_table_privilege('service_role', 'public.' || s.tbl, 'INSERT')
  AND has_table_privilege('service_role', 'public.' || s.tbl, 'UPDATE')
  AND has_table_privilege('service_role', 'public.' || s.tbl, 'DELETE')
)
UNION ALL
SELECT 'audit_log_immutability_grant_violation',
       CASE WHEN has_table_privilege('service_role', 'public.m5_admin_audit_logs', 'SELECT')
             AND has_table_privilege('service_role', 'public.m5_admin_audit_logs', 'INSERT')
             AND NOT has_table_privilege('service_role', 'public.m5_admin_audit_logs', 'UPDATE')
             AND NOT has_table_privilege('service_role', 'public.m5_admin_audit_logs', 'DELETE')
            THEN 0::bigint ELSE 1::bigint END,
       'm5_admin_audit_logs must allow SELECT+INSERT only for service_role'
UNION ALL
SELECT 'orphaned_project_group_conversations',
       count(*)::bigint,
       ''
FROM public.conversations c
WHERE c.type = 'PROJECT_GROUP'
  AND (c.study_group_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.study_groups g WHERE g.id = c.study_group_id))
UNION ALL
SELECT 'invalid_direct_conversations',
       count(*)::bigint,
       ''
FROM public.conversations c
WHERE (c.type = 'DIRECT' AND (
         c.direct_pair_key IS NULL
         OR c.direct_pair_key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         OR split_part(c.direct_pair_key, ':', 1) >= split_part(c.direct_pair_key, ':', 2)
         OR (SELECT count(*) FROM public.conversation_participants p WHERE p.conversation_id = c.id) <> 2
         OR (SELECT coalesce(string_agg(p.user_id::text, ':' ORDER BY p.user_id::text), '')
             FROM public.conversation_participants p WHERE p.conversation_id = c.id) <> c.direct_pair_key
       ))
   OR (c.type <> 'DIRECT' AND c.direct_pair_key IS NOT NULL)
UNION ALL
SELECT 'retired_tables_writable_by_service_role',
       count(*)::bigint,
       coalesce(string_agg(tbl, ', ' ORDER BY tbl), '')
FROM (
  SELECT unnest(ARRAY['marketplace_items','marketplace_item_images','housing_listings']) AS tbl
) r
WHERE NOT has_table_privilege('service_role', 'public.' || r.tbl, 'SELECT')
   OR has_table_privilege('service_role', 'public.' || r.tbl, 'INSERT,UPDATE,DELETE,TRUNCATE')
UNION ALL
SELECT 'overfilled_slots_or_over_capacity_groups',
       (SELECT count(*) FROM public.recruitment_slots WHERE quantity_filled > quantity_needed)
       + (SELECT count(*) FROM public.study_groups g
          WHERE (SELECT count(*) FROM public.group_members m WHERE m.group_id = g.id AND m.user_id <> g.leader_id) + 1 > g.max_members),
       '';

-- 2. Post-migration aggregate row counts (compare against preflight baseline)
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
UNION ALL SELECT 'm5_admin_audit_logs', count(*)::bigint FROM public.m5_admin_audit_logs
UNION ALL SELECT 'karma_ledger', count(*)::bigint FROM public.karma_ledger
UNION ALL SELECT 'marketplace_items', count(*)::bigint FROM public.marketplace_items
UNION ALL SELECT 'housing_listings', count(*)::bigint FROM public.housing_listings;

COMMIT;
