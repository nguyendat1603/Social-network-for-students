BEGIN;

ALTER TABLE public.posts ADD COLUMN owner_removed_at timestamptz,
  ADD CONSTRAINT m2_owner_removal_permanent CHECK (owner_removed_at IS NULL OR status = 'DELETED');

CREATE TABLE public.course_follows (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, course_id)
);
CREATE INDEX m2_follows_by_course ON public.course_follows(course_id);
ALTER TABLE public.course_follows ENABLE ROW LEVEL SECURITY;

-- A notification claim is independent of delivery and of whether a Karma delta applies.
CREATE TABLE public.m2_answer_notice_claims (
  comment_id uuid PRIMARY KEY REFERENCES public.comments(id) ON DELETE CASCADE
);
ALTER TABLE public.m2_answer_notice_claims ENABLE ROW LEVEL SECURITY;
INSERT INTO public.m2_answer_notice_claims
SELECT c.id FROM public.comments c
WHERE c.is_accepted OR EXISTS (SELECT FROM public.posts p WHERE p.accepted_comment_id = c.id)
   OR EXISTS (SELECT FROM public.karma_ledger k WHERE k.reference_id = c.id::text
     AND k.reference_type = 'COMMENT' AND k.action_type = 'ANSWER_ACCEPTED');

CREATE INDEX m2_feed_published ON public.posts(created_at DESC, id DESC) WHERE status = 'PUBLISHED';
CREATE INDEX m2_comments_children_published ON public.comments(post_id, parent_comment_id, id)
  WHERE status = 'PUBLISHED';
CREATE INDEX m2_reviews_published ON public.course_reviews(course_id, lecturer_id)
  WHERE status = 'PUBLISHED';

CREATE FUNCTION public.m2_fail(p_status int, p_code text) RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN RAISE EXCEPTION USING ERRCODE = 'PT' || p_status, MESSAGE = p_code; END;
$$;

CREATE FUNCTION public.m2_actor(p_actor uuid, p_staff boolean DEFAULT false) RETURNS public.user_role
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public AS $$
DECLARE v_role public.user_role;
BEGIN
  SELECT role INTO v_role FROM public.users WHERE id = p_actor AND status IN ('ACTIVE','WARNED')
    AND (p_staff OR is_verified_student);
  IF NOT FOUND OR (p_staff AND v_role NOT IN ('ADMIN','MODERATOR')) THEN
    PERFORM public.m2_fail(403, 'CONTRIBUTION_FORBIDDEN');
  END IF;
  RETURN v_role;
END;
$$;

-- Shared provider extension. One ledger insertion and one serialized, additive balance update.
CREATE FUNCTION public.m2_record_karma(p_user uuid, p_actor uuid, p_action text, p_delta int,
  p_type text, p_ref text) RETURNS integer
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF p_delta > 0 AND p_user = p_actor THEN RETURN 0; END IF;
  INSERT INTO public.karma_ledger(user_id, action_type, points_delta, reference_type, reference_id)
  VALUES (p_user, p_action, p_delta, p_type, p_ref)
  ON CONFLICT ON CONSTRAINT uq_karma_ledger_event DO NOTHING;
  IF NOT FOUND THEN RETURN 0; END IF;
  UPDATE public.users SET karma_points = karma_points + p_delta WHERE id = p_user;
  RETURN p_delta;
END;
$$;

-- Downward traversal from published roots excludes orphans, legacy cross-post parents and cycles.
CREATE FUNCTION public.m2_visible_comments(p_post uuid) RETURNS SETOF public.comments
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  WITH RECURSIVE branch AS (
    SELECT c.* FROM public.comments c WHERE c.post_id = p_post AND c.status = 'PUBLISHED'
      AND c.parent_comment_id IS NULL
      AND EXISTS (SELECT FROM public.posts p WHERE p.id = p_post AND p.status = 'PUBLISHED')
    UNION ALL
    SELECT c.* FROM branch b JOIN public.comments c ON c.parent_comment_id = b.id
    WHERE c.post_id = p_post AND c.status = 'PUBLISHED'
  ) SELECT * FROM branch;
$$;

