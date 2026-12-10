-- ============================================================================
-- DEV 2 MIGRATION: M3 Academic Resource Hub & M4 Study Groups / Communication
-- Apply once after database/schema/01..08 and 202612090900_dev1_m1_identity.sql.
-- Scope: Dev 2 owned tables only (documents, document_votes, document_downloads,
-- study_groups, recruitment_slots, group_applications, group_members,
-- kanban_tasks, group_documents, conversations, conversation_participants,
-- messages, notifications).
-- ============================================================================

BEGIN;

-- 1. Lock down direct PostgREST access for Dev 2 tables; Express API (service_role)
--    is the sole authorization and privacy-redaction boundary.
REVOKE ALL ON
  public.documents,
  public.document_votes,
  public.document_downloads,
  public.study_groups,
  public.recruitment_slots,
  public.group_applications,
  public.group_members,
  public.kanban_tasks,
  public.group_documents,
  public.conversations,
  public.conversation_participants,
  public.messages,
  public.notifications
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.documents,
  public.document_votes,
  public.document_downloads,
  public.study_groups,
  public.recruitment_slots,
  public.group_applications,
  public.group_members,
  public.kanban_tasks,
  public.group_documents,
  public.conversations,
  public.conversation_participants,
  public.messages,
  public.notifications
TO service_role;

-- 2. M3 Resource Hub: allow re-sharing a URL in a course after soft-removal (DELETED)
--    while keeping deduplication strict across active/pending documents.
ALTER TABLE public.documents
  DROP CONSTRAINT IF EXISTS uq_document_course_sha256;

CREATE UNIQUE INDEX IF NOT EXISTS uq_document_course_sha256_active
  ON public.documents (course_id, file_sha256)
  WHERE status <> 'DELETED';

CREATE INDEX IF NOT EXISTS idx_documents_uploader_status
  ON public.documents (uploader_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_documents_status_created
  ON public.documents (status, created_at DESC);

-- 3. M4 Study Groups: database-level guard so recruitment_slots never oversubscribe.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_recruitment_slots_filled_le_needed'
      AND conrelid = 'public.recruitment_slots'::regclass
  ) THEN
    ALTER TABLE public.recruitment_slots
      ADD CONSTRAINT chk_recruitment_slots_filled_le_needed
      CHECK (quantity_filled <= quantity_needed);
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_group_members_group_role
  ON public.group_members (group_id, member_role);

-- 4. M4.7 Communication & Shared Notifications: optimize DESC cursor pagination
--    and recipient inbox listing.
CREATE INDEX IF NOT EXISTS idx_messages_conversation_created_desc
  ON public.messages (conversation_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created_desc
  ON public.notifications (recipient_id, created_at DESC);

COMMIT;

-- Rollback notes (manual, only if reverting this migration):
-- DROP INDEX IF EXISTS public.idx_notifications_recipient_created_desc;
-- DROP INDEX IF EXISTS public.idx_messages_conversation_created_desc;
-- DROP INDEX IF EXISTS public.idx_group_members_group_role;
-- ALTER TABLE public.recruitment_slots DROP CONSTRAINT IF EXISTS chk_recruitment_slots_filled_le_needed;
-- DROP INDEX IF EXISTS public.idx_documents_status_created;
-- DROP INDEX IF EXISTS public.idx_documents_uploader_status;
-- DROP INDEX IF EXISTS public.uq_document_course_sha256_active;
-- ALTER TABLE public.documents ADD CONSTRAINT uq_document_course_sha256 UNIQUE (course_id, file_sha256);
