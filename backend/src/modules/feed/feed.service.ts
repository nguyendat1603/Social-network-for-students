import { AuthorViewer, sanitizeAnonymousAuthor } from '../../common/middlewares/anonymous-context.middleware';
import { AppError } from '../../common/utils/response.util';
import { communityRpc, getPostReactionsMap, PostReactionsSummary, togglePostReaction } from './feed.repository';
import { PostReactionEmoji, VoteTargetType, VoteType } from './feed.types';
import { postEngineService } from './services/post-engine.service';
import { nestedCommentService, PublicComment, RawComment } from './services/nested-comment.service';
import { z } from 'zod';
import { createPostSchema, feedFilterSchema, updatePostSchema } from './feed.validation';

interface RawPost extends Record<string, unknown> {
  id: string;
  author_id: string;
  profile?: Parameters<typeof sanitizeAnonymousAuthor>[1];
  comments?: RawComment[];
}
type FeedQuery = z.output<typeof feedFilterSchema>;
type PostInput = z.output<typeof createPostSchema> | z.output<typeof updatePostSchema>;

function postDto(raw: RawPost, viewer?: AuthorViewer, reactions?: PostReactionsSummary) {
  const { profile, comments, ...post } = raw;
  const dto = {
    ...postEngineService.formatPostForClient(post, profile, viewer),
    reaction_counts: reactions?.counts ?? {},
    my_reaction: reactions?.myReaction ?? null,
  };
  return comments
    ? { ...dto, comments: nestedCommentService.thread(comments, viewer, dto.permissions.canAcceptAnswer) }
    : dto;
}

export const feedService = {
  async listFeed(filter: FeedQuery, viewer?: AuthorViewer) {
    const result = await communityRpc<{ items: RawPost[]; meta: { page: number; limit: number; total: number } }>(
      'm2_feed', { p_viewer: viewer?.userId ?? null, p_filter: filter });
    const postIds = result.items.map(row => row.id).filter(Boolean);
    const reactionsMap = await getPostReactionsMap(postIds, viewer?.userId ?? null);
    return { ...result, items: result.items.map(row => postDto(row, viewer, reactionsMap.get(row.id))) };
  },

  async savePost(actor: AuthorViewer, postId: string | null, input: PostInput) {
    const content = input.contentBody === undefined ? {} : preparedContent(input.contentBody, 5);
    const row = await communityRpc<RawPost>('m2_save_post', {
      p_actor: actor.userId, p_post: postId, p_input: { ...input, ...content },
    });
    const reactionsMap = await getPostReactionsMap([row.id], actor.userId);
    return postDto(row, actor, reactionsMap.get(row.id));
  },

  removePost(actor: AuthorViewer, postId: string) {
    return communityRpc<{ postId: string }>('m2_remove_own_post', { p_actor: actor.userId, p_post: postId });
  },

  async getPostDetail(postId: string, viewer?: AuthorViewer): Promise<ReturnType<typeof postDto> & { comments?: PublicComment[] }> {
    const post = await communityRpc<RawPost | null>('m2_post_detail', { p_post: postId, p_viewer: viewer?.userId ?? null });
    if (!post) throw new AppError('Không tìm thấy bài viết.', 404, 'POST_NOT_FOUND');
    const reactionsMap = await getPostReactionsMap([post.id], viewer?.userId ?? null);
    return postDto(post, viewer, reactionsMap.get(post.id));
  },

  vote(userId: string, targetType: VoteTargetType, targetId: string, vote: VoteType | null, set: boolean) {
    return communityRpc('m2_vote', { p_actor: userId, p_type: targetType, p_target: targetId, p_vote: vote, p_set: set });
  },

  toggleReaction(userId: string, postId: string, emoji: PostReactionEmoji) {
    return togglePostReaction(postId, userId, emoji);
  },

  follows(userId: string, courseCode: string | null = null, follow: boolean | null = null) {
    return communityRpc('m2_follows', { p_actor: userId, p_code: courseCode, p_follow: follow });
  },
};

export function preparedContent(content: string, min: number) {
  const { sanitizedBody, hasLatex, hasCode } = postEngineService.prepareAcademicContent(content);
  const contentBody = sanitizedBody.trim();
  if (contentBody.length < min) throw new AppError('Nội dung quá ngắn.', 400, 'INVALID_CONTENT');
  return { contentBody, hasLatex, hasCode };
}