-- Mutations walk only the target ancestry. The caller holds the post row lock.
CREATE FUNCTION public.m2_comment_visible(p_post uuid, p_comment uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  WITH RECURSIVE ancestors AS (
    SELECT c.id, c.parent_comment_id FROM public.comments c
      WHERE c.id = p_comment AND c.post_id = p_post AND c.status = 'PUBLISHED'
    UNION
    SELECT c.id, c.parent_comment_id FROM ancestors a JOIN public.comments c ON c.id = a.parent_comment_id
      WHERE c.post_id = p_post AND c.status = 'PUBLISHED'
  )
  SELECT EXISTS (SELECT FROM ancestors WHERE parent_comment_id IS NULL)
     AND EXISTS (SELECT FROM public.posts WHERE id = p_post AND status = 'PUBLISHED');
$$;

CREATE FUNCTION public.m2_author(p_user uuid, p_anonymous boolean) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT CASE WHEN p_anonymous THEN jsonb_build_object('anonymous_handle', a.anonymous_handle)
    ELSE jsonb_build_object('full_name', a.full_name, 'avatar_url', a.avatar_url) END
  FROM public.academic_profiles a WHERE a.user_id = p_user;
$$;

-- Internal projections are service-role only; the HTTP serializer strips the raw author ID.
CREATE FUNCTION public.m2_post_projection(p public.posts, p_viewer uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT (to_jsonb(p) - 'search_vector' - 'owner_removed_at') || jsonb_build_object(
    'profile', public.m2_author(p.author_id, p.is_anonymous),
    'currentVote', (SELECT vote_type FROM public.votes
      WHERE user_id = p_viewer AND target_type = 'POST' AND target_id = p.id),
    'faculty', (SELECT jsonb_build_object('id', id, 'code', code, 'name', name) FROM public.faculties WHERE id = p.faculty_id),
    'course', (SELECT jsonb_build_object('id', id, 'code', code, 'name', name) FROM public.courses WHERE id = p.course_id),
    'attachments', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id, 'file_url', file_url,
      'file_name', file_name, 'file_type', file_type, 'file_size', file_size) ORDER BY created_at, id)
      FROM public.post_attachments WHERE post_id = p.id AND file_url ~* '^https?://'), '[]'::jsonb),
    'courseTags', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'code', c.code, 'name', c.name) ORDER BY c.code)
      FROM public.post_course_tags t JOIN public.courses c ON c.id = t.course_id WHERE t.post_id = p.id), '[]'::jsonb));
$$;

