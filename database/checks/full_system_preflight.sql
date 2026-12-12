-- Read-only, count-only checks. Read after inventorying the baseline tables.
BEGIN READ ONLY;

SELECT 'normalized_user_email' AS check_name, count(*) AS conflicts FROM
  (SELECT lower(btrim(email)) FROM public.users GROUP BY 1 HAVING count(*)>1) x
UNION ALL SELECT 'normalized_faculty_code', count(*) FROM
  (SELECT lower(btrim(code)) FROM public.faculties GROUP BY 1 HAVING count(*)>1) x
UNION ALL SELECT 'normalized_course_code', count(*) FROM
  (SELECT lower(btrim(code)) FROM public.courses GROUP BY 1 HAVING count(*)>1) x
UNION ALL SELECT 'normalized_lecturer_email', count(*) FROM
  (SELECT lower(btrim(email)) FROM public.lecturers WHERE nullif(btrim(email),'') IS NOT NULL GROUP BY 1 HAVING count(*)>1) x
UNION ALL SELECT 'resource_active_fingerprint', count(*) FROM
  (SELECT course_id,file_sha256 FROM public.documents WHERE status<>'DELETED' GROUP BY 1,2 HAVING count(*)>1) x
UNION ALL SELECT 'overfilled_recruitment_slots', count(*) FROM public.recruitment_slots WHERE quantity_filled>quantity_needed
UNION ALL SELECT 'applications_with_cross_group_slot', count(*) FROM public.group_applications a
  JOIN public.recruitment_slots s ON a.slot_id=s.id WHERE a.group_id<>s.group_id
UNION ALL SELECT 'over_capacity_groups_including_lead', count(*) FROM public.study_groups g WHERE
  (SELECT count(*) FROM public.group_members m WHERE m.group_id=g.id AND m.user_id<>g.leader_id)+1>g.max_members
UNION ALL SELECT 'conflicting_group_conversation_type', count(*) FROM public.conversations
  WHERE study_group_id IS NOT NULL AND type<>'PROJECT_GROUP';

SELECT EXISTS (SELECT FROM information_schema.columns WHERE table_schema='public'
  AND table_name='notifications' AND column_name='reference_url') AS has_reference_url,
  to_regclass('public.identity_sessions') IS NOT NULL AS has_m1,
  to_regclass('public.course_follows') IS NOT NULL AS has_m2,
  to_regclass('public.uq_document_course_sha256_active') IS NOT NULL AS has_dev2_index,
  to_regclass('public.m5_admin_audit_logs') IS NOT NULL AS has_m5,
  to_regprocedure('public.campus_workspace(uuid,uuid,boolean)') IS NOT NULL AS has_integration;

COMMIT;
