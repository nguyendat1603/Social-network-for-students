-- ============================================================================
-- ADDITIVE MIGRATION: POST EMOJI REACTIONS
-- Run once on Supabase SQL Editor (with "No limit" selected), then run:
--   NOTIFY pgrst, 'reload schema';
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.post_reactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    emoji VARCHAR(16) NOT NULL CHECK (emoji IN ('👍', '❤️', '😂', '😮', '🔥', '👏')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_post_reaction_user UNIQUE (post_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_post_reactions_post_emoji
    ON public.post_reactions(post_id, emoji);

ALTER TABLE public.post_reactions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.post_reactions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.post_reactions TO service_role;
