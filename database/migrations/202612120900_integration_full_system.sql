-- ============================================================================
-- FULL-SYSTEM INTEGRATION MIGRATION (M3/M4 transactional RPCs & reconciliation)
-- Apply once after baseline 01..08, 202612090900 (M1), 202612101100 (Dev 2),
-- 202612111000 (M2), and 202612112300 (M5), followed by 202612121200 (hardening).
--
-- EXPLICIT SAFETY AMENDMENT (post-candidate 58bafcaeb8f8b7e6325e091ade221ac1ed387b9a):
-- 1. Enforces required M1, Dev 2 (202612101100), M2, M5, and baseline schema
--    prerequisites before executing any DDL or data reconciliation.
-- 2. Fails safely before reconciliation if orphaned PROJECT_GROUP conversations
--    (null or missing study_group_id) or invalid direct-pair mappings exist,
--    and scopes participant cleanup strictly to valid linked group conversations
--    so historical conversation_participants are never silently deleted.
-- Environments where pre-amendment 58bafca was already applied MUST NOT rerun
-- this file; apply 202612121200_release_hardening.sql instead.
-- ============================================================================
BEGIN;

-- Prerequisite enforcement: refuse duplicate, partial, or out-of-order application.
DO $$
DECLARE missing text[] := ARRAY[]::text[];
BEGIN
  IF to_regclass('public.campus_current_application') IS NOT NULL
     OR to_regprocedure('public.campus_workspace(uuid,uuid,boolean)') IS NOT NULL THEN
    RAISE EXCEPTION 'Integration migration 202612120900_integration_full_system.sql is already applied; do not rerun it. Apply 202612121200_release_hardening.sql instead.';
  END IF;
  IF to_regclass('public.identity_sessions') IS NULL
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
     OR to_regprocedure('public.m2_actor(uuid,boolean)') IS NULL
     OR to_regprocedure('public.m2_record_karma(uuid,uuid,text,integer,text,text)') IS NULL THEN
    missing := array_append(missing, 'M2 (202612111000_dev1_m2_community.sql)');
  END IF;
  IF to_regclass('public.m5_admin_audit_logs') IS NULL
     OR to_regprocedure('public.m5_assert_active_catalog(uuid,uuid,uuid)') IS NULL THEN
    missing := array_append(missing, 'M5 (202612112300_dev1_m5_administration.sql)');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_group_applicant'
      AND conrelid = to_regclass('public.group_applications')
  ) THEN
    missing := array_append(missing, 'baseline constraint uq_group_applicant on public.group_applications');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_karma_ledger_event'
      AND conrelid = to_regclass('public.karma_ledger')
  ) THEN
    missing := array_append(missing, 'baseline constraint uq_karma_ledger_event on public.karma_ledger');
  END IF;
  IF array_length(missing, 1) IS NOT NULL THEN
    RAISE EXCEPTION 'Missing integration prerequisites: %. Run database/checks/full_system_preflight.sql and apply missing migrations in exact order.',
      array_to_string(missing, ', ');
  END IF;
END;
$$;

-- Historical consistency safety guard BEFORE any DDL or participant reconciliation.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.type = 'PROJECT_GROUP'
      AND (c.study_group_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.study_groups g WHERE g.id = c.study_group_id))
  ) THEN
    RAISE EXCEPTION 'Orphaned PROJECT_GROUP conversations detected (null or missing study_group_id). Reconcile manually before applying integration migration so historical conversation_participants are preserved; run database/checks/full_system_preflight.sql.';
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
    )
    OR EXISTS (SELECT 1 FROM public.recruitment_slots WHERE quantity_filled > quantity_needed)
    OR EXISTS (SELECT 1 FROM public.study_groups g WHERE
      (SELECT count(*) FROM public.group_members m WHERE m.group_id = g.id AND m.user_id <> g.leader_id) + 1 > g.max_members)
    OR EXISTS (SELECT 1 FROM public.group_applications a JOIN public.recruitment_slots s ON s.id = a.slot_id
      WHERE s.group_id <> a.group_id) THEN
    RAISE EXCEPTION 'Legacy group or conversation data needs operator reconciliation before integration; run database/checks/full_system_preflight.sql.';
  END IF;
END;
$$;

ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS reference_url text;
-- Old POST_REPLY records lack a reliable link to the specific comment/replier.
ALTER TABLE public.notifications ADD COLUMN actor_is_public boolean NOT NULL DEFAULT false;
ALTER TABLE public.recruitment_slots ADD COLUMN retired_at timestamptz;
ALTER TABLE public.group_applications ADD COLUMN superseded_at timestamptz;
ALTER TABLE public.group_applications DROP CONSTRAINT uq_group_applicant;
CREATE UNIQUE INDEX campus_current_application ON public.group_applications(group_id,applicant_id)
  WHERE superseded_at IS NULL;

-- Table REVOKE alone does not remove legacy per-column grants.
DO $$
DECLARE t text; cols text;
BEGIN
  FOREACH t IN ARRAY ARRAY['documents','document_votes','document_downloads','study_groups',
    'recruitment_slots','group_applications','group_members','kanban_tasks','group_documents',
    'conversations','conversation_participants','messages','notifications','faculties','courses','lecturers',
    'marketplace_items','marketplace_item_images','housing_listings']
  LOOP
    SELECT string_agg(quote_ident(attname), ',') INTO cols FROM pg_attribute
      WHERE attrelid = format('public.%I', t)::regclass AND attnum > 0 AND NOT attisdropped;
    EXECUTE format('REVOKE ALL (%s) ON public.%I FROM PUBLIC, anon, authenticated', cols, t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO service_role', t);
  END LOOP;
END;
$$;

-- Repair derived group access from the authoritative group leader/members. Messages
-- and application rows are never deleted by this migration.
INSERT INTO public.group_members(group_id,user_id,member_role,assigned_position)
SELECT id,leader_id,'LEAD','Team Leader' FROM public.study_groups
ON CONFLICT (group_id,user_id) DO UPDATE SET member_role='LEAD';
UPDATE public.group_members m SET member_role='MEMBER'
FROM public.study_groups g WHERE g.id=m.group_id AND m.user_id<>g.leader_id AND m.member_role='LEAD';
CREATE UNIQUE INDEX campus_one_group_lead ON public.group_members(group_id) WHERE member_role='LEAD';

INSERT INTO public.conversations(type,study_group_id,title)
SELECT 'PROJECT_GROUP',id,'Nhóm đồ án: ' || name FROM public.study_groups
ON CONFLICT (study_group_id) DO NOTHING;
DELETE FROM public.conversation_participants p USING public.conversations c
WHERE p.conversation_id=c.id AND c.type='PROJECT_GROUP'
  AND c.study_group_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM public.study_groups g WHERE g.id=c.study_group_id)
  AND NOT EXISTS (SELECT 1 FROM public.group_members m WHERE m.group_id=c.study_group_id AND m.user_id=p.user_id);
