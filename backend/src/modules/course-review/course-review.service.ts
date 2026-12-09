import { supabase } from '../../database';
import { AuthorViewer, sanitizeAnonymousAuthor } from '../../common/middlewares/anonymous-context.middleware';
import { courseReviewRepository } from './course-review.repository';
import {
  CreateCourseReviewInput,
  SubjectForumSearchQuery,
} from './course-review.types';
import { lecturerReviewService } from './services/lecturer-review.service';
import { subjectForumSearchService } from './services/subject-forum-search.service';

export class CourseReviewService {
  async listDirectory(facultyId?: string) {
    const [courses, lecturers] = await Promise.all([
      courseReviewRepository.listCoursesWithAggregates(facultyId),
      courseReviewRepository.listLecturers(facultyId),
    ]);

    return { courses, lecturers };
  }

  async getCourseReviewDetail(courseCode: string, viewer?: AuthorViewer) {
    const { course, aggregate, reviews, lecturers } =
      await courseReviewRepository.findCourseReviewsByCode(courseCode);

    const authorIds = Array.from(new Set(reviews.map((r) => r.author_id)));
    const profileMap = new Map<string, Record<string, any>>();

    if (authorIds.length > 0) {
      const { data: profiles } = await supabase
        .from('academic_profiles')
        .select('*')
        .in('user_id', authorIds);
      for (const p of profiles || []) {
        profileMap.set(p.user_id, p);
      }
    }

    const sanitizedReviews = reviews.map((rev) => {
      const profile = profileMap.get(rev.author_id);
      return sanitizeAnonymousAuthor(rev, profile, viewer);
    });

    return {
      course,
      aggregate,
      lecturers,
      reviews: sanitizedReviews,
    };
  }

  async createReview(
    authorId: string,
    input: CreateCourseReviewInput,
    viewer?: AuthorViewer
  ) {
    return lecturerReviewService.createReview(authorId, input, viewer);
  }

  async searchSubjectForum(
    query: SubjectForumSearchQuery,
    viewer?: AuthorViewer
  ) {
    return subjectForumSearchService.searchSubjectQuestions(query, viewer);
  }
}

export const courseReviewService = new CourseReviewService();
