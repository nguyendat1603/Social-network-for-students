-- ============================================================================
-- COMPATIBILITY MIGRATION: Align public.karma_ledger across live & repo baselines
-- Version: 202612110900
-- Apply after:
--   1. 202612090900_dev1_m1_identity.sql
--   2. 202612101100_dev2_m3_m4_resources_collaboration.sql
-- Apply before:
--   4. 202612111000_dev1_m2_community.sql
--
-- Purpose:
--   Supports both the repository baseline (database/schema/08_moderation_reputation.sql:
--   reference_type varchar(50) NULL, reference_id text NULL, uq_karma_ledger_event)
--   and the observed shared Supabase baseline (mxh-hssv:
--   reference_type varchar(40) NOT NULL, reference_id uuid NOT NULL, uq_karma_once_per_ref)
--   without rewriting already-applied baseline schemas or finalized migrations.
--
-- Safety guarantees:
--   - Inspects pg_class, pg_attribute, pg_constraint, and pg_index before altering.
--   - Preserves existing rows, uniqueness semantics, table grants, and RLS state.
--   - Fails loudly on unexpected schema shapes, foreign keys, duplicates, or ambiguity.
--   - Idempotent when already aligned.
-- ============================================================================
BEGIN;

DO $$
DECLARE
  v_relid regclass;
  v_relkind "char";
  v_rls_before boolean;
  v_row_count_before bigint;
  v_row_count_after bigint;
  v_rls_after boolean;

  v_col_type regtype;
  v_col_typmod integer;
  v_col_notnull boolean;
  v_col_dropped boolean;
  v_col_generated "char";

  v_fk_count integer;
  v_long_ref_types bigint;
  v_dup_count bigint;

  v_target_cols text[] := ARRAY['action_type', 'reference_id', 'reference_type', 'user_id'];
  v_named_contype "char";
  v_named_cols text[];
  v_named_nulls_not_distinct boolean;
  v_matching_count integer;
  v_matching_conname text;
  v_matching_list text;