INSERT INTO public.conversation_participants(conversation_id,user_id)
SELECT c.id,m.user_id FROM public.group_members m JOIN public.conversations c
ON c.study_group_id=m.group_id AND c.type='PROJECT_GROUP' ON CONFLICT DO NOTHING;

-- Reuse M5's catalog contract under row locks to serialize against archival.
CREATE FUNCTION public.campus_active_link() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE faculty uuid;
BEGIN
  IF TG_OP='UPDATE' THEN
    IF NEW.course_id=OLD.course_id AND
      (TG_TABLE_NAME<>'documents' OR (to_jsonb(NEW)->>'faculty_id')=(to_jsonb(OLD)->>'faculty_id')) THEN
      RETURN NEW;
    END IF;
  END IF;
  SELECT faculty_id INTO faculty FROM public.courses WHERE id=NEW.course_id;
  IF TG_TABLE_NAME='documents' THEN faculty := NEW.faculty_id; END IF;
  PERFORM 1 FROM public.faculties WHERE id=faculty FOR SHARE;
  PERFORM 1 FROM public.courses WHERE id=NEW.course_id FOR SHARE;
  PERFORM public.m5_assert_active_catalog(faculty, NEW.course_id);
  RETURN NEW;
END;
$$;
CREATE TRIGGER campus_document_active_catalog BEFORE INSERT OR UPDATE OF faculty_id,course_id ON public.documents
FOR EACH ROW EXECUTE FUNCTION public.campus_active_link();
CREATE TRIGGER campus_group_active_catalog BEFORE INSERT OR UPDATE OF course_id ON public.study_groups
FOR EACH ROW EXECUTE FUNCTION public.campus_active_link();

CREATE FUNCTION public.campus_document_vote(p_actor uuid,p_document uuid,p_vote public.vote_type)
RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE d public.documents%ROWTYPE; previous public.vote_type; current_vote public.vote_type := p_vote;
BEGIN
  PERFORM public.m2_actor(p_actor);
  IF p_vote IS NULL OR p_vote NOT IN ('UPVOTE','DOWNVOTE') THEN
    PERFORM public.m2_fail(400,'VALIDATION_ERROR');
  END IF;
  SELECT * INTO d FROM public.documents WHERE id=p_document AND status='PUBLISHED' FOR UPDATE;
  IF NOT FOUND THEN PERFORM public.m2_fail(404,'DOCUMENT_NOT_FOUND'); END IF;
  IF d.uploader_id=p_actor THEN PERFORM public.m2_fail(403,'SELF_VOTE_FORBIDDEN'); END IF;
  SELECT vote_type INTO previous FROM public.document_votes WHERE document_id=p_document AND user_id=p_actor;
  IF previous=p_vote THEN
    DELETE FROM public.document_votes WHERE document_id=p_document AND user_id=p_actor;
    current_vote := NULL;
  ELSE
    INSERT INTO public.document_votes(document_id,user_id,vote_type) VALUES(p_document,p_actor,p_vote)
      ON CONFLICT (document_id,user_id) DO UPDATE SET vote_type=EXCLUDED.vote_type;
  END IF;
  UPDATE public.documents SET (upvote_count,downvote_count)=(
    SELECT count(*) FILTER (WHERE vote_type='UPVOTE'),count(*) FILTER (WHERE vote_type='DOWNVOTE')
    FROM public.document_votes WHERE document_id=p_document)
    WHERE id=p_document RETURNING * INTO d;
  IF current_vote='UPVOTE' THEN
    PERFORM public.m2_record_karma(d.uploader_id,p_actor,'DOCUMENT_UPVOTED',5,'DOCUMENT',p_document::text);
  END IF;
  RETURN jsonb_build_object('documentId',p_document,'currentVote',current_vote,
    'upvote_count',d.upvote_count,'downvote_count',d.downvote_count);
END;
$$;

CREATE FUNCTION public.campus_document_download(p_actor uuid,p_document uuid)
RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE d public.documents%ROWTYPE;
BEGIN
  PERFORM public.m2_actor(p_actor);
  SELECT * INTO d FROM public.documents
    WHERE id=p_document AND status='PUBLISHED' FOR UPDATE;
  IF NOT FOUND THEN PERFORM public.m2_fail(404,'DOCUMENT_NOT_FOUND'); END IF;
  IF d.file_url !~* '^https?://[^[:space:]/?#]+'
    THEN PERFORM public.m2_fail(400,'INVALID_RESOURCE_URL'); END IF;
  IF d.uploader_id<>p_actor AND NOT EXISTS
    (SELECT FROM public.document_downloads WHERE document_id=p_document AND user_id=p_actor) THEN
    INSERT INTO public.document_downloads(document_id,user_id) VALUES(p_document,p_actor);
    UPDATE public.documents SET download_count=download_count+1 WHERE id=p_document RETURNING * INTO d;
  END IF;
  RETURN jsonb_build_object('documentId',d.id,'title',d.title,'fileName',d.file_name,
    'downloadUrl',d.file_url,'previewUrl',d.preview_url,'downloadCount',d.download_count,'isExternalHost',true);
END;
$$;

