import { sanitizeAnonymousAuthor } from '../../common/middlewares/anonymous-context.middleware';
import { AppError } from '../../common/utils/response.util';
import { courseReviewRepository, RawReview } from './course-review.repository';
import { CreateCourseReviewInput } from './course-review.types';

function reviewDto({ profile, ...review }: RawReview) {
  return { ...sanitizeAnonymousAuthor(review, profile),
    permissions: { canEdit: false, canDelete: false, canAcceptAnswer: false } };
}

export const courseReviewService = {
  listDirectory: courseReviewRepository.listDirectory,

  async getCourseReviewDetail(code: string) {
    const result = await courseReviewRepository.getDetail(code);
    if (!result) throw new AppError('Không tìm thấy học phần.', 404, 'COURSE_NOT_FOUND');
    return { ...result, reviews: result.reviews.map(reviewDto) };
  },

  async createReview(authorId: string, input: CreateCourseReviewInput) {
    const result = await courseReviewRepository.create(authorId, input);
    return { ...result, review: reviewDto(result.review) };
  },
};
