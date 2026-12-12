import { useDialog } from '../../../hooks/useDialog';
import React, { useId, useMemo, useState } from 'react';
import { CourseItem, FacultyItem } from '../../../types/identity.types';
import { DocumentItem, DocumentType } from '../../../types/resource-hub.types';

interface UploadResourceModalProps {
  faculties: FacultyItem[];
  courses: CourseItem[];
  defaultCourseId?: string;
  initialDoc?: DocumentItem | null;
  onClose: () => void;
  onSubmit: (payload: {
    facultyId: string;
    courseId: string;
    semester: string;
    docType: DocumentType;
    title: string;
    description?: string | null;
    fileUrl: string;
    previewUrl?: string | null;
    fileName: string;
  }) => Promise<void>;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const UploadResourceModal: React.FC<UploadResourceModalProps> = ({
  faculties,
  courses,
  defaultCourseId,
  initialDoc,
  onClose,
  onSubmit,
}) => {
  const isEdit = Boolean(initialDoc);
  const dialogRef = useDialog(onClose);
  const uid = useId();

  const initialCourse = useMemo(() => {
    if (initialDoc) {
      return courses.find((c) => c.id === initialDoc.course_id) || null;
    }
    if (defaultCourseId) {
      return courses.find((c) => c.id === defaultCourseId) || null;
    }
    return courses[0] || null;
  }, [initialDoc, defaultCourseId, courses]);

  const [facultyId, setFacultyId] = useState(
    initialDoc?.faculty_id || initialCourse?.faculty_id || faculties[0]?.id || ''
  );
  const [courseId, setCourseId] = useState(
    initialDoc?.course_id || initialCourse?.id || ''
  );
  const [semester, setSemester] = useState(initialDoc?.semester || '2025.2');
  const [docType, setDocType] = useState<DocumentType>(
    initialDoc?.doc_type || 'FINAL_EXAM'
  );
  const [title, setTitle] = useState(initialDoc?.title || '');
  const [description, setDescription] = useState(initialDoc?.description || '');
  const [fileUrl, setFileUrl] = useState(initialDoc?.file_url || '');
  const [previewUrl, setPreviewUrl] = useState(
    initialDoc?.preview_url && initialDoc.preview_url !== initialDoc.file_url
      ? initialDoc.preview_url
      : ''
  );
  const [fileName, setFileName] = useState(initialDoc?.file_name || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const facultyCourses = useMemo(() => {
    if (!facultyId) return courses;
    const matched = courses.filter((c) => c.faculty_id === facultyId);
    return matched.length > 0 ? matched : courses;
  }, [courses, facultyId]);

  const handleFacultyChange = (nextFacultyId: string) => {
    setFacultyId(nextFacultyId);
    const matchingCourses = courses.filter((c) => c.faculty_id === nextFacultyId);
    if (
      matchingCourses.length > 0 &&
      !matchingCourses.some((c) => c.id === courseId)
    ) {
      setCourseId(matchingCourses[0].id);
    }
  };

  const handleCourseChange = (nextCourseId: string) => {
    setCourseId(nextCourseId);
    const chosen = courses.find((c) => c.id === nextCourseId);
    if (chosen && chosen.faculty_id && chosen.faculty_id !== facultyId) {
      setFacultyId(chosen.faculty_id);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isSafeHttpUrl(fileUrl)) {
      setError('URL tài liệu phải bắt đầu bằng http:// hoặc https://.');
      return;
    }

    if (previewUrl.trim() && !isSafeHttpUrl(previewUrl)) {
      setError('URL xem trước phải bắt đầu bằng http:// hoặc https://.');
      return;
    }

    if (!/^\d{4}\.[123]$/.test(semester.trim())) {
      setError('Kỳ học phải theo định dạng YYYY.1, YYYY.2 hoặc YYYY.3 (VD: 2025.2).');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        facultyId,
        courseId,
        semester: semester.trim(),
        docType,
        title: title.trim(),
        description: description.trim() || null,
        fileUrl: fileUrl.trim(),
        previewUrl: previewUrl.trim() || null,
        fileName: fileName.trim(),
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEdit
          ? 'Không thể cập nhật thông tin tài liệu.'
          : 'Không thể chia sẻ liên kết tài liệu.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? 'Chỉnh sửa tài liệu' : 'Chia sẻ tài liệu'}
      tabIndex={-1}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(2, 6, 23, 0.8)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 95,
        padding: 16,
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          width: '100%',
          maxWidth: 620,
          maxHeight: '90vh',
          overflowY: 'auto',
          backgroundColor: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-lg)',
          padding: 22,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <h3 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>
            {isEdit
              ? '✏️ Chỉnh sửa thông tin tài liệu'
              : '📤 Chia sẻ liên kết Tài liệu Học tập'}
          </h3>
          <button
            type="button"
            aria-label="Đóng hộp thoại"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--color-charcoal-ink)',
              fontSize: 18,
              cursor: 'pointer',
            }}
          >
            ✕
          </button>
        </div>