CREATE FUNCTION public.campus_group_command(p_actor uuid,p_group uuid,p_action text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE g public.study_groups%ROWTYPE; m public.group_members%ROWTYPE; s public.recruitment_slots%ROWTYPE;
  a public.group_applications%ROWTYPE; task public.kanban_tasks%ROWTYPE; doc public.group_documents%ROWTYPE;
  n int; capacity int; target uuid; chat uuid; flag boolean; old_status public.kanban_task_status;
BEGIN
  PERFORM public.m2_actor(p_actor);
  IF p_action='create' THEN
    capacity := (p_input->>'maxMembers')::int;
    IF COALESCE((SELECT sum((j->>'quantityNeeded')::int) FROM jsonb_array_elements(p_input->'slots') j),0)
      NOT BETWEEN 1 AND capacity-1 THEN PERFORM public.m2_fail(400,'INVALID_SLOTS'); END IF;
    INSERT INTO public.study_groups(course_id,semester,name,description,target_grade,max_members,leader_id)
    VALUES ((p_input->>'courseId')::uuid,p_input->>'semester',p_input->>'groupName',p_input->>'projectTopic',
      (p_input->>'targetGrade')::public.target_grade_goal,capacity,p_actor) RETURNING * INTO g;
    INSERT INTO public.group_members(group_id,user_id,member_role,assigned_position)
      VALUES(g.id,p_actor,'LEAD','Team Leader');
    INSERT INTO public.conversations(type,study_group_id,title) VALUES ('PROJECT_GROUP',g.id,'Nhóm đồ án: '||g.name)
      RETURNING id INTO chat;
    INSERT INTO public.conversation_participants(conversation_id,user_id) VALUES(chat,p_actor);
    INSERT INTO public.recruitment_slots(group_id,role_name,required_skills,quantity_needed)
      SELECT g.id,j->>'roleName',ARRAY(SELECT jsonb_array_elements_text(j->'requiredSkills')),
        (j->>'quantityNeeded')::int FROM jsonb_array_elements(p_input->'slots') j;
    RETURN to_jsonb(g);
  END IF;

  -- All group writers (including chat writes) take this row first.
  SELECT * INTO g FROM public.study_groups WHERE id=p_group FOR UPDATE;
  IF NOT FOUND THEN PERFORM public.m2_fail(404,'STUDY_GROUP_NOT_FOUND'); END IF;
  SELECT * INTO m FROM public.group_members WHERE group_id=p_group AND user_id=p_actor;
  IF p_action<>'apply' AND m.user_id IS NULL THEN PERFORM public.m2_fail(403,'FORBIDDEN_WORKSPACE'); END IF;
  IF p_action IN ('update','review','remove','transfer') AND
    (m.member_role<>'LEAD' OR g.leader_id<>p_actor) THEN PERFORM public.m2_fail(403,'FORBIDDEN_NOT_LEAD'); END IF;
  SELECT id INTO chat FROM public.conversations WHERE study_group_id=p_group AND type='PROJECT_GROUP';
  IF chat IS NULL THEN PERFORM public.m2_fail(500,'DB_ERROR'); END IF;
  SELECT count(*) INTO n FROM public.group_members WHERE group_id=p_group;

  CASE p_action
  WHEN 'update' THEN
    capacity := coalesce((p_input->>'maxMembers')::int,g.max_members);
    IF capacity<n THEN PERFORM public.m2_fail(400,'MAX_MEMBERS_BELOW_CURRENT'); END IF;
    IF p_input ? 'slots' THEN
      -- Preserve all application links and occupied/pending positions.
      UPDATE public.recruitment_slots SET retired_at=now() WHERE group_id=p_group AND retired_at IS NULL
        AND quantity_filled=0 AND NOT EXISTS (SELECT FROM public.group_applications
          WHERE slot_id=recruitment_slots.id AND status='PENDING');
      INSERT INTO public.recruitment_slots(group_id,role_name,required_skills,quantity_needed)
        SELECT g.id,j->>'roleName',ARRAY(SELECT jsonb_array_elements_text(j->'requiredSkills')),
          (j->>'quantityNeeded')::int FROM jsonb_array_elements(p_input->'slots') j;
    END IF;
    IF (p_input ? 'slots' OR capacity<>g.max_members) AND
      (SELECT coalesce(sum(quantity_needed),0) FROM public.recruitment_slots
        WHERE group_id=p_group AND retired_at IS NULL)>capacity-1 THEN
      PERFORM public.m2_fail(400,'INVALID_SLOTS');
    END IF;
    flag := (p_input->>'isRecruiting')::boolean;
    IF flag AND (n>=capacity OR NOT EXISTS (SELECT FROM public.recruitment_slots
      WHERE group_id=p_group AND retired_at IS NULL AND quantity_filled<quantity_needed)) THEN
      PERFORM public.m2_fail(400,'GROUP_FULL');
    END IF;
    UPDATE public.study_groups SET name=coalesce(p_input->>'groupName',name),
      description=CASE WHEN p_input ? 'projectTopic' THEN p_input->>'projectTopic' ELSE description END,
      target_grade=coalesce((p_input->>'targetGrade')::public.target_grade_goal,target_grade),max_members=capacity,
      is_recruiting=coalesce(flag,is_recruiting) AND n<capacity WHERE id=p_group RETURNING * INTO g;
    UPDATE public.conversations SET title='Nhóm đồ án: '||g.name WHERE id=chat;
    RETURN to_jsonb(g);
  WHEN 'apply' THEN
    IF m.user_id IS NOT NULL THEN PERFORM public.m2_fail(409,'ALREADY_MEMBER'); END IF;
    IF NOT g.is_recruiting OR n>=g.max_members THEN PERFORM public.m2_fail(409,'GROUP_CLOSED'); END IF;
    SELECT * INTO s FROM public.recruitment_slots WHERE id=(p_input->>'slotId')::uuid AND group_id=p_group AND retired_at IS NULL;
    IF NOT FOUND THEN PERFORM public.m2_fail(404,'SLOT_NOT_FOUND'); END IF;
    IF s.quantity_filled>=s.quantity_needed THEN PERFORM public.m2_fail(409,'SLOT_FULL'); END IF;
    IF EXISTS (SELECT FROM public.group_applications WHERE group_id=p_group AND applicant_id=p_actor
      AND superseded_at IS NULL AND status='PENDING') THEN PERFORM public.m2_fail(409,'ALREADY_APPLIED'); END IF;
    UPDATE public.group_applications SET superseded_at=now()
      WHERE group_id=p_group AND applicant_id=p_actor AND superseded_at IS NULL;
    INSERT INTO public.group_applications(group_id,slot_id,applicant_id,cover_note,portfolio_url)
      VALUES (p_group,s.id,p_actor,p_input->>'coverLetter',p_input->>'portfolioUrl') RETURNING * INTO a;
    RETURN jsonb_build_object('application',to_jsonb(a),'leaderId',g.leader_id,'groupName',g.name,'roleName',s.role_name);
  WHEN 'review' THEN
    SELECT * INTO a FROM public.group_applications WHERE group_id=p_group AND id=(p_input->>'applicationId')::uuid;
    IF NOT FOUND THEN PERFORM public.m2_fail(404,'APPLICATION_NOT_FOUND'); END IF;
    IF a.status<>'PENDING' OR a.superseded_at IS NOT NULL THEN PERFORM public.m2_fail(409,'ALREADY_REVIEWED'); END IF;
    IF p_input->>'status'='APPROVED' THEN
      SELECT * INTO s FROM public.recruitment_slots WHERE id=a.slot_id AND group_id=p_group AND retired_at IS NULL;
      IF NOT FOUND THEN PERFORM public.m2_fail(404,'SLOT_NOT_FOUND'); END IF;
      IF s.quantity_filled>=s.quantity_needed THEN PERFORM public.m2_fail(409,'SLOT_FULL'); END IF;
      IF n>=g.max_members THEN PERFORM public.m2_fail(409,'GROUP_FULL'); END IF;
      PERFORM public.m2_actor(a.applicant_id);
      INSERT INTO public.group_members(group_id,user_id,assigned_position)
        VALUES(p_group,a.applicant_id,s.role_name) ON CONFLICT DO NOTHING;
      IF NOT FOUND THEN PERFORM public.m2_fail(409,'ALREADY_MEMBER'); END IF;
      UPDATE public.recruitment_slots SET quantity_filled=quantity_filled+1 WHERE id=s.id;
      INSERT INTO public.conversation_participants(conversation_id,user_id) VALUES(chat,a.applicant_id)
        ON CONFLICT DO NOTHING;
      INSERT INTO public.messages(conversation_id,sender_id,message_type,content)
        VALUES(chat,p_actor,'SYSTEM','Một thành viên mới đã tham gia nhóm.');
      UPDATE public.conversations SET last_message_at=clock_timestamp() WHERE id=chat;
      IF n+1>=g.max_members OR NOT EXISTS (SELECT FROM public.recruitment_slots
        WHERE group_id=p_group AND retired_at IS NULL AND quantity_filled<quantity_needed) THEN
        UPDATE public.study_groups SET is_recruiting=false WHERE id=p_group;
      END IF;
    ELSIF p_input->>'status' IS DISTINCT FROM 'REJECTED' THEN
      PERFORM public.m2_fail(400,'VALIDATION_ERROR');
    END IF;
    UPDATE public.group_applications SET status=(p_input->>'status')::public.application_status,reviewed_at=now()
      WHERE id=a.id RETURNING * INTO a;
    RETURN jsonb_build_object('application',to_jsonb(a),'groupName',g.name,'roleName',s.role_name);
  WHEN 'leave','remove','transfer' THEN
    target := CASE WHEN p_action='leave' THEN p_actor ELSE (p_input->>'targetUserId')::uuid END;
    IF p_action='leave' AND target=g.leader_id THEN PERFORM public.m2_fail(400,'LEAD_TRANSFER_REQUIRED'); END IF;
    IF p_action<>'leave' AND target=p_actor THEN PERFORM public.m2_fail(400,'INVALID_MEMBER_TARGET'); END IF;
    IF NOT EXISTS (SELECT FROM public.group_members WHERE group_id=p_group AND user_id=target) THEN
      PERFORM public.m2_fail(404,'MEMBER_NOT_FOUND');
    END IF;
    IF p_action='transfer' THEN
      PERFORM public.m2_actor(target);
      UPDATE public.group_members SET member_role='MEMBER' WHERE group_id=p_group AND user_id=p_actor;
      UPDATE public.group_members SET member_role='LEAD' WHERE group_id=p_group AND user_id=target;
      UPDATE public.study_groups SET leader_id=target WHERE id=p_group;
      RETURN jsonb_build_object('transferred',true,'groupId',p_group,'previousLeaderId',p_actor,'newLeaderId',target);
    END IF;
    UPDATE public.recruitment_slots SET quantity_filled=greatest(quantity_filled-1,0)
      WHERE group_id=p_group AND id=(SELECT slot_id FROM public.group_applications
        WHERE group_id=p_group AND applicant_id=target AND status='APPROVED' AND superseded_at IS NULL);
    DELETE FROM public.group_members WHERE group_id=p_group AND user_id=target;
    DELETE FROM public.conversation_participants WHERE conversation_id=chat AND user_id=target;
    UPDATE public.kanban_tasks SET assignee_id=NULL WHERE group_id=p_group AND assignee_id=target AND status<>'DONE';
    RETURN CASE WHEN p_action='leave' THEN jsonb_build_object('left',true,'groupId',p_group)
      ELSE jsonb_build_object('removed',true,'groupId',p_group,'removedUserId',target) END;
  WHEN 'task_create','task_update','task_delete' THEN
    IF p_action<>'task_create' THEN
      SELECT * INTO task FROM public.kanban_tasks WHERE id=(p_input->>'taskId')::uuid AND group_id=p_group;
      IF NOT FOUND THEN PERFORM public.m2_fail(404,'TASK_NOT_FOUND'); END IF;
      IF p_action='task_delete' THEN
        DELETE FROM public.kanban_tasks WHERE id=task.id;
        RETURN jsonb_build_object('deleted',true);
      END IF;
    END IF;
    target := (p_input->>'assigneeId')::uuid;
    IF target IS NOT NULL AND NOT EXISTS (SELECT FROM public.group_members WHERE group_id=p_group AND user_id=target)
      THEN PERFORM public.m2_fail(403,'FORBIDDEN_WORKSPACE'); END IF;
    old_status := task.status;
    task.status := coalesce((p_input->>'status')::public.kanban_task_status,task.status,'TODO');
    IF p_action='task_create' THEN
      INSERT INTO public.kanban_tasks(group_id,title,description,status,assignee_id,due_date,position_order,completed_at)
        VALUES(p_group,p_input->>'title',p_input->>'description',task.status,target,(p_input->>'dueDate')::timestamptz,
          (SELECT coalesce(max(position_order),0)+1 FROM public.kanban_tasks WHERE group_id=p_group),
          CASE WHEN task.status='DONE' THEN now() END) RETURNING * INTO task;
    ELSE
      UPDATE public.kanban_tasks SET title=coalesce(p_input->>'title',title),status=task.status,
        description=CASE WHEN p_input ? 'description' THEN p_input->>'description' ELSE description END,
        assignee_id=CASE WHEN p_input ? 'assigneeId' THEN target
          WHEN task.status<>'DONE' AND old_status='DONE' AND NOT EXISTS (SELECT FROM public.group_members
            WHERE group_id=p_group AND user_id=task.assignee_id) THEN NULL ELSE assignee_id END,
        due_date=CASE WHEN p_input ? 'dueDate' THEN (p_input->>'dueDate')::timestamptz ELSE due_date END,
        position_order=coalesce((p_input->>'positionOrder')::int,position_order),
        completed_at=CASE WHEN task.status='DONE' THEN coalesce(completed_at,now()) END
        WHERE id=task.id RETURNING * INTO task;
    END IF;
    RETURN to_jsonb(task) || jsonb_build_object('assignee',(SELECT jsonb_build_object(
      'id',p.user_id,'full_name',p.full_name,'avatar_url',p.avatar_url)
      FROM public.academic_profiles p WHERE p.user_id=task.assignee_id));
  WHEN 'document_create','document_delete' THEN
    IF p_action='document_delete' THEN
      SELECT * INTO doc FROM public.group_documents WHERE id=(p_input->>'docId')::uuid AND group_id=p_group;
      IF NOT FOUND THEN PERFORM public.m2_fail(404,'GROUP_DOCUMENT_NOT_FOUND'); END IF;
      IF doc.uploader_id<>p_actor AND m.member_role<>'LEAD' THEN PERFORM public.m2_fail(403,'FORBIDDEN'); END IF;
      DELETE FROM public.group_documents WHERE id=doc.id;
      RETURN jsonb_build_object('deleted',true,'id',doc.id);
    END IF;
    INSERT INTO public.group_documents(group_id,uploader_id,title,file_url,file_name,file_size)
      VALUES(p_group,p_actor,p_input->>'title',p_input->>'fileUrl',p_input->>'fileName',
        coalesce((p_input->>'fileSizeBytes')::int,0)) RETURNING * INTO doc;
    RETURN to_jsonb(doc) || jsonb_build_object('uploader',(SELECT jsonb_build_object(
      'id',p.user_id,'full_name',p.full_name,'avatar_url',p.avatar_url)
      FROM public.academic_profiles p WHERE p.user_id=doc.uploader_id));
  ELSE
    PERFORM public.m2_fail(400,'VALIDATION_ERROR');
  END CASE;
  RETURN NULL;
END;
$$;

CREATE FUNCTION public.campus_send_message(p_actor uuid,p_conversation uuid,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE c public.conversations%ROWTYPE; m public.messages%ROWTYPE;
BEGIN
  PERFORM public.m2_actor(p_actor);
  SELECT * INTO c FROM public.conversations WHERE id=p_conversation;
  IF c.type='PROJECT_GROUP' THEN
    PERFORM 1 FROM public.study_groups WHERE id=c.study_group_id FOR UPDATE;
    IF NOT EXISTS(SELECT FROM public.group_members WHERE group_id=c.study_group_id AND user_id=p_actor)
      THEN PERFORM public.m2_fail(403,'FORBIDDEN_CONVERSATION'); END IF;
  END IF;
  IF c.id IS NULL OR NOT EXISTS(SELECT FROM public.conversation_participants
    WHERE conversation_id=c.id AND user_id=p_actor) THEN PERFORM public.m2_fail(403,'FORBIDDEN_CONVERSATION'); END IF;
  IF c.type='DIRECT' AND NOT EXISTS (SELECT FROM public.conversation_participants p JOIN public.users u ON u.id=p.user_id
    WHERE p.conversation_id=c.id AND u.id<>p_actor AND u.is_verified_student AND u.status IN ('ACTIVE','WARNED'))
    THEN PERFORM public.m2_fail(403,'TARGET_USER_UNAVAILABLE'); END IF;
  INSERT INTO public.messages(conversation_id,sender_id,message_type,content,attachment_url,attachment_name)
    VALUES(c.id,p_actor,CASE WHEN p_input->>'fileUrl' IS NOT NULL THEN 'FILE'::public.chat_message_type ELSE 'TEXT' END,
      p_input->>'content',p_input->>'fileUrl',p_input->>'fileName') RETURNING * INTO m;
  UPDATE public.conversations SET last_message_at=greatest(last_message_at,m.created_at) WHERE id=c.id;
  RETURN to_jsonb(m) || jsonb_build_object('sender',(SELECT jsonb_build_object('id',p.user_id,
    'full_name',p.full_name,'avatar_url',p.avatar_url) FROM public.academic_profiles p WHERE p.user_id=p_actor));
END;
$$;

CREATE FUNCTION public.campus_direct(p_actor uuid,p_target uuid,p_message text)
RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE c public.conversations%ROWTYPE; pair text;
BEGIN
  PERFORM public.m2_actor(p_actor);
  IF p_actor=p_target THEN PERFORM public.m2_fail(400,'SELF_MESSAGE_NOT_ALLOWED'); END IF;
  PERFORM 1 FROM public.users WHERE id=p_target;
  IF NOT FOUND THEN PERFORM public.m2_fail(404,'USER_NOT_FOUND'); END IF;
  IF NOT EXISTS (SELECT FROM public.users WHERE id=p_target AND is_verified_student AND status IN ('ACTIVE','WARNED'))
    THEN PERFORM public.m2_fail(403,'TARGET_USER_UNAVAILABLE'); END IF;
  pair := least(p_actor,p_target)::text||':'||greatest(p_actor,p_target)::text;
  INSERT INTO public.conversations(type,direct_pair_key) VALUES ('DIRECT',pair)
    ON CONFLICT (direct_pair_key) DO NOTHING;
  SELECT * INTO c FROM public.conversations WHERE type='DIRECT' AND direct_pair_key=pair;
  IF NOT FOUND THEN PERFORM public.m2_fail(500,'DB_ERROR'); END IF;
  INSERT INTO public.conversation_participants(conversation_id,user_id) VALUES (c.id,p_actor),(c.id,p_target)
    ON CONFLICT DO NOTHING;
  IF p_message IS NOT NULL THEN
    PERFORM public.campus_send_message(p_actor,c.id,jsonb_build_object('content',p_message));
    SELECT * INTO c FROM public.conversations WHERE id=c.id;
  END IF;
  RETURN to_jsonb(c);
END;
$$;

CREATE FUNCTION public.campus_public_user(p_user uuid,p_extended boolean DEFAULT false)
RETURNS jsonb LANGUAGE sql STABLE SET search_path=pg_catalog,public AS $$
  SELECT jsonb_build_object('id',u.id,'user_id',u.id,'full_name',coalesce(a.full_name,'Sinh viên'),
    'avatar_url',a.avatar_url,'is_verified_student',u.is_verified_student) ||
    CASE WHEN p_extended THEN jsonb_build_object('karma_points',u.karma_points,
      'cohort',a.cohort,'major',a.major,'bio',a.bio,'career_goal',a.career_goal,'skills',
      coalesce((SELECT jsonb_agg(jsonb_build_object('id',s.id,'skill_name',s.skill_name,'proficiency_level',s.proficiency_level))
        FROM public.user_skills s WHERE s.user_id=u.id),'[]')) ELSE '{}'::jsonb END
  FROM public.users u LEFT JOIN public.academic_profiles a ON a.user_id=u.id WHERE u.id=p_user
$$;

CREATE FUNCTION public.campus_workspace(p_actor uuid,p_group uuid,p_docs_only boolean)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=pg_catalog,public AS $$
DECLARE g public.study_groups%ROWTYPE; m public.group_members%ROWTYPE; docs jsonb;
BEGIN
  PERFORM public.m2_actor(p_actor);
  SELECT * INTO m FROM public.group_members WHERE group_id=p_group AND user_id=p_actor;
  IF NOT FOUND THEN PERFORM public.m2_fail(403,'FORBIDDEN_WORKSPACE'); END IF;
  SELECT * INTO g FROM public.study_groups WHERE id=p_group;
  SELECT coalesce(jsonb_agg(to_jsonb(d)||jsonb_build_object('uploader',public.campus_public_user(d.uploader_id),
    'uploaded_by',d.uploader_id,'file_size_bytes',nullif(d.file_size,0)) ORDER BY d.created_at DESC,d.id),'[]')
    INTO docs FROM public.group_documents d WHERE d.group_id=p_group;
  IF p_docs_only THEN RETURN docs; END IF;
  RETURN jsonb_build_object(
    'group',to_jsonb(g)||jsonb_build_object('group_name',g.name,'project_topic',g.description,
      'leader',public.campus_public_user(g.leader_id),
      'course',(SELECT jsonb_build_object('id',id,'code',code,'name',name) FROM public.courses WHERE id=g.course_id)),
    'myMembership',to_jsonb(m)||jsonb_build_object('assigned_role',m.assigned_position),
    'members',(SELECT coalesce(jsonb_agg(to_jsonb(x)||jsonb_build_object('assigned_role',x.assigned_position,
      'user',public.campus_public_user(x.user_id,true)) ORDER BY x.joined_at,x.user_id),'[]')
      FROM public.group_members x WHERE x.group_id=p_group),
    'slots',(SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.role_name,s.id),'[]')
      FROM public.recruitment_slots s WHERE s.group_id=p_group AND s.retired_at IS NULL),
    'tasks',(SELECT coalesce(jsonb_agg(to_jsonb(t)||jsonb_build_object('assignee',public.campus_public_user(t.assignee_id))
      ORDER BY t.position_order,t.created_at,t.id),'[]') FROM public.kanban_tasks t WHERE t.group_id=p_group),
    'documents',docs,
    'applications',CASE WHEN m.member_role='LEAD' THEN (SELECT coalesce(jsonb_agg(to_jsonb(a)||jsonb_build_object(
      'cover_letter',a.cover_note,'applicant',public.campus_public_user(a.applicant_id,true),
      'slot',(SELECT to_jsonb(s) FROM public.recruitment_slots s WHERE s.id=a.slot_id AND s.group_id=p_group))
      ORDER BY a.created_at DESC,a.id),'[]') FROM public.group_applications a WHERE a.group_id=p_group) ELSE '[]'::jsonb END,
    'conversationId',(SELECT id FROM public.conversations WHERE type='PROJECT_GROUP' AND study_group_id=p_group));
