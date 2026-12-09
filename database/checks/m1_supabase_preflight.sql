-- Read-only. Use only with the explicitly confirmed Campus Social development project.
-- psql -X -v ON_ERROR_STOP=1 -f database/checks/m1_supabase_preflight.sql
BEGIN READ ONLY;
SET LOCAL statement_timeout = '15s';

SELECT current_database() AS database, current_user AS role,
       current_setting('server_version') AS postgres_version;
SELECT extname, extversion, extnamespace::regnamespace AS extension_schema
FROM pg_extension WHERE extname IN ('pgcrypto','pg_trgm') ORDER BY extname;
SELECT rolname, rolbypassrls FROM pg_roles
WHERE rolname IN ('anon','authenticated','service_role') ORDER BY rolname;

SELECT c.relname, c.relkind, c.relrowsecurity, c.relforcerowsecurity,
       has_any_column_privilege('anon', c.oid, 'SELECT') AS anon_select,
       has_any_column_privilege('authenticated', c.oid, 'SELECT') AS authenticated_select,
       has_any_column_privilege('authenticated', c.oid, 'UPDATE') AS authenticated_update,
       has_table_privilege('service_role', c.oid, 'SELECT') AS service_read
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relname IN ('users','academic_profiles','student_verifications','user_skills',
 'faculties','courses','posts','comments','votes','course_reviews','identity_sessions','identity_spent_refresh','identity_rate_limits')
ORDER BY c.relname;

SELECT table_name,column_name,udt_name,is_nullable
FROM information_schema.columns WHERE table_schema='public' AND table_name IN
 ('users','academic_profiles','student_verifications','user_skills','identity_sessions','identity_spent_refresh','identity_rate_limits')
ORDER BY table_name,ordinal_position;

SELECT c.conrelid::regclass AS relation,c.conname,pg_get_constraintdef(c.oid) AS constraint_def
FROM pg_constraint c
WHERE c.conrelid IN (to_regclass('public.users'),to_regclass('public.academic_profiles'),
 to_regclass('public.student_verifications'),to_regclass('public.user_skills'),to_regclass('public.identity_sessions'),
 to_regclass('public.identity_spent_refresh'),to_regclass('public.identity_rate_limits'))
ORDER BY 1,2;
SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public'
AND (indexname LIKE 'm1_%' OR indexname LIKE 'identity_%' OR indexname='users_m1_email_normalized_uq')
ORDER BY 1,2;

SELECT p.oid::regprocedure AS signature, p.prosecdef AS security_definer,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
 has_function_privilege('service_role',p.oid,'EXECUTE') AS service_execute
FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND left(p.proname,3)='m1_'
ORDER BY 1;
SELECT tgname,tgenabled FROM pg_trigger
WHERE tgrelid=to_regclass('public.users') AND tgname='m1_revoke_on_restriction';

SELECT to_regclass('supabase_migrations.schema_migrations') IS NOT NULL AS has_history,
 EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='users' AND column_name='email')
   AS has_user_email \gset
\if :has_history
SELECT version FROM supabase_migrations.schema_migrations WHERE version='202612090900';
\endif
\if :has_user_email
SELECT count(*) AS normalized_email_collision_groups FROM
 (SELECT 1 FROM public.users GROUP BY lower(btrim(email)) HAVING count(*) > 1) AS duplicates;
\endif

-- Aggregate baseline for before/after preservation; no IDs, credentials or user data printed.
SELECT to_regclass('public.academic_profiles') IS NOT NULL AND to_regclass('public.users') IS NOT NULL
 AS has_profiles \gset
\if :has_profiles
SELECT (SELECT count(*) FROM public.users) AS accounts,
       (SELECT count(*) FROM public.academic_profiles) AS profiles,
       (SELECT count(*) FROM public.users u WHERE NOT EXISTS
          (SELECT 1 FROM public.academic_profiles p WHERE p.user_id=u.id)) AS profiles_to_backfill;
\endif
SELECT name, to_regclass('public.' || name) IS NOT NULL AS exists
FROM unnest(ARRAY['posts','comments','course_reviews','documents','study_groups','notifications',
                  'content_reports','moderation_actions','karma_ledger']) AS q(name)
ORDER BY name;
COMMIT;
