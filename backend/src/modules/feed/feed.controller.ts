import { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../common/utils/response.util';
import { feedService } from './feed.service';
import { nestedCommentService } from './services/nested-comment.service';
import { courseCodeSchema, createCommentSchema, createPostSchema, feedFilterSchema, postReactionSchema, updatePostSchema,
  uuidSchema, voteSchema } from './feed.validation';

const handle = (run: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => { void run(req, res).catch(next); };
const postId = (req: Request) => uuidSchema.parse(req.params.postId);
const commentId = (req: Request) => uuidSchema.parse(req.params.commentId);
const vote = (type: 'POST' | 'COMMENT') => handle(async (req, res) => {
  const { voteType, set } = voteSchema.parse(req.body);
  return sendSuccess(res, await feedService.vote(req.user!.userId, type,
    type === 'POST' ? postId(req) : commentId(req), voteType, set));
});
const follows = (follow: boolean | null) => handle(async (req, res) => sendSuccess(res,
  await feedService.follows(req.user!.userId, follow === null ? null : courseCodeSchema.parse(req.params.courseCode), follow)));

export const feedController = {
  listFeed: handle(async (req, res) => {
    const { items, meta } = await feedService.listFeed(feedFilterSchema.parse(req.query), req.user);
    return sendSuccess(res, items, meta);
  }),
  getPostDetail: handle(async (req, res) => sendSuccess(res, await feedService.getPostDetail(postId(req), req.user))),
  createPost: handle(async (req, res) => sendSuccess(res,
    await feedService.savePost(req.user!, null, createPostSchema.parse(req.body)), null, 201)),
  updatePost: handle(async (req, res) => sendSuccess(res,
    await feedService.savePost(req.user!, postId(req), updatePostSchema.parse(req.body)))),
  removePost: handle(async (req, res) => sendSuccess(res, await feedService.removePost(req.user!, postId(req)))),
  votePost: vote('POST'),
  voteComment: vote('COMMENT'),
  togglePostReaction: handle(async (req, res) => {
    const { emoji } = postReactionSchema.parse(req.body);
    return sendSuccess(res, await feedService.toggleReaction(req.user!.userId, postId(req), emoji));
  }),
  createComment: handle(async (req, res) => sendSuccess(res,
    await nestedCommentService.createComment(postId(req), req.user!, createCommentSchema.parse(req.body)), null, 201)),
  acceptAnswer: handle(async (req, res) => sendSuccess(res,
    await nestedCommentService.markAcceptedAnswer(postId(req), commentId(req), req.user!.userId))),
  clearAnswer: handle(async (req, res) => sendSuccess(res,
    await nestedCommentService.markAcceptedAnswer(postId(req), null, req.user!.userId))),
  listFollows: follows(null),
  followCourse: follows(true),
  unfollowCourse: follows(false),
};