END;
$$;

CREATE FUNCTION public.campus_message_view(m public.messages) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=pg_catalog,public AS $$
  SELECT to_jsonb(m)||jsonb_build_object('file_url',m.attachment_url,'file_name',m.attachment_name,
    'sender',public.campus_public_user(m.sender_id))
$$;

CREATE FUNCTION public.campus_messages(p_actor uuid,p_conversation uuid,p_before timestamptz,p_before_id uuid,p_limit int)
RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE c public.conversations%ROWTYPE; items jsonb; cursor text; n int;
BEGIN
  PERFORM public.m2_actor(p_actor);
  SELECT * INTO c FROM public.conversations WHERE id=p_conversation;
  IF c.type='PROJECT_GROUP' THEN
    PERFORM 1 FROM public.study_groups WHERE id=c.study_group_id FOR SHARE;
    IF NOT EXISTS (SELECT FROM public.group_members WHERE group_id=c.study_group_id AND user_id=p_actor)
      THEN PERFORM public.m2_fail(403,'FORBIDDEN_CONVERSATION'); END IF;
  END IF;
  IF c.id IS NULL OR NOT EXISTS (SELECT FROM public.conversation_participants
    WHERE conversation_id=c.id AND user_id=p_actor) THEN PERFORM public.m2_fail(403,'FORBIDDEN_CONVERSATION'); END IF;
  p_limit := greatest(1,least(50,coalesce(p_limit,50)));
  WITH page AS (
    SELECT m AS row, m.created_at,m.id FROM public.messages m WHERE m.conversation_id=c.id AND
      (p_before IS NULL OR m.created_at<p_before OR (m.created_at=p_before AND m.id<p_before_id))
      ORDER BY m.created_at DESC,m.id DESC LIMIT p_limit+1
  ), visible AS (SELECT * FROM page ORDER BY created_at DESC,id DESC LIMIT p_limit)
  SELECT coalesce(jsonb_agg(public.campus_message_view(row) ORDER BY created_at,id),'[]'),
    (SELECT count(*) FROM page),
    (SELECT (to_jsonb(created_at)#>>'{}')||'|'||id FROM visible ORDER BY created_at,id LIMIT 1)
    INTO items,n,cursor FROM visible;
  IF p_before IS NULL THEN UPDATE public.conversation_participants SET last_read_at=clock_timestamp()
    WHERE conversation_id=c.id AND user_id=p_actor; END IF;
  RETURN jsonb_build_object('items',items,'meta',jsonb_build_object('limit',p_limit,
    'hasMore',n>p_limit,'nextCursor',CASE WHEN n>p_limit THEN cursor END));
END;
$$;

CREATE FUNCTION public.campus_conversations(p_actor uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=pg_catalog,public AS $$
BEGIN
  PERFORM public.m2_actor(p_actor);
  RETURN (SELECT coalesce(jsonb_agg((to_jsonb(c)-'direct_pair_key')||jsonb_build_object(
    'study_group',(SELECT jsonb_build_object('id',g.id,'name',g.name,'group_name',g.name,'course',
      jsonb_build_object('code',course.code,'name',course.name)) FROM public.study_groups g
      JOIN public.courses course ON course.id=g.course_id WHERE g.id=c.study_group_id),
    'participants',(SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',p.user_id,'last_read_at',
      p.last_read_at,'user',public.campus_public_user(p.user_id))), '[]')
      FROM public.conversation_participants p WHERE p.conversation_id=c.id),
    'latest_message',(SELECT public.campus_message_view(m) FROM public.messages m WHERE m.conversation_id=c.id
      ORDER BY m.created_at DESC,m.id DESC LIMIT 1)) ORDER BY c.last_message_at DESC,c.id),'[]')
    FROM public.conversations c JOIN public.conversation_participants own ON own.conversation_id=c.id
    WHERE own.user_id=p_actor AND (c.type<>'PROJECT_GROUP' OR EXISTS
      (SELECT FROM public.group_members WHERE group_id=c.study_group_id AND user_id=p_actor)));