        <p
          style={{
            margin: 0,
            fontSize: 12,
            color: 'var(--text-secondary)',
            background: 'var(--color-fog-mist)',
            padding: '8px 12px',
            borderRadius: 9,
          }}
        >
          Chế độ URL-first: Hệ thống lưu metadata và liên kết công khai (Google Drive, OneDrive, GitHub, PDF...). Quyền truy cập tệp gốc do dịch vụ lưu trữ bên ngoài quản lý.
        </p>

        {error && (
          <div
            role="alert"
            style={{
              padding: '10px 14px',
              borderRadius: 12,
              background: 'var(--color-fog-mist)',
              color: 'var(--color-charcoal-ink)',
              fontSize: 13,
            }}
          >
            {error}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <div>
            <label htmlFor={`${uid}-faculty`} style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              1. Khoa / Viện *
            </label>
            <select
              id={`${uid}-faculty`}
              required
              value={facultyId}
              onChange={(e) => handleFacultyChange(e.target.value)}
            >
              {faculties.map((f) => (
                <option key={f.id} value={f.id}>
                  [{f.code}] {f.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`${uid}-course`} style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              2. Mã môn học *
            </label>
            <select
              id={`${uid}-course`}
              required
              value={courseId}
              onChange={(e) => handleCourseChange(e.target.value)}
            >
              {facultyCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  [{c.code}] {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <div>
            <label htmlFor={`${uid}-semester`} style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              3. Kỳ học (YYYY.1/2/3) *
            </label>
            <input
              id={`${uid}-semester`}
              required
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              placeholder="2025.2"
            />
          </div>

          <div>
            <label htmlFor={`${uid}-type`} style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              4. Loại tài liệu *
            </label>
            <select
              id={`${uid}-type`}
              value={docType}
              onChange={(e) => setDocType(e.target.value as DocumentType)}
            >
              <option value="MIDTERM_EXAM">Đề thi giữa kỳ</option>
              <option value="FINAL_EXAM">Đề thi cuối kỳ</option>
              <option value="ASSIGNMENT_PROJECT">Bài tập lớn / Code mẫu</option>
              <option value="LECTURE_SLIDE">Slide bài giảng</option>
              <option value="SUMMARY_NOTE">Tóm tắt lý thuyết</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor={`${uid}-title`} style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Tiêu đề tài liệu *
          </label>
          <input
            id={`${uid}-title`}
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="VD: Đề thi Cuối kỳ Mạng máy tính IT3080 kỳ 2025.1"
          />
        </div>

        <div>
          <label htmlFor={`${uid}-desc`} style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Mô tả ngắn gọn
          </label>
          <textarea
            id={`${uid}-desc`}
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ghi chú nội dung chính, cấu trúc đề thi hoặc hướng dẫn tham khảo..."
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <div>
            <label htmlFor={`${uid}-url`} style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              URL Tài liệu (http/https) *
            </label>
            <input
              id={`${uid}-url`}
              type="url"
              required
              value={fileUrl}
              onChange={(e) => setFileUrl(e.target.value)}
              placeholder="https://drive.google.com/..."
            />
          </div>

          <div>
            <label htmlFor={`${uid}-filename`} style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Tên tệp hiển thị *
            </label>
            <input
              id={`${uid}-filename`}
              required
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder="IT3080_2025.1_Final.pdf"
            />
          </div>
        </div>

        <div>
          <label htmlFor={`${uid}-preview`} style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            URL xem trước nhúng (Tùy chọn, để trống sẽ dùng URL tài liệu)
          </label>
          <input
            id={`${uid}-preview`}
            type="url"
            value={previewUrl}
            onChange={(e) => setPreviewUrl(e.target.value)}
            placeholder="https://..."
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: '1px solid var(--border-color)',
              color: 'var(--text-secondary)',
              padding: '9px 16px',
              borderRadius: 20,
              cursor: 'pointer',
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
              borderRadius: 20,
              fontWeight: 700,
              cursor: submitting ? 'not-allowed' : 'pointer',
            }}
          >
            {submitting
              ? isEdit
                ? 'Đang lưu thay đổi...'
                : 'Đang lưu liên kết...'
              : isEdit
              ? 'Lưu thay đổi'
              : 'Chia sẻ lên Kho Tài liệu'}
          </button>
        </div>
      </form>
    </div>
  );
};