BEGIN
  -- 1. Verify table existence and record baseline invariants
  v_relid := to_regclass('public.karma_ledger');
  IF v_relid IS NULL THEN
    RAISE EXCEPTION 'Missing required table public.karma_ledger; apply baseline schema before compatibility alignment.';
  END IF;

  SELECT relkind, relrowsecurity
  INTO v_relkind, v_rls_before
  FROM pg_class
  WHERE oid = v_relid;

  IF v_relkind NOT IN ('r', 'p') THEN
    RAISE EXCEPTION 'public.karma_ledger has unexpected relkind (%); expected ordinary or partitioned table.', v_relkind;
  END IF;

  EXECUTE 'SELECT count(*) FROM public.karma_ledger' INTO v_row_count_before;

  -- Verify core columns exist with expected base types
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = v_relid AND attname = 'id' AND NOT attisdropped AND attgenerated = ''
      AND atttypid = 'uuid'::regtype
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = v_relid AND attname = 'user_id' AND NOT attisdropped AND attgenerated = ''
      AND atttypid = 'uuid'::regtype
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = v_relid AND attname = 'action_type' AND NOT attisdropped AND attgenerated = ''
      AND atttypid IN ('character varying'::regtype, 'text'::regtype)
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = v_relid AND attname = 'points_delta' AND NOT attisdropped AND attgenerated = ''
      AND atttypid = 'integer'::regtype
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = v_relid AND attname = 'created_at' AND NOT attisdropped AND attgenerated = ''
      AND atttypid = 'timestamp with time zone'::regtype
  ) THEN
    RAISE EXCEPTION 'public.karma_ledger core columns (id, user_id, action_type, points_delta, created_at) do not match expected catalog definitions.';
  END IF;

  -- Refuse to alter reference_type / reference_id if any FK constraint involves either column
  SELECT count(*)
  INTO v_fk_count
  FROM pg_constraint c
  WHERE c.contype = 'f'
    AND (
      (c.conrelid = v_relid AND EXISTS (
        SELECT 1 FROM unnest(c.conkey) k(attnum)
        JOIN pg_attribute a ON a.attrelid = v_relid AND a.attnum = k.attnum
        WHERE a.attname IN ('reference_type', 'reference_id')
      ))
      OR
      (c.confrelid = v_relid AND EXISTS (
        SELECT 1 FROM unnest(c.confkey) k(attnum)
        JOIN pg_attribute a ON a.attrelid = v_relid AND a.attnum = k.attnum
        WHERE a.attname IN ('reference_type', 'reference_id')
      ))
    );

  IF v_fk_count > 0 THEN
    RAISE EXCEPTION 'Unexpected foreign key constraint(s) involving public.karma_ledger.reference_type or reference_id; manual inspection required.';
  END IF;

  -- 2. Inspect and align reference_type -> varchar(50) NULL
  SELECT atttypid, atttypmod, attnotnull, attisdropped, attgenerated
  INTO v_col_type, v_col_typmod, v_col_notnull, v_col_dropped, v_col_generated
  FROM pg_attribute
  WHERE attrelid = v_relid AND attname = 'reference_type';

  IF NOT FOUND OR v_col_dropped OR v_col_generated <> '' THEN
    RAISE EXCEPTION 'public.karma_ledger.reference_type is missing, dropped, or generated; manual inspection required.';
  END IF;

  IF v_col_type = 'character varying'::regtype AND v_col_typmod = 54 THEN
    IF v_col_notnull THEN
      ALTER TABLE public.karma_ledger ALTER COLUMN reference_type DROP NOT NULL;
    END IF;
  ELSIF v_col_type = 'character varying'::regtype AND v_col_typmod > 4 AND v_col_typmod < 54 THEN
    SELECT count(*) INTO v_long_ref_types
    FROM public.karma_ledger
    WHERE reference_type IS NOT NULL AND char_length(reference_type) > 50;

    IF v_long_ref_types > 0 THEN
      RAISE EXCEPTION 'Found % row(s) in public.karma_ledger with reference_type length > 50.', v_long_ref_types;
    END IF;

    ALTER TABLE public.karma_ledger ALTER COLUMN reference_type TYPE varchar(50);
    IF v_col_notnull THEN
      ALTER TABLE public.karma_ledger ALTER COLUMN reference_type DROP NOT NULL;
    END IF;
  ELSE
    RAISE EXCEPTION 'Unexpected public.karma_ledger.reference_type definition (% notnull=%); manual inspection required.',
      format_type(v_col_type, v_col_typmod), v_col_notnull;
  END IF;

  -- 3. Inspect and align reference_id -> text NULL
  SELECT atttypid, atttypmod, attnotnull, attisdropped, attgenerated
  INTO v_col_type, v_col_typmod, v_col_notnull, v_col_dropped, v_col_generated
  FROM pg_attribute
  WHERE attrelid = v_relid AND attname = 'reference_id';

  IF NOT FOUND OR v_col_dropped OR v_col_generated <> '' THEN
    RAISE EXCEPTION 'public.karma_ledger.reference_id is missing, dropped, or generated; manual inspection required.';
  END IF;

  IF v_col_type = 'text'::regtype THEN
    IF v_col_notnull THEN
      ALTER TABLE public.karma_ledger ALTER COLUMN reference_id DROP NOT NULL;
    END IF;
  ELSIF v_col_type = 'uuid'::regtype THEN
    SELECT count(*)
    INTO v_dup_count
    FROM (
      SELECT user_id, action_type, reference_type, reference_id::text
      FROM public.karma_ledger
      GROUP BY 1, 2, 3, 4
      HAVING count(*) > 1
    ) dups;

    IF v_dup_count > 0 THEN
      RAISE EXCEPTION 'Duplicate (user_id, action_type, reference_type, reference_id::text) tuples detected in public.karma_ledger; cannot convert safely.';
    END IF;

    ALTER TABLE public.karma_ledger
      ALTER COLUMN reference_id TYPE text USING reference_id::text;

    IF v_col_notnull THEN
      ALTER TABLE public.karma_ledger ALTER COLUMN reference_id DROP NOT NULL;
    END IF;
  ELSE
    RAISE EXCEPTION 'Unexpected public.karma_ledger.reference_id definition (% notnull=%); manual inspection required.',
      format_type(v_col_type, v_col_typmod), v_col_notnull;
  END IF;

  -- 4. Inspect UNIQUE constraints by column signature and align to uq_karma_ledger_event
  SELECT c.contype,
         (
           SELECT array_agg(a.attname::text ORDER BY a.attname::text)
           FROM unnest(c.conkey) AS k(attnum)
           JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
         ),
         coalesce(i.indnullsnotdistinct, false)
  INTO v_named_contype, v_named_cols, v_named_nulls_not_distinct
  FROM pg_constraint c
  LEFT JOIN pg_index i ON i.indexrelid = c.conindid
  WHERE c.conrelid = v_relid
    AND c.conname = 'uq_karma_ledger_event';

  IF FOUND THEN
    IF v_named_contype <> 'u'
       OR v_named_cols IS DISTINCT FROM v_target_cols
       OR v_named_nulls_not_distinct THEN
      RAISE EXCEPTION 'Existing constraint uq_karma_ledger_event on public.karma_ledger does not match expected UNIQUE (user_id, action_type, reference_type, reference_id) semantics.';
    END IF;
  ELSE
    WITH sig_matches AS (
      SELECT c.conname
      FROM pg_constraint c
      JOIN pg_index i ON i.indexrelid = c.conindid
      WHERE c.conrelid = v_relid
        AND c.contype = 'u'
        AND NOT coalesce(i.indnullsnotdistinct, false)
        AND (
          SELECT array_agg(a.attname::text ORDER BY a.attname::text)
          FROM unnest(c.conkey) AS k(attnum)
          JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
        ) = v_target_cols
    )
    SELECT count(*), min(conname), string_agg(conname, ', ' ORDER BY conname)
    INTO v_matching_count, v_matching_conname, v_matching_list
    FROM sig_matches;

    IF v_matching_count = 0 THEN
      RAISE EXCEPTION 'No matching 4-column UNIQUE constraint found on public.karma_ledger (user_id, action_type, reference_type, reference_id); inspect pg_constraint manually.';
    ELSIF v_matching_count > 1 THEN
      RAISE EXCEPTION 'Multiple matching 4-column UNIQUE constraints found on public.karma_ledger (%); resolve ambiguity manually without blindly dropping constraints.',
        v_matching_list;
    END IF;

    IF to_regclass('public.uq_karma_ledger_event') IS NOT NULL THEN
      RAISE EXCEPTION 'Cannot rename % to uq_karma_ledger_event because public.uq_karma_ledger_event already exists.', v_matching_conname;
    END IF;

    EXECUTE format('ALTER TABLE public.karma_ledger RENAME CONSTRAINT %I TO uq_karma_ledger_event', v_matching_conname);
  END IF;

  -- 5. Post-condition assertions inside the same transaction
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = v_relid AND attname = 'reference_type' AND NOT attisdropped
      AND atttypid = 'character varying'::regtype AND atttypmod = 54 AND NOT attnotnull
  ) THEN
    RAISE EXCEPTION 'Post-check failed: public.karma_ledger.reference_type is not varchar(50) NULL.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = v_relid AND attname = 'reference_id' AND NOT attisdropped
      AND atttypid = 'text'::regtype AND NOT attnotnull
  ) THEN
    RAISE EXCEPTION 'Post-check failed: public.karma_ledger.reference_id is not text NULL.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_index i ON i.indexrelid = c.conindid
    WHERE c.conrelid = v_relid
      AND c.conname = 'uq_karma_ledger_event'
      AND c.contype = 'u'
      AND NOT coalesce(i.indnullsnotdistinct, false)
      AND (
        SELECT array_agg(a.attname::text ORDER BY a.attname::text)
        FROM unnest(c.conkey) AS k(attnum)
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.attnum
      ) = v_target_cols
  ) THEN
    RAISE EXCEPTION 'Post-check failed: constraint uq_karma_ledger_event on public.karma_ledger does not match expected signature.';
  END IF;

  SELECT relrowsecurity INTO v_rls_after FROM pg_class WHERE oid = v_relid;
  IF v_rls_after IS DISTINCT FROM v_rls_before THEN
    RAISE EXCEPTION 'Post-check failed: public.karma_ledger RLS flag changed unexpectedly.';
  END IF;

  EXECUTE 'SELECT count(*) FROM public.karma_ledger' INTO v_row_count_after;
  IF v_row_count_after <> v_row_count_before THEN
    RAISE EXCEPTION 'Post-check failed: public.karma_ledger row count changed (% -> %).', v_row_count_before, v_row_count_after;
  END IF;
END;
$$;

COMMIT;