END;
$$;

CREATE FUNCTION public.campus_discover_groups(p_actor uuid,p_filter jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=pg_catalog,public AS $$
DECLARE course uuid := (p_filter->>'courseId')::uuid; requested_code text := p_filter->>'courseCode';
  p int := (p_filter->>'page')::int; l int := (p_filter->>'limit')::int;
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
      AND (role_q IS NULL OR EXISTS (SELECT FROM public.recruitment_slots s WHERE s.group_id=g.id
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

CREATE FUNCTION public.campus_resource_view(d public.documents) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=pg_catalog,public AS $$
  SELECT (to_jsonb(d)-'search_vector')||jsonb_build_object(
    'faculty',(SELECT jsonb_build_object('id',f.id,'code',f.code,'name',f.name) FROM public.faculties f WHERE f.id=d.faculty_id),
    'course',(SELECT jsonb_build_object('id',c.id,'code',c.code,'name',c.name) FROM public.courses c WHERE c.id=d.course_id),
    'uploader',(public.campus_public_user(d.uploader_id)-'is_verified_student'-'id')||jsonb_build_object('student_code',null))
$$;

CREATE FUNCTION public.campus_resource_query(p_actor uuid,p_document uuid,p_filter jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=pg_catalog,public AS $$
DECLARE course uuid := (p_filter->>'courseId')::uuid; requested_code text := p_filter->>'courseCode';
  p int := (p_filter->>'page')::int; l int := (p_filter->>'limit')::int;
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
      AND (p_filter->>'facultyId' IS NULL OR d.faculty_id=(p_filter->>'facultyId')::uuid)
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

CREATE FUNCTION public.campus_resource_save(p_actor uuid,p_document uuid,p_input jsonb,p_remove boolean)
RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE d public.documents%ROWTYPE; new_url text; new_name text; new_size int; fingerprint text;
BEGIN
  PERFORM public.m2_actor(p_actor);
  IF p_document IS NOT NULL THEN
    SELECT * INTO d FROM public.documents WHERE id=p_document AND status<>'DELETED' FOR UPDATE;
    IF NOT FOUND OR (d.status<>'PUBLISHED' AND d.uploader_id<>p_actor)
      THEN PERFORM public.m2_fail(404,'DOCUMENT_NOT_FOUND'); END IF;
    IF d.uploader_id<>p_actor THEN PERFORM public.m2_fail(403,'FORBIDDEN'); END IF;
    IF d.status<>'PUBLISHED' THEN PERFORM public.m2_fail(409,'DOCUMENT_UNDER_REVIEW'); END IF;
    IF p_remove THEN
      UPDATE public.documents SET status='DELETED' WHERE id=d.id;
      RETURN jsonb_build_object('id',d.id,'status','DELETED','deleted',true);
    END IF;
  END IF;
  new_url := coalesce(p_input->>'fileUrl',d.file_url);
  new_name := coalesce(p_input->>'fileName',d.file_name);
  new_size := coalesce((p_input->>'fileSize')::int,d.file_size,0);
  fingerprint := CASE WHEN p_document IS NULL OR p_input ?| ARRAY['fileUrl','fileName','fileSize']
    THEN encode(sha256(convert_to(lower(new_url)||'|'||lower(new_name)||'|'||new_size::text,'UTF8')),'hex')
    ELSE d.file_sha256 END;
  IF p_document IS NULL THEN
    INSERT INTO public.documents(uploader_id,faculty_id,course_id,semester,doc_type,title,description,
      file_url,preview_url,file_name,file_size,file_sha256)
      VALUES(p_actor,(p_input->>'facultyId')::uuid,(p_input->>'courseId')::uuid,p_input->>'semester',
        (p_input->>'docType')::public.document_type,p_input->>'title',p_input->>'description',
        new_url,coalesce(p_input->>'previewUrl',new_url),new_name,new_size,fingerprint) RETURNING * INTO d;
  ELSE
    UPDATE public.documents SET faculty_id=coalesce((p_input->>'facultyId')::uuid,faculty_id),
      course_id=coalesce((p_input->>'courseId')::uuid,course_id),semester=coalesce(p_input->>'semester',semester),
      doc_type=coalesce((p_input->>'docType')::public.document_type,doc_type),title=coalesce(p_input->>'title',title),
      description=CASE WHEN p_input ? 'description' THEN p_input->>'description' ELSE description END,
      file_url=new_url,preview_url=CASE WHEN p_input ? 'previewUrl' THEN p_input->>'previewUrl'
        WHEN p_input ? 'fileUrl' THEN new_url ELSE preview_url END,file_name=new_name,file_size=new_size,file_sha256=fingerprint
      WHERE id=d.id RETURNING * INTO d;
  END IF;
  RETURN public.campus_resource_view(d);
EXCEPTION WHEN unique_violation THEN
  -- Generic conflict: never disclose the title, link or ID of a hidden duplicate.
  PERFORM public.m2_fail(409,'DUPLICATE_DOCUMENT_FILE');
  RETURN NULL;
END;
$$;

CREATE FUNCTION public.campus_resource_hierarchy() RETURNS jsonb
LANGUAGE sql STABLE SET search_path=pg_catalog,public AS $$
  WITH document_counts AS (
    SELECT course_id,count(*) AS count,array_agg(DISTINCT semester ORDER BY semester DESC) AS semesters
    FROM public.documents WHERE status='PUBLISHED' GROUP BY course_id
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',f.id,'code',f.code,'name',f.name,
    'courses',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id,'code',c.code,'name',c.name,
      'faculty_id',c.faculty_id,'credits',c.credits,'documentCount',coalesce(d.count,0),
      'semesters',coalesce(to_jsonb(d.semesters),'[]')) ORDER BY c.code),'[]')
      FROM public.courses c LEFT JOIN document_counts d ON d.course_id=c.id WHERE c.faculty_id=f.id))
    ORDER BY f.code),'[]') FROM public.faculties f
