import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MainLayout } from '../../../components/layout/MainLayout';
import { APP_ROUTES } from '../../../config/routes.config';
import { courseReviewService } from '../../../services/course-review.service';
import {
  CourseAggregateMetrics,
  CourseReviewItem,
  LecturerItem,
} from '../../../types/course-review.types';
import { CourseCriteriaRadarChart } from '../components/CourseCriteriaRadarChart';
import { LecturerReviewList } from '../components/LecturerReviewList';
import { WriteAnonymousReviewModal } from '../components/WriteAnonymousReviewModal';
import { useAuth } from '../../../hooks/useAuth';
import { isDemoMode } from '../../../demo/demo.store';
import { ApiError } from '../../../services/api.client';

export const CourseReviewDetailPage: React.FC = () => {
  const { courseCode } = useParams<{ courseCode: string }>();
  const { user } = useAuth();
  return <ReviewDetail key={`${courseCode}:${user?.userId ?? ''}`} courseCode={courseCode}
    canWrite={Boolean(user?.isVerifiedStudent) && !isDemoMode()} />;
};

function ReviewDetail({ courseCode, canWrite }: { courseCode?: string; canWrite: boolean }) {
  const [course, setCourse] = useState<{
    id: string;
    code: string;
    name: string;
    credits: number;
    description: string | null;
    is_archived?: boolean;
  } | null>(null);
  const [aggregate, setAggregate] = useState<CourseAggregateMetrics | null>(
    null
  );
  const [lecturers, setLecturers] = useState<LecturerItem[]>([]);
  const [reviews, setReviews] = useState<CourseReviewItem[]>([]);
  const [showWriteModal, setShowWriteModal] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const version = useRef(0);
  const active = useRef(false);

  const loadDetail = useCallback(async () => {
    if (!courseCode || !active.current) return;
    const request = ++version.current;
    setError('');
    setLoading(true);
    try {
      const res = await courseReviewService.getCourseReviewDetail(courseCode);
      if (request !== version.current) return;
      setCourse(res.course);
      setAggregate(res.aggregate);
      setLecturers(res.lecturers);
      setReviews(res.reviews);
    } catch (err) {
      if (request !== version.current) return;
      if (err instanceof ApiError && err.status === 404) setCourse(null);
      setError(err instanceof Error ? err.message : 'Không tải được đánh giá.');
    } finally {
      if (request === version.current) setLoading(false);
    }
  }, [courseCode]);

  useEffect(() => {
    active.current = true;
    void loadDetail();
    return () => { active.current = false; version.current++; };
  }, [loadDetail]);

  if (error && !course) return <MainLayout courseCode={courseCode} pageClassName="campus-page campus-reviews">
    <p role="alert">{error}</p><button type="button" onClick={loadDetail}>Thử lại</button></MainLayout>;

  if (!course || !aggregate) {
    return (
      <MainLayout courseCode={courseCode} pageClassName="campus-page campus-reviews">
        <div>Đang tải dữ liệu đánh giá học phần #{courseCode}...</div>
      </MainLayout>
    );
  }

  return (
    <MainLayout courseCode={course.code} pageClassName="campus-page campus-reviews">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <Link to={APP_ROUTES.COURSES} style={{ fontSize: 13 }}>
          ← Quay lại Danh mục Học phần
        </Link>

        <div
          style={{
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-lg)',
            padding: 24,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800 }}>
              #{course.code} — {course.name} ({course.credits} TC)
            </h1>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
              {course.description}
            </p>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link
              to={`/course-reviews/forum?courseCode=${course.code}`}
              style={{
                padding: '10px 14px',
                borderRadius: 9,
                border: '1px solid var(--border-color)',
                color: 'var(--color-charcoal-ink)',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              🔎 Hỏi đáp môn #{course.code}
            </Link>
            {canWrite && !course.is_archived && <button
              type="button"
              onClick={() => setShowWriteModal(true)}
              style={{
                background: 'var(--brand-primary)',
                color: '#fff',
                border: 'none',
                padding: '10px 18px',
                borderRadius: 9,
                fontWeight: 700,
                fontSize: 13,
              }}
            >
              Viết đánh giá
            </button>}
          </div>
        </div>

        {course.is_archived && (
          <p role="note" style={{ margin: 0, padding: '10px 14px', borderRadius: 9, background: 'var(--color-sand-wash)', fontSize: 13 }}>
            Học phần này đã được lưu trữ. Các đánh giá lịch sử vẫn được giữ nguyên để tham khảo, nhưng không nhận đánh giá mới.
          </p>
        )}
        {error && <p role="alert">{error} <button type="button" onClick={loadDetail}>Thử lại</button></p>}
        {loading && <p role="status">Đang cập nhật đánh giá…</p>}
        {notice && <p role="status">{notice}</p>}
        <CourseCriteriaRadarChart aggregate={aggregate} />

        <LecturerReviewList reviews={reviews} onReport={() => void loadDetail()} />

        {showWriteModal && (
          <WriteAnonymousReviewModal
            courseId={course.id}
            courseCode={course.code}
            lecturers={lecturers}
            onClose={() => setShowWriteModal(false)}
            onSubmit={async (payload) => {
              await courseReviewService.createReview(payload);
              setNotice('Đã gửi đánh giá.');
              await loadDetail();
            }}
          />
        )}
      </div>
    </MainLayout>
  );
}