CREATE FUNCTION public.m2_comment_projection(c public.comments, p_viewer uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT to_jsonb(c) || jsonb_build_object(
    'profile', public.m2_author(c.author_id, c.is_anonymous),
    'currentVote', (SELECT vote_type FROM public.votes
      WHERE user_id = p_viewer AND target_type = 'COMMENT' AND target_id = c.id));
$$;

CREATE FUNCTION public.m2_feed(p_viewer uuid, p_filter jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = pg_catalog, public AS $$
DECLARE
  v_code text := p_filter->>'courseCode';
  v_course uuid := (p_filter->>'courseId')::uuid;
  v_faculty uuid := (p_filter->>'facultyId')::uuid;
  v_catalog public.courses%ROWTYPE;
  v_scope text := p_filter->>'scope';
  v_sort text := p_filter->>'sort';
  v_type public.post_type := (p_filter->>'postType')::public.post_type;
  v_answered boolean := (p_filter->>'answered')::boolean;
  v_search text := lower(NULLIF(p_filter->>'q',''));
  v_page int := (p_filter->>'page')::int;
  v_limit int := (p_filter->>'limit')::int;
  v_data jsonb;
BEGIN
  IF v_code IS NOT NULL OR v_course IS NOT NULL THEN
    SELECT * INTO v_catalog FROM public.courses
    WHERE (v_code IS NULL OR code = v_code) AND (v_course IS NULL OR id = v_course);
    IF NOT FOUND THEN PERFORM public.m2_fail(404, 'COURSE_NOT_FOUND'); END IF;
    IF v_faculty IS NOT NULL AND v_faculty <> v_catalog.faculty_id THEN
      PERFORM public.m2_fail(400, 'INVALID_FEED_CONTEXT');
    END IF;
    v_course := v_catalog.id;
  ELSIF v_scope = 'COURSE' THEN PERFORM public.m2_fail(400, 'INVALID_FEED_CONTEXT');
  END IF;
  IF v_faculty IS NOT NULL AND NOT EXISTS (SELECT FROM public.faculties WHERE id = v_faculty) THEN
    PERFORM public.m2_fail(404, 'FACULTY_NOT_FOUND');
  END IF;

  WITH matches AS MATERIALIZED (
    SELECT p.id, p.upvote_count, p.comment_count, p.created_at FROM public.posts p
    WHERE p.status = 'PUBLISHED'
      AND (CASE WHEN v_course IS NOT NULL THEN
        p.course_id = v_course OR EXISTS (SELECT FROM public.post_course_tags t WHERE t.post_id = p.id AND t.course_id = v_course)
        ELSE (v_scope IS NULL OR p.feed_scope::text = v_scope) AND (v_faculty IS NULL OR p.faculty_id = v_faculty) END)
      AND (v_type IS NULL OR p.post_type = v_type)
      AND (v_answered IS NULL OR (p.post_type = 'QUESTION' AND (p.accepted_comment_id IS NOT NULL) = v_answered))
      AND (v_sort IS DISTINCT FROM 'unanswered' OR (p.post_type = 'QUESTION' AND p.accepted_comment_id IS NULL))
      AND (v_search IS NULL OR strpos(lower(p.title), v_search) > 0 OR strpos(lower(p.content_body), v_search) > 0)
  ), paged AS (
    SELECT id, row_number() OVER (ORDER BY
      CASE WHEN v_sort = 'hot' THEN upvote_count END DESC,
      CASE WHEN v_sort = 'hot' THEN comment_count END DESC, created_at DESC, id DESC) AS ord
    FROM matches ORDER BY ord LIMIT v_limit OFFSET (v_page::bigint - 1) * v_limit
  )
  SELECT jsonb_build_object('items', COALESCE((SELECT jsonb_agg(public.m2_post_projection(p, p_viewer) ORDER BY x.ord)
      FROM paged x JOIN public.posts p USING (id)), '[]'::jsonb),
    'meta', jsonb_build_object('page', v_page, 'limit', v_limit, 'total', (SELECT count(*) FROM matches)))
  INTO v_data;
  RETURN v_data;
END;
$$;

CREATE FUNCTION public.m2_post_detail(p_post uuid, p_viewer uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT public.m2_post_projection(p, p_viewer) || jsonb_build_object('comments', COALESCE(
    (SELECT jsonb_agg(public.m2_comment_projection(c, p_viewer) ORDER BY c.created_at, c.id)
     FROM public.m2_visible_comments(p.id) c), '[]'::jsonb))
    FROM public.posts p WHERE p.id = p_post AND p.status = 'PUBLISHED';
$$;

CREATE FUNCTION public.m2_save_post(p_actor uuid, p_post uuid, p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE v public.posts%ROWTYPE; v_course_faculty uuid; v_role public.user_role;
  v_tags uuid[]; v_codes text[];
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
      SELECT faculty_id INTO v_course_faculty FROM public.courses WHERE id = v.course_id FOR SHARE;
      IF NOT FOUND THEN PERFORM public.m2_fail(404, 'COURSE_NOT_FOUND'); END IF;
    END IF;
    IF (v.feed_scope = 'CAMPUS' AND (v.faculty_id IS NOT NULL OR v.course_id IS NOT NULL))
      OR (v.feed_scope = 'DEPARTMENT' AND (v.faculty_id IS NULL OR v.course_id IS NOT NULL))
      OR (v.feed_scope = 'COURSE' AND (v.course_id IS NULL OR (v.faculty_id IS NOT NULL AND v.faculty_id <> v_course_faculty)))
    THEN PERFORM public.m2_fail(400, 'INVALID_POST_CONTEXT'); END IF;
    v.faculty_id := COALESCE(v.faculty_id, v_course_faculty);
    IF v.faculty_id IS NOT NULL AND NOT EXISTS (SELECT FROM public.faculties WHERE id = v.faculty_id) THEN
      PERFORM public.m2_fail(404, 'FACULTY_NOT_FOUND');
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
    DELETE FROM public.post_course_tags t WHERE t.post_id = v.id
      AND NOT (t.course_id = ANY(v_tags) OR t.course_id IS NOT DISTINCT FROM v.course_id);
  END IF;
  -- Preserve existing tags on a partial edit. Include primary context and valid academic hashtags.
  v_codes := ARRAY(SELECT DISTINCT upper(m[1]) FROM regexp_matches(v.title || ' ' || v.content_body,
    '#([A-Z]{2,4}[0-9]{3,4}[A-Z]?)(?![[:alnum:]_])', 'gi') m);
  INSERT INTO public.post_course_tags(post_id, course_id)
    SELECT v.id, c.id FROM public.courses c
    WHERE c.id = v.course_id OR c.id = ANY(v_tags) OR c.code = ANY(v_codes)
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

-- All existing post/comment M2 mutations and moderation acquire the same parent post lock first.
CREATE FUNCTION public.m2_refresh_thread(p_post uuid, p_clear boolean DEFAULT false) RETURNS void
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE v_keep uuid;
BEGIN
  IF NOT p_clear THEN
    SELECT c.id INTO v_keep FROM public.posts p JOIN public.comments c ON c.id = p.accepted_comment_id
      WHERE p.id = p_post AND p.status = 'PUBLISHED' AND p.post_type = 'QUESTION'
        AND c.post_id = p.id AND c.status = 'PUBLISHED' AND c.parent_comment_id IS NULL AND c.author_id <> p.author_id;
  END IF;
  UPDATE public.comments SET is_accepted = false WHERE post_id = p_post AND is_accepted AND id IS DISTINCT FROM v_keep;
  UPDATE public.comments SET is_accepted = true WHERE id = v_keep AND NOT is_accepted;
  UPDATE public.posts SET accepted_comment_id = v_keep,
    comment_count = (SELECT count(*) FROM public.m2_visible_comments(p_post)) WHERE id = p_post;
END;
$$;

CREATE FUNCTION public.m2_remove_own_post(p_actor uuid, p_post uuid) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE v public.posts%ROWTYPE;
BEGIN
  PERFORM public.m2_actor(p_actor);
  SELECT * INTO v FROM public.posts WHERE id = p_post FOR UPDATE;
  IF NOT FOUND THEN PERFORM public.m2_fail(404, 'POST_NOT_FOUND'); END IF;
  IF v.author_id <> p_actor THEN
    IF v.status <> 'PUBLISHED' THEN PERFORM public.m2_fail(404, 'POST_NOT_FOUND'); END IF;
    PERFORM public.m2_fail(403, 'POST_OWNER_REQUIRED');
  END IF;
  IF v.owner_removed_at IS NULL THEN
    IF v.status <> 'PUBLISHED' THEN PERFORM public.m2_fail(404, 'POST_NOT_FOUND'); END IF;
    UPDATE public.posts SET status = 'DELETED', owner_removed_at = now() WHERE id = p_post;
    PERFORM public.m2_refresh_thread(p_post, true);
  END IF;
  RETURN jsonb_build_object('postId', p_post);
END;
$$;

CREATE FUNCTION public.m2_create_comment(p_actor uuid, p_post uuid, p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE v_post public.posts%ROWTYPE; v public.comments%ROWTYPE; v_parent uuid := (p_input->>'parentCommentId')::uuid;
BEGIN
  PERFORM public.m2_actor(p_actor);
  SELECT * INTO v_post FROM public.posts WHERE id = p_post FOR UPDATE;
  IF NOT FOUND OR v_post.status <> 'PUBLISHED' THEN PERFORM public.m2_fail(404, 'POST_NOT_FOUND'); END IF;
  IF v_parent IS NOT NULL AND NOT public.m2_comment_visible(p_post, v_parent) THEN
    PERFORM public.m2_fail(404, 'PARENT_COMMENT_NOT_FOUND');
  END IF;
  INSERT INTO public.comments(post_id, author_id, parent_comment_id, content_body, has_latex, has_code, is_anonymous)
  VALUES (p_post, p_actor, v_parent, p_input->>'contentBody', (p_input->>'hasLatex')::boolean,
    (p_input->>'hasCode')::boolean, (p_input->>'isAnonymous')::boolean) RETURNING * INTO v;
  UPDATE public.posts SET comment_count = comment_count + 1 WHERE id = p_post;
  RETURN jsonb_build_object('comment', public.m2_comment_projection(v, p_actor),
    'recipient', CASE WHEN v_post.author_id <> p_actor THEN v_post.author_id END);
END;
$$;

CREATE FUNCTION public.m2_vote(p_actor uuid, p_type public.vote_target_type, p_target uuid,
  p_vote public.vote_type, p_set boolean) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE v_post uuid; v_author uuid; v_old public.vote_type; u int; d int; h int;
BEGIN
  PERFORM public.m2_actor(p_actor);
  v_post := CASE WHEN p_type = 'POST' THEN p_target ELSE (SELECT post_id FROM public.comments WHERE id = p_target) END;
  SELECT author_id INTO v_author FROM public.posts WHERE id = v_post AND status = 'PUBLISHED' FOR UPDATE;
  IF NOT FOUND THEN PERFORM public.m2_fail(404, 'VOTE_TARGET_NOT_FOUND'); END IF;
  IF p_type = 'COMMENT' THEN
    IF NOT public.m2_comment_visible(v_post, p_target) THEN PERFORM public.m2_fail(404, 'VOTE_TARGET_NOT_FOUND'); END IF;
    SELECT author_id INTO v_author FROM public.comments WHERE id = p_target;
  END IF;
  IF v_author = p_actor THEN PERFORM public.m2_fail(403, 'SELF_VOTE_FORBIDDEN'); END IF;
  SELECT vote_type INTO v_old FROM public.votes WHERE user_id = p_actor AND target_type = p_type AND target_id = p_target;
  IF NOT p_set AND p_vote = v_old THEN p_vote := NULL; END IF;
  IF v_old IS DISTINCT FROM p_vote THEN
    IF p_vote IS NULL THEN
      DELETE FROM public.votes WHERE user_id = p_actor AND target_type = p_type AND target_id = p_target;
    ELSE
      INSERT INTO public.votes(user_id, target_type, target_id, vote_type) VALUES (p_actor, p_type, p_target, p_vote)
        ON CONFLICT ON CONSTRAINT uq_user_target_vote DO UPDATE SET vote_type = EXCLUDED.vote_type;
    END IF;
    IF p_vote IN ('UPVOTE','HELPFUL') THEN
      PERFORM public.m2_record_karma(v_author, p_actor, 'POST_OR_COMMENT_UPVOTED', 2, p_type::text, p_target::text);
    END IF;
  END IF;
  SELECT count(*) FILTER (WHERE vote_type = 'UPVOTE'), count(*) FILTER (WHERE vote_type = 'DOWNVOTE'),
    count(*) FILTER (WHERE vote_type = 'HELPFUL') INTO u,d,h
    FROM public.votes WHERE target_type = p_type AND target_id = p_target;
  IF p_type = 'POST' THEN
    UPDATE public.posts SET upvote_count = u, downvote_count = d, helpful_count = h WHERE id = p_target;
  ELSE
    UPDATE public.comments SET upvote_count = u, downvote_count = d, helpful_count = h WHERE id = p_target;
  END IF;
  RETURN jsonb_build_object('targetId', p_target, 'targetType', p_type, 'currentVote', p_vote,
    'upvote_count', u, 'downvote_count', d, 'helpful_count', h);
END;
$$;

CREATE FUNCTION public.m2_accept_answer(p_actor uuid, p_post uuid, p_comment uuid) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE v public.posts%ROWTYPE; v_answer uuid; v_notify uuid; v_delta int := 0;
BEGIN
  PERFORM public.m2_actor(p_actor);
  SELECT * INTO v FROM public.posts WHERE id = p_post FOR UPDATE;
  IF NOT FOUND OR v.status <> 'PUBLISHED' THEN PERFORM public.m2_fail(404, 'POST_NOT_FOUND'); END IF;
  IF v.author_id <> p_actor THEN PERFORM public.m2_fail(403, 'POST_OWNER_REQUIRED'); END IF;
  IF v.post_type <> 'QUESTION' THEN PERFORM public.m2_fail(400, 'NOT_A_QUESTION'); END IF;
  IF p_comment IS NOT NULL THEN
    SELECT author_id INTO v_answer FROM public.comments
      WHERE id = p_comment AND post_id = p_post AND status = 'PUBLISHED' AND parent_comment_id IS NULL;
    IF NOT FOUND THEN PERFORM public.m2_fail(404, 'ANSWER_NOT_FOUND'); END IF;
    IF v_answer = p_actor THEN PERFORM public.m2_fail(403, 'SELF_ACCEPT_FORBIDDEN'); END IF;
  END IF;
  IF v.accepted_comment_id IS DISTINCT FROM p_comment THEN
    UPDATE public.comments SET is_accepted = false WHERE id = v.accepted_comment_id;
    UPDATE public.comments SET is_accepted = true WHERE id = p_comment;
    UPDATE public.posts SET accepted_comment_id = p_comment WHERE id = p_post;
    IF p_comment IS NOT NULL THEN
      v_delta := public.m2_record_karma(v_answer, p_actor, 'ANSWER_ACCEPTED', 15, 'COMMENT', p_comment::text);
      INSERT INTO public.m2_answer_notice_claims VALUES (p_comment) ON CONFLICT DO NOTHING;
      IF FOUND THEN v_notify := v_answer; END IF;
    END IF;
  END IF;
  RETURN jsonb_build_object('postId', p_post, 'acceptedCommentId', p_comment, 'karmaAwarded', v_delta,
    'recipient', v_notify, 'anonymousActor', v.is_anonymous);
END;
$$;

CREATE FUNCTION public.m2_follows(p_actor uuid, p_code text, p_follow boolean) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE v_course uuid;
BEGIN
  PERFORM public.m2_actor(p_actor);
  IF p_code IS NULL THEN
    RETURN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.id, 'code', c.code, 'name', c.name,
      'faculty_id', c.faculty_id, 'credits', c.credits, 'available', true) ORDER BY c.code), '[]'::jsonb)
      FROM public.course_follows f JOIN public.courses c ON c.id = f.course_id WHERE f.user_id = p_actor);
  END IF;
  SELECT id INTO v_course FROM public.courses WHERE code = p_code FOR KEY SHARE;
  IF NOT FOUND AND p_follow THEN PERFORM public.m2_fail(404, 'COURSE_NOT_FOUND'); END IF;
  IF p_follow THEN
    INSERT INTO public.course_follows(user_id, course_id) VALUES (p_actor, v_course) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.course_follows WHERE user_id = p_actor AND course_id = v_course;
  END IF;
  RETURN jsonb_build_object('courseCode', p_code, 'followed', p_follow);
END;
$$;

CREATE FUNCTION public.m2_refresh_review_aggregate(p_course uuid, p_lecturer uuid) RETURNS jsonb
LANGUAGE sql SET search_path = pg_catalog, public AS $$
  INSERT INTO public.course_review_aggregates AS a
    (course_id, lecturer_id, total_reviews, avg_difficulty, avg_workload, avg_fairness, avg_teaching, avg_reading_load)
  SELECT p_course, p_lecturer, count(*), COALESCE(avg(difficulty_score),0), COALESCE(avg(workload_score),0),
    COALESCE(avg(grading_fairness_score),0), COALESCE(avg(teaching_quality_score),0), COALESCE(avg(reading_load_score),0)
  FROM public.course_reviews
  WHERE course_id = p_course AND status = 'PUBLISHED' AND (p_lecturer IS NULL OR lecturer_id = p_lecturer)
  ON CONFLICT ON CONSTRAINT uq_course_lecturer_aggregate DO UPDATE
  SET total_reviews = EXCLUDED.total_reviews, avg_difficulty = EXCLUDED.avg_difficulty, avg_workload = EXCLUDED.avg_workload,
    avg_fairness = EXCLUDED.avg_fairness, avg_teaching = EXCLUDED.avg_teaching, avg_reading_load = EXCLUDED.avg_reading_load,
    updated_at = now()
  RETURNING to_jsonb(a) - 'id' - 'course_id' - 'lecturer_id' - 'updated_at';
$$;

CREATE FUNCTION public.m2_lecturer_projection(l public.lecturers) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT jsonb_build_object('id', l.id, 'full_name', l.full_name, 'faculty_id', l.faculty_id, 'academic_title', l.academic_title);
$$;

CREATE FUNCTION public.m2_review_projection(r public.course_reviews) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT to_jsonb(r) || jsonb_build_object('profile', public.m2_author(r.author_id, r.is_anonymous),
    'lecturer', (SELECT public.m2_lecturer_projection(l) FROM public.lecturers l WHERE l.id = r.lecturer_id));
$$;

CREATE FUNCTION public.m2_review_aggregate(p_course uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT COALESCE((SELECT to_jsonb(a) - 'id' - 'course_id' - 'lecturer_id' - 'updated_at'
    FROM public.course_review_aggregates a WHERE course_id = p_course AND lecturer_id IS NULL),
    '{"total_reviews":0,"avg_difficulty":0,"avg_workload":0,"avg_fairness":0,"avg_teaching":0,"avg_reading_load":0}'::jsonb);
$$;

CREATE FUNCTION public.m2_course_projection(c public.courses) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT (to_jsonb(c) - 'created_at' - 'updated_at') || jsonb_build_object('faculty',
    (SELECT jsonb_build_object('id', id, 'code', code, 'name', name) FROM public.faculties WHERE id = c.faculty_id));
$$;

CREATE FUNCTION public.m2_review_directory(p_faculty uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT jsonb_build_object('courses', COALESCE((SELECT jsonb_agg(public.m2_course_projection(c)
    || jsonb_build_object('aggregate', public.m2_review_aggregate(c.id)) ORDER BY c.code) FROM public.courses c
    WHERE p_faculty IS NULL OR c.faculty_id = p_faculty), '[]'::jsonb),
    'lecturers', COALESCE((SELECT jsonb_agg(public.m2_lecturer_projection(l) || jsonb_build_object('faculty',
      jsonb_build_object('id', f.id, 'code', f.code, 'name', f.name)) ORDER BY l.full_name, l.id)
      FROM public.lecturers l JOIN public.faculties f ON f.id = l.faculty_id
      WHERE p_faculty IS NULL OR l.faculty_id = p_faculty), '[]'::jsonb));
$$;

CREATE FUNCTION public.m2_review_detail(p_code text) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
  SELECT jsonb_build_object('course', public.m2_course_projection(c), 'aggregate', public.m2_review_aggregate(c.id),
    'reviews', COALESCE((SELECT jsonb_agg(public.m2_review_projection(r) ORDER BY r.created_at DESC, r.id DESC)
      FROM public.course_reviews r WHERE r.course_id = c.id AND r.status = 'PUBLISHED'), '[]'::jsonb),
    'lecturers', COALESCE((SELECT jsonb_agg(public.m2_lecturer_projection(l) ORDER BY l.full_name, l.id)
      FROM public.lecturers l WHERE l.faculty_id = c.faculty_id), '[]'::jsonb))
  FROM public.courses c WHERE c.code = p_code;
$$;

CREATE FUNCTION public.m2_create_review(p_actor uuid, p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE v_course uuid := (p_input->>'courseId')::uuid; v_lecturer uuid := (p_input->>'lecturerId')::uuid;
  v public.course_reviews%ROWTYPE; v_faculty uuid; v_aggregate jsonb;
BEGIN
  PERFORM public.m2_actor(p_actor);
  SELECT faculty_id INTO v_faculty FROM public.courses WHERE id = v_course FOR UPDATE;
  IF NOT FOUND THEN PERFORM public.m2_fail(404, 'COURSE_NOT_FOUND'); END IF;
  IF v_lecturer IS NOT NULL AND NOT EXISTS (SELECT FROM public.lecturers WHERE id = v_lecturer AND faculty_id = v_faculty)
    THEN PERFORM public.m2_fail(404, 'LECTURER_NOT_FOUND'); END IF;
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

-- Lock resource root first, then read/update target and reports. Review mutations share the course lock.
CREATE FUNCTION public.m2_moderation_target(p_type text, p_target uuid)
RETURNS TABLE(author_id uuid, status public.content_status, visible boolean)
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE v_root uuid;
BEGIN
  CASE p_type
    WHEN 'POST' THEN
      RETURN QUERY SELECT p.author_id, p.status, p.status = 'PUBLISHED' FROM public.posts p WHERE id = p_target FOR UPDATE;
    WHEN 'COMMENT' THEN
      SELECT c.post_id INTO v_root FROM public.comments c WHERE id = p_target;
      PERFORM FROM public.posts WHERE id = v_root FOR UPDATE;
      RETURN QUERY SELECT c.author_id, c.status, public.m2_comment_visible(v_root, c.id)
        FROM public.comments c WHERE c.id = p_target;
    WHEN 'COURSE_REVIEW' THEN
      SELECT r.course_id INTO v_root FROM public.course_reviews r WHERE id = p_target;
      PERFORM FROM public.courses WHERE id = v_root FOR UPDATE;
      RETURN QUERY SELECT r.author_id, r.status, r.status = 'PUBLISHED' FROM public.course_reviews r WHERE id = p_target;
    ELSE PERFORM public.m2_fail(400, 'INVALID_REPORT_TARGET');
  END CASE;
END;
$$;

CREATE FUNCTION public.m2_set_moderation_status(p_type text, p_target uuid, p_status public.content_status)
RETURNS boolean LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE v_root uuid; v_lecturer uuid;
BEGIN
  -- No staff restore resurrects owner removal or a confirmed deletion. Undo of a hide is allowed.
  CASE p_type
    WHEN 'POST' THEN
      UPDATE public.posts SET status = p_status
        WHERE id = p_target AND status <> p_status AND owner_removed_at IS NULL AND status <> 'DELETED' RETURNING id INTO v_root;
      IF v_root IS NOT NULL THEN PERFORM public.m2_refresh_thread(v_root); END IF;
    WHEN 'COMMENT' THEN
      UPDATE public.comments SET status = p_status
        WHERE id = p_target AND status <> p_status AND status <> 'DELETED' RETURNING post_id INTO v_root;
      IF v_root IS NOT NULL THEN PERFORM public.m2_refresh_thread(v_root); END IF;
    WHEN 'COURSE_REVIEW' THEN
      UPDATE public.course_reviews SET status = p_status
        WHERE id = p_target AND status <> p_status AND status <> 'DELETED' RETURNING course_id, lecturer_id INTO v_root, v_lecturer;
      IF v_root IS NOT NULL THEN
        PERFORM public.m2_refresh_review_aggregate(v_root, NULL);
        IF v_lecturer IS NOT NULL THEN PERFORM public.m2_refresh_review_aggregate(v_root, v_lecturer); END IF;
      END IF;
    ELSE PERFORM public.m2_fail(400, 'INVALID_REPORT_TARGET');
  END CASE;
  RETURN v_root IS NOT NULL;
END;
$$;

CREATE FUNCTION public.m2_submit_report(p_actor uuid, p_type text, p_target uuid, p_reason text,
  p_description text, p_default_threshold int) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE v record; v_report public.content_reports%ROWTYPE; v_count int; v_threshold int;
  v_enabled boolean; v_hidden boolean := false;
BEGIN
  PERFORM public.m2_actor(p_actor);
  SELECT * INTO v FROM public.m2_moderation_target(p_type, p_target);
  IF NOT FOUND OR NOT v.visible THEN PERFORM public.m2_fail(404, 'REPORT_TARGET_NOT_FOUND'); END IF;
  INSERT INTO public.content_reports(reporter_id, target_type, target_id, reason_code, description)
    VALUES (p_actor, p_type, p_target::text, p_reason, p_description)
    ON CONFLICT ON CONSTRAINT uq_content_reports_reporter_target DO NOTHING RETURNING * INTO v_report;
  IF NOT FOUND THEN PERFORM public.m2_fail(409, 'DUPLICATE_REPORT'); END IF;
  SELECT threshold_count, is_enabled INTO v_threshold, v_enabled FROM public.auto_mod_settings WHERE reason_code = p_reason;
  SELECT count(*) INTO v_count FROM public.content_reports WHERE target_type = p_type AND target_id = p_target::text
    AND status = 'PENDING' AND reason_code = p_reason;
  IF COALESCE(v_enabled, true) AND v_count >= COALESCE(v_threshold, p_default_threshold) THEN
    v_hidden := public.m2_set_moderation_status(p_type, p_target, 'HIDDEN_PENDING_REVIEW');
    IF v_hidden THEN
      INSERT INTO public.moderation_actions(target_user_id, target_type, target_id, action_taken, reason)
        VALUES (v.author_id, p_type, p_target::text, 'AUTO_HIDE', 'Threshold reached: ' || p_reason);
    END IF;
  END IF;
  RETURN jsonb_build_object('report', to_jsonb(v_report), 'autoHidden', v_hidden, 'currentReportCount', v_count,
    'recipient', CASE WHEN v_hidden THEN v.author_id END);
END;
$$;

CREATE FUNCTION public.m2_moderate(p_actor uuid, p_type text, p_target uuid, p_resolution text,
  p_action text, p_reason text) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE v record; v_count int := 0; v_changed boolean := false;
  v_action public.moderation_actions%ROWTYPE; v_delta int := 0;
BEGIN
  PERFORM public.m2_actor(p_actor, true);
  SELECT * INTO v FROM public.m2_moderation_target(p_type, p_target);
  IF NOT FOUND THEN PERFORM public.m2_fail(404, 'REPORT_TARGET_NOT_FOUND'); END IF;
  IF p_resolution IS NOT NULL THEN
    UPDATE public.content_reports SET status = p_resolution, reviewed_by = p_actor, reviewed_at = now()
      WHERE target_type = p_type AND target_id = p_target::text AND status = 'PENDING';
    GET DIAGNOSTICS v_count = ROW_COUNT;
  END IF;
  IF p_resolution = 'RESOLVED_DISMISSED' AND v_count > 0 AND v.status = 'HIDDEN_PENDING_REVIEW' THEN
    v_changed := public.m2_set_moderation_status(p_type, p_target, 'PUBLISHED');
    p_action := 'RESTORE_CONTENT';
  ELSIF (p_resolution = 'RESOLVED_REMOVED' AND v_count > 0) OR (p_resolution IS NULL AND p_action = 'DELETE_CONTENT') THEN
    v_changed := public.m2_set_moderation_status(p_type, p_target, 'DELETED');
    IF v_changed THEN
      v_delta := public.m2_record_karma(v.author_id, p_actor, 'CONTENT_REMOVED_VIOLATION', -20, p_type, p_target::text);
    END IF;
    p_action := 'DELETE_CONTENT';
  END IF;
  IF v_changed THEN
    INSERT INTO public.moderation_actions(moderator_id, target_user_id, target_type, target_id, action_taken, reason)
      VALUES (p_actor, v.author_id, p_type, p_target::text, p_action, COALESCE(p_reason, 'Moderation decision'))
      RETURNING * INTO v_action;
  END IF;
  RETURN jsonb_build_object('resolvedCount', v_count,
    'actionTaken', CASE WHEN NOT v_changed THEN 'UPDATED' WHEN p_action = 'DELETE_CONTENT' THEN 'DELETED' ELSE 'RESTORED' END,
    'action', CASE WHEN v_changed THEN to_jsonb(v_action) ELSE NULL END,
    'recipient', CASE WHEN v_changed AND p_action = 'DELETE_CONTENT' THEN v.author_id ELSE NULL END,
    'karmaDelta', v_delta);
END;
$$;

-- Reconcile derived values without deleting history or issuing (or reversing) rewards.
WITH counts AS (
  SELECT target_type, target_id, count(*) FILTER (WHERE vote_type = 'UPVOTE') AS u,
    count(*) FILTER (WHERE vote_type = 'DOWNVOTE') AS d, count(*) FILTER (WHERE vote_type = 'HELPFUL') AS h
  FROM public.votes GROUP BY target_type, target_id
)
UPDATE public.posts p SET upvote_count = COALESCE(k.u,0), downvote_count = COALESCE(k.d,0), helpful_count = COALESCE(k.h,0)
FROM public.posts x LEFT JOIN counts k ON k.target_type = 'POST' AND k.target_id = x.id WHERE p.id = x.id;
WITH counts AS (
  SELECT target_type, target_id, count(*) FILTER (WHERE vote_type = 'UPVOTE') AS u,
    count(*) FILTER (WHERE vote_type = 'DOWNVOTE') AS d, count(*) FILTER (WHERE vote_type = 'HELPFUL') AS h
  FROM public.votes GROUP BY target_type, target_id
)
UPDATE public.comments c SET upvote_count = COALESCE(k.u,0), downvote_count = COALESCE(k.d,0), helpful_count = COALESCE(k.h,0)
FROM public.comments x LEFT JOIN counts k ON k.target_type = 'COMMENT' AND k.target_id = x.id WHERE c.id = x.id;
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT id FROM public.posts LOOP
    PERFORM public.m2_refresh_thread(r.id);
  END LOOP;
  FOR r IN SELECT course_id, lecturer_id FROM public.course_reviews WHERE lecturer_id IS NOT NULL
    UNION SELECT course_id, lecturer_id FROM public.course_review_aggregates
    UNION SELECT DISTINCT course_id, NULL::uuid FROM public.course_reviews
  LOOP
    PERFORM public.m2_refresh_review_aggregate(r.course_id, r.lecturer_id);
  END LOOP;
END;
$$;
CREATE UNIQUE INDEX m2_one_accepted_comment ON public.comments(post_id) WHERE is_accepted;

REVOKE ALL ON public.posts, public.comments, public.post_attachments, public.post_course_tags,
  public.votes, public.course_reviews, public.course_review_aggregates, public.course_follows,
  public.m2_answer_notice_claims, public.content_reports, public.moderation_actions FROM PUBLIC, anon, authenticated;
-- Existing Supabase deployments may also have column grants independent of table grants.
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT c.relname, string_agg(quote_ident(a.attname), ',') AS columns
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
    WHERE n.nspname = 'public' AND c.relname IN ('posts','comments','post_attachments','post_course_tags',
      'votes','course_reviews','course_review_aggregates','course_follows','m2_answer_notice_claims','content_reports','moderation_actions')
    GROUP BY c.relname
  LOOP
    EXECUTE format('REVOKE ALL (%s) ON public.%I FROM PUBLIC, anon, authenticated', t.columns, t.relname);
  END LOOP;
END;
$$;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.posts, public.comments, public.post_attachments,
  public.post_course_tags, public.votes, public.course_reviews, public.course_review_aggregates,
  public.course_follows, public.m2_answer_notice_claims, public.content_reports, public.moderation_actions TO service_role;

DO $$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS signature, p.proname FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public' AND left(p.proname,3) = 'm2_'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f.signature);
  END LOOP;
END;
$$;
NOTIFY pgrst, 'reload schema';
COMMIT;
