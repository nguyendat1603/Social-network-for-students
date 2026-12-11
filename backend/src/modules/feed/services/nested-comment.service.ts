import { AuthorViewer, sanitizeAnonymousAuthor } from '../../../common/middlewares/anonymous-context.middleware';
import { AppError } from '../../../common/utils/response.util';
import { realtimeNotificationService } from '../../communication/services/realtime-notification.service';
import { communityRpc } from '../feed.repository';
import { CreateCommentInput } from '../feed.types';
import { postEngineService } from './post-engine.service';

export interface RawComment extends Record<string, unknown> {
  id: string;
  author_id: string;
  is_anonymous: boolean;
  parent_comment_id: string | null;
  profile?: Parameters<typeof sanitizeAnonymousAuthor>[1];
}

function commentDto(raw: RawComment, viewer?: AuthorViewer, canSelect = false) {
  const { profile, ...comment } = raw;
  return {
    ...sanitizeAnonymousAuthor(comment, profile, viewer),
    id: comment.id,
    permissions: { canEdit: false, canDelete: false, canAcceptAnswer: false },
    viewerOwns: Boolean(viewer?.isVerifiedStudent && comment.author_id === viewer.userId),
    canBeAccepted: canSelect && !comment.parent_comment_id && comment.author_id !== viewer?.userId,
  };
}

export type PublicComment = ReturnType<typeof commentDto> & { replies: PublicComment[] };

async function notify(payload: Parameters<typeof realtimeNotificationService.dispatchNotification>[0]) {
  try {
    await realtimeNotificationService.dispatchNotification(payload);
  } catch {
    // Delivery is best effort. The committed action is not retried or reported as failed.
    console.warn('[academic-community] notification dispatch failed');
  }
}

export const nestedCommentService = {
  thread(rows: RawComment[], viewer?: AuthorViewer, canSelect = false) {
    const nodes = new Map<string, PublicComment>();
    for (const raw of rows) nodes.set(raw.id, { ...commentDto(raw, viewer, canSelect), replies: [] });
    const roots: PublicComment[] = [];
    for (const raw of rows) {
      const node = nodes.get(raw.id)!;
      if (!raw.parent_comment_id) roots.push(node);
      else nodes.get(raw.parent_comment_id)?.replies.push(node); // Never promote orphaned rows.
    }
    return roots;
  },

  async createComment(postId: string, actor: AuthorViewer, input: CreateCommentInput) {
    const { sanitizedBody, hasLatex, hasCode } = postEngineService.prepareAcademicContent(input.contentBody);
    if (!sanitizedBody.trim()) throw new AppError('Nội dung trống.', 400, 'INVALID_CONTENT');
    const { comment, recipient } = await communityRpc<{ comment: RawComment; recipient: string | null }>(
      'm2_create_comment', { p_actor: actor.userId, p_post: postId,
        p_input: { ...input, contentBody: sanitizedBody.trim(), hasLatex, hasCode } });
    if (recipient) await notify({
      recipientId: recipient, actorId: comment.is_anonymous ? null : actor.userId,
      type: 'POST_REPLY', title: 'Có bình luận mới', body: 'Bài viết của bạn có bình luận mới.',
      referenceUrl: `/feed/posts/${postId}`,
    });
    return commentDto(comment, actor);
  },

  async markAcceptedAnswer(postId: string, commentId: string | null, userId: string) {
    const { recipient, anonymousActor, ...result } = await communityRpc<{
      recipient: string | null; anonymousActor: boolean; postId: string;
      acceptedCommentId: string | null; karmaAwarded: number;
    }>('m2_accept_answer', { p_actor: userId, p_post: postId, p_comment: commentId });
    if (recipient) await notify({
      recipientId: recipient, actorId: anonymousActor ? null : userId, type: 'ANSWER_ACCEPTED',
      title: 'Câu trả lời được chấp nhận', body: 'Một câu trả lời của bạn đã được chọn.',
      referenceUrl: `/feed/posts/${postId}`,
    });
    return result;
  },
};