$$;

CREATE FUNCTION public.campus_notifications(p_actor uuid,p_page int,p_limit int,p_unread boolean)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=pg_catalog,public AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM public.users WHERE id=p_actor AND status IN ('ACTIVE','WARNED'))
    THEN PERFORM public.m2_fail(403,'CONTRIBUTION_FORBIDDEN'); END IF;
  RETURN (WITH inbox AS (
    SELECT * FROM public.notifications WHERE recipient_id=p_actor
  ), page AS (
    SELECT n.*, CASE
      WHEN n.actor_id IS NULL THEN false
      WHEN n.type='POST_REPLY' THEN n.actor_is_public
      WHEN n.type='ANSWER_ACCEPTED' THEN EXISTS (SELECT FROM public.posts p
        WHERE p.author_id=n.actor_id AND NOT p.is_anonymous AND
          CASE WHEN n.reference_type='POST' AND n.reference_id IS NOT NULL THEN p.id=n.reference_id
            ELSE n.reference_url ~* ('^/feed/posts/'||p.id::text||'([/?#]|$)') END)
      ELSE true END AS show_actor
    FROM inbox n WHERE NOT p_unread OR NOT n.is_read ORDER BY created_at DESC,id DESC
      OFFSET ((p_page-1)::bigint*p_limit) LIMIT p_limit
  )
  SELECT jsonb_build_object('items',coalesce(jsonb_agg((to_jsonb(n)-'show_actor'-'actor_is_public')||
      jsonb_build_object('actor_id',CASE WHEN n.show_actor THEN n.actor_id END,'actor',
        CASE WHEN n.show_actor THEN public.campus_public_user(n.actor_id)-'user_id'-'is_verified_student' END)
      ORDER BY n.created_at DESC,n.id DESC),'[]'),
    'unreadCount',(SELECT count(*) FROM inbox WHERE NOT is_read),
    'total',(SELECT count(*) FROM inbox WHERE NOT p_unread OR NOT is_read))
  FROM page n);
