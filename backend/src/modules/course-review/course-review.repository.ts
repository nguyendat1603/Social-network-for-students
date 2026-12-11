import { communityRpc } from '../feed/feed.repository';

type Profile = { full_name?: string; avatar_url?: string | null; anonymous_handle?: string };
export interface RawReview extends Record<string, unknown> { profile?: Profile }
export interface ReviewDetail { course: unknown; aggregate: unknown; lecturers: unknown; reviews: RawReview[] }

export const courseReviewRepository = {
  listDirectory: (facultyId?: string) => communityRpc('m2_review_directory', { p_faculty: facultyId ?? null }),
  getDetail: (code: string) => communityRpc<ReviewDetail | null>('m2_review_detail', { p_code: code }),
  create: (authorId: string, input: unknown) => communityRpc<{ review: RawReview; aggregate: unknown }>(
    'm2_create_review', { p_actor: authorId, p_input: input }),
};
