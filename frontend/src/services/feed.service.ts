import { apiRequest, apiRequestWithMeta } from './api.client';
import {
  CommentItem,
  FeedScope,
  PostItem,
  PostReactionEmoji,
  PostType,
  VoteType,
  FollowedCourse,
} from '../types/feed.types';

export interface AttachmentInput { fileUrl: string; fileName: string; fileType?: string; fileSize?: number }
export interface EditablePost { title: string; contentBody: string; attachments?: AttachmentInput[]; courseTagIds?: string[] }

export function hasNextPage(meta: Record<string, unknown> | null, page: number, limit: number, received: number) {
  return typeof meta?.total === 'number' ? page * limit < meta.total : received === limit;
}

export const feedService = {
  listPostsPage(params: {
    scope?: FeedScope; facultyId?: string; courseId?: string; courseCode?: string;
    postType?: PostType; sort?: 'new' | 'hot' | 'unanswered'; q?: string; page?: number; limit?: number;
    answered?: boolean;
  }) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) qs.set(key, String(value));
    });
    return apiRequestWithMeta<PostItem[]>(`/feed${qs.toString() ? `?${qs}` : ''}`);
  },
  listPosts(params: {
    scope?: FeedScope;
    facultyId?: string;
    courseId?: string;
    courseCode?: string;
    postType?: PostType;
    sort?: 'new' | 'hot' | 'unanswered';
    q?: string;
    page?: number;
    limit?: number;
    answered?: boolean;
  }) {
    return this.listPostsPage(params).then(result => result.data);
  },

  getPostDetail(postId: string) {
    return apiRequest<PostItem>(`/feed/posts/${postId}`);
  },

  createPost(payload: EditablePost & {
    feedScope: FeedScope;
    facultyId?: string | null;
    courseId?: string | null;
    postType: PostType;
    isAnonymous?: boolean;
  }) {
    return apiRequest<PostItem>('/feed/posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  votePost(postId: string, voteType: VoteType | null) {
    return apiRequest<{
      targetId: string;
      currentVote: VoteType | null;
      upvote_count: number;
      downvote_count: number;
      helpful_count: number;
    }>(`/feed/posts/${postId}/vote`, {
      method: 'POST',
      body: JSON.stringify({ voteType, set: true }),
    });
  },

  togglePostReaction(postId: string, emoji: PostReactionEmoji) {
    return apiRequest<{
      postId: string;
      myReaction: string | null;
      reactionCounts: Record<string, number>;
    }>(`/feed/posts/${postId}/reactions`, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    });
  },

  voteComment(commentId: string, voteType: VoteType | null) {
    return apiRequest<{
      targetId: string;
      currentVote: VoteType | null;
      upvote_count: number;
      downvote_count: number;
      helpful_count: number;
    }>(`/feed/comments/${commentId}/vote`, {
      method: 'POST',
      body: JSON.stringify({ voteType, set: true }),
    });
  },

  createComment(
    postId: string,
    payload: {
      parentCommentId?: string | null;
      contentBody: string;
      isAnonymous?: boolean;
    }
  ) {
    return apiRequest<CommentItem>(`/feed/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  acceptAnswer(postId: string, commentId: string) {
    return apiRequest<{
      postId: string;
      acceptedCommentId: string | null;
      karmaAwarded: number;
    }>(`/feed/posts/${postId}/comments/${commentId}/accept`, {
      method: 'PATCH',
    });
  },
  updatePost(postId: string, payload: Partial<EditablePost>) {
    return apiRequest<PostItem>(`/feed/posts/${postId}`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  deletePost(postId: string) {
    return apiRequest<{ postId: string }>(`/feed/posts/${postId}`, { method: 'DELETE' });
  },
  clearAcceptedAnswer(postId: string) {
    return apiRequest<{ postId: string; acceptedCommentId: null; karmaAwarded: number }>(`/feed/posts/${postId}/accepted-answer`, { method: 'DELETE' });
  },
  getFollowedCourses() {
    return apiRequest<FollowedCourse[]>('/feed/follows');
  },
  followCourse(code: string) {
    return apiRequest<{ courseCode: string; followed: boolean }>(`/feed/follows/${encodeURIComponent(code)}`, { method: 'PUT' });
  },
  unfollowCourse(code: string) {
    return apiRequest<{ courseCode: string; followed: boolean }>(`/feed/follows/${encodeURIComponent(code)}`, { method: 'DELETE' });
  },
};