END;
$$;

CREATE FUNCTION public.campus_notifications_read(p_actor uuid,p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM public.users WHERE id=p_actor AND status IN ('ACTIVE','WARNED'))
    THEN PERFORM public.m2_fail(403,'CONTRIBUTION_FORBIDDEN'); END IF;
  UPDATE public.notifications SET is_read=true WHERE recipient_id=p_actor AND (p_id IS NULL OR id=p_id);
  RETURN jsonb_build_object('updated',FOUND OR p_id IS NULL);
END;
$$;

REVOKE ALL ON FUNCTION public.campus_active_link(),
  public.campus_document_vote(uuid,uuid,public.vote_type),public.campus_document_download(uuid,uuid),
  public.campus_group_command(uuid,uuid,text,jsonb),public.campus_send_message(uuid,uuid,jsonb),
  public.campus_direct(uuid,uuid,text),public.campus_public_user(uuid,boolean),
  public.campus_workspace(uuid,uuid,boolean),public.campus_message_view(public.messages),
  public.campus_messages(uuid,uuid,timestamptz,uuid,int),public.campus_conversations(uuid),
  public.campus_discover_groups(uuid,jsonb),public.campus_resource_view(public.documents),
  public.campus_resource_query(uuid,uuid,jsonb),public.campus_resource_save(uuid,uuid,jsonb,boolean),
  public.campus_resource_hierarchy(),public.campus_notifications(uuid,int,int,boolean),public.campus_notifications_read(uuid,uuid)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.campus_active_link(),
  public.campus_document_vote(uuid,uuid,public.vote_type),public.campus_document_download(uuid,uuid),
  public.campus_group_command(uuid,uuid,text,jsonb),public.campus_send_message(uuid,uuid,jsonb),
  public.campus_direct(uuid,uuid,text),public.campus_public_user(uuid,boolean),
  public.campus_workspace(uuid,uuid,boolean),public.campus_message_view(public.messages),
  public.campus_messages(uuid,uuid,timestamptz,uuid,int),public.campus_conversations(uuid),
  public.campus_discover_groups(uuid,jsonb),public.campus_resource_view(public.documents),
  public.campus_resource_query(uuid,uuid,jsonb),public.campus_resource_save(uuid,uuid,jsonb,boolean),
  public.campus_resource_hierarchy(),public.campus_notifications(uuid,int,int,boolean),
  public.campus_notifications_read(uuid,uuid) TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
