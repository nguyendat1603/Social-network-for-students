import { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../common/utils/response.util';
import { courseReviewService } from './course-review.service';
import { createCourseReviewSchema } from './course-review.validation';
import { courseCodeSchema, forumFilterSchema, uuidSchema } from '../feed/feed.validation';
import { feedService } from '../feed/feed.service';

export class CourseReviewController {
  async listDirectory(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const facultyId = uuidSchema.optional().parse(req.query.facultyId);
      const result = await courseReviewService.listDirectory(facultyId);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }

  async getCourseDetail(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const courseCode = courseCodeSchema.parse(req.params.courseCode);
      const detail = await courseReviewService.getCourseReviewDetail(courseCode);
      sendSuccess(res, detail);
    } catch (err) {
      next(err);
    }
  }

  async createReview(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const input = createCourseReviewSchema.parse(req.body);
      const result = await courseReviewService.createReview(req.user!.userId, input);
      sendSuccess(res, result, null, 201);
    } catch (err) {
      next(err);
    }
  }

  async searchForum(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const { onlyAccepted, ...filter } = forumFilterSchema.parse(req.query);
      const result = await feedService.listFeed({
        ...filter, postType: 'QUESTION', answered: filter.answered ?? (onlyAccepted ? true : undefined),
      }, req.user);
      sendSuccess(res, result.items, result.meta);
    } catch (err) {
      next(err);
    }
  }
}

export const courseReviewController = new CourseReviewController();
