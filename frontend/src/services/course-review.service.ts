import { apiRequest, apiRequestWithMeta } from './api.client';
import {
  CourseAggregateMetrics,
  CourseReviewItem,
  CourseWithAggregate,
  LecturerItem,
} from '../types/course-review.types';
import { PostItem } from '../types/feed.types';

interface ForumFilters {
  courseCode?: string; q?: string; onlyAccepted?: boolean; answered?: boolean;
  page?: number; limit?: number; sort?: 'new' | 'hot';
}
function searchSubjectForumPage(params: ForumFilters) {
  const qs = new URLSearchParams();
  if (params.courseCode !== undefined) qs.set('courseCode', params.courseCode);
  if (params.q) qs.set('q', params.q);
  if (params.onlyAccepted) qs.set('onlyAccepted', 'true');
  if (params.answered !== undefined) qs.set('answered', String(params.answered));
  if (params.page !== undefined) qs.set('page', String(params.page));
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.sort) qs.set('sort', params.sort);
  return apiRequestWithMeta<PostItem[]>(`/course-reviews/forum/search${qs.size ? `?${qs}` : ''}`);
}

export const courseReviewService = {
  getDirectory(facultyId?: string) {
    const qs = facultyId ? `?facultyId=${encodeURIComponent(facultyId)}` : '';
    return apiRequest<{
      courses: CourseWithAggregate[];
      lecturers: LecturerItem[];
    }>(`/course-reviews/directory${qs}`);
  },

  getCourseReviewDetail(courseCode: string) {
    return apiRequest<{
      course: {
        id: string;
        code: string;
        name: string;
        credits: number;
        description: string | null;
        faculty?: { id: string; code: string; name: string };
      };
      aggregate: CourseAggregateMetrics;
      lecturers: LecturerItem[];
      reviews: CourseReviewItem[];
    }>(`/course-reviews/courses/${encodeURIComponent(courseCode)}`);
  },

  createReview(payload: {
    courseId: string;
    lecturerId?: string | null;
    semester: string;
    difficultyScore: number;
    workloadScore: number;
    gradingFairnessScore: number;
    teachingQualityScore: number;
    readingLoadScore: number;
    reviewContent: string;
    tipsForJunior?: string | null;
    expectedGrade?: string | null;
    isAnonymous?: boolean;
  }) {
    return apiRequest<{
      review: CourseReviewItem;
      aggregate: CourseAggregateMetrics;
    }>('/course-reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  searchSubjectForumPage,
  searchSubjectForum: (params: ForumFilters) => searchSubjectForumPage(params).then(result => result.data),
};
