import { useDialog } from '../../../hooks/useDialog';
import React, { useId, useState } from 'react';
import { LecturerItem } from '../../../types/course-review.types';

interface WriteAnonymousReviewModalProps {
  courseId: string;
  courseCode: string;
  lecturers: LecturerItem[];
  onClose: () => void;
  onSubmit: (payload: {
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
  }) => Promise<void>;
}

export const WriteAnonymousReviewModal: React.FC<
  WriteAnonymousReviewModalProps
> = ({ courseId, courseCode, lecturers, onClose, onSubmit }) => {
  const ratingId = useId();

  const [lecturerId, setLecturerId] = useState('');
  const [semester, setSemester] = useState('2025.1');
  const [difficultyScore, setDifficultyScore] = useState(3);
  const [workloadScore, setWorkloadScore] = useState(4);
  const [gradingFairnessScore, setGradingFairnessScore] = useState(5);
  const [teachingQualityScore, setTeachingQualityScore] = useState(5);
  const [readingLoadScore, setReadingLoadScore] = useState(3);
  const [expectedGrade, setExpectedGrade] = useState('A');
  const [reviewContent, setReviewContent] = useState('');
  const [tipsForJunior, setTipsForJunior] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useDialog(() => { if (!submitting) onClose(); });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        courseId,
        lecturerId: lecturerId || null,
        semester,
        difficultyScore,
        workloadScore,
        gradingFairnessScore,
        teachingQualityScore,
        readingLoadScore,
        reviewContent,
        tipsForJunior: tipsForJunior.trim() || null,
        expectedGrade: expectedGrade || null,
        isAnonymous,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Viết đánh giá học phần" tabIndex={-1}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(2, 6, 23, 0.8)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 95,
        padding: 20,
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          width: '100%',
          maxWidth: 640,
          backgroundColor: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-lg)',
          padding: 24,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          maxHeight: '90vh',
          overflowY: 'auto',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <h3 style={{ fontSize: 18, fontWeight: 700 }}>
            Viết đánh giá cho học phần #{courseCode}
          </h3>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', color: 'var(--color-charcoal-ink)' }}
          >
            ✕
          </button>
        </div>

        {error && (
          <div
            role="alert"
            style={{
              padding: '10px 14px',
              borderRadius: 9,
              background: 'var(--color-fog-mist)',
              color: 'var(--color-charcoal-ink)',
              fontSize: 13,
            }}
          >
            {error}
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '2fr 1fr 1fr',
            gap: 12,
          }}
        >
          <div>
            <label htmlFor="WriteAnonymousReviewModal-field-1" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Giảng viên phụ trách (Tùy chọn)
            </label>
            <select id="WriteAnonymousReviewModal-field-1"
              value={lecturerId}
              onChange={(e) => setLecturerId(e.target.value)}
            >
              <option value="">-- Đánh giá chung học phần --</option>
              {lecturers.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.academic_title} {l.full_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="WriteAnonymousReviewModal-field-2" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Kỳ học (YYYY.1/2/3) *
            </label>
            <input id="WriteAnonymousReviewModal-field-2"
              required
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              placeholder="2025.1"
            />
          </div>

          <div>
            <label htmlFor="WriteAnonymousReviewModal-field-3" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Điểm đạt/kỳ vọng
            </label>
            <select id="WriteAnonymousReviewModal-field-3"
              value={expectedGrade}
              onChange={(e) => setExpectedGrade(e.target.value)}
            >
              <option value="A+">A+</option>
              <option value="A">A</option>
              <option value="B+">B+</option>
              <option value="B">B</option>
              <option value="C+">C+</option>
              <option value="C">C</option>
            </select>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5, 1fr)',
            gap: 10,
          }}
        >
          {[
            { label: 'Độ khó', val: difficultyScore, set: setDifficultyScore },
            { label: 'Độ nặng BTL', val: workloadScore, set: setWorkloadScore },
            {
              label: 'Công bằng',
              val: gradingFairnessScore,
              set: setGradingFairnessScore,
            },
            {
              label: 'Giảng dạy',
              val: teachingQualityScore,
              set: setTeachingQualityScore,
            },
            {
              label: 'Tài liệu đọc',
              val: readingLoadScore,
              set: setReadingLoadScore,
            },
          ].map((item, index) => (
            <div key={item.label}>
              <label htmlFor={`${ratingId}-rating-${index}`} style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                {item.label} (1-5★)
              </label>
              <select id={`${ratingId}-rating-${index}`}
                value={item.val}
                onChange={(e) => item.set(Number(e.target.value))}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} ★
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>

        <div>
          <label htmlFor="WriteAnonymousReviewModal-field-5" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Nhận xét chi tiết về học phần, bài tập lớn và cách chấm điểm *
          </label>
          <textarea id="WriteAnonymousReviewModal-field-5"
            rows={4}
            required
            minLength={15}
            value={reviewContent}
            onChange={(e) => setReviewContent(e.target.value)}
            placeholder="Chia sẻ khách quan về khối lượng bài tập lớn, đề thi giữa kỳ/cuối kỳ, phong cách giảng dạy..."
          />
        </div>

        <div>
          <label htmlFor="WriteAnonymousReviewModal-field-6" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Bí kíp / Lời khuyên cho khóa sau (Tips for Juniors)
          </label>
          <input id="WriteAnonymousReviewModal-field-6"
            value={tipsForJunior}
            onChange={(e) => setTipsForJunior(e.target.value)}
            placeholder="VD: Nên làm BTL sớm từ tuần 4, đọc kỹ slide chương 3..."
          />
        </div>

        <label><input type="checkbox" checked={isAnonymous} onChange={event => setIsAnonymous(event.target.checked)} /> Đăng đánh giá ẩn danh</label>
        {!isAnonymous && <p role="note">Tên hiển thị của bạn sẽ xuất hiện cùng đánh giá.</p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            style={{
              background: 'transparent',
              border: '1px solid var(--border-color)',
              color: 'var(--text-secondary)',
              padding: '9px 16px',
              borderRadius: 9,
            }}
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            style={{
              background: 'var(--brand-primary)',
              border: 'none',
              color: '#fff',
              padding: '9px 20px',
              borderRadius: 9,
              fontWeight: 700,
            }}
          >
             {submitting ? 'Đang gửi…' : 'Gửi đánh giá'}
          </button>
        </div>
      </form>
    </div>
  );
};
