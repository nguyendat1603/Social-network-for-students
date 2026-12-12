import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useDialog } from '../../../hooks/useDialog';
import { moderationService } from '../../../services/moderation.service';
import {
  AdminCatalogResponse,
  AdminCourseItem,
  AdminFacultyItem,
  AdminLecturerItem,
} from '../../../types/moderation.types';
import styles from '../ModerationAdmin.module.css';

type SubTab = 'FACULTIES' | 'COURSES' | 'LECTURERS';
type ArchiveModalState = {
  entity: 'FACULTY' | 'COURSE' | 'LECTURER';
  id: string;
  label: string;
  archive: boolean;
};

export const CatalogAdministrationPanel: React.FC = () => {
  const [subTab, setSubTab] = useState<SubTab>('FACULTIES');
  const [data, setData] = useState<AdminCatalogResponse>({
    faculties: [],
    courses: [],
    lecturers: [],
  });
  const [allFaculties, setAllFaculties] = useState<AdminFacultyItem[]>([]);
  const loadSeqRef = useRef(0);
  const facultyOptionsSeqRef = useRef(0);
  const [q, setQ] = useState('');
  const [facultyFilter, setFacultyFilter] = useState('');
  const [includeArchived, setIncludeArchived] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Faculty form state
  const [editingFaculty, setEditingFaculty] = useState<AdminFacultyItem | null>(null);
  const [facCode, setFacCode] = useState('');
  const [facName, setFacName] = useState('');
  const [facDesc, setFacDesc] = useState('');
  const [facSaving, setFacSaving] = useState(false);

  // Course form state
  const [editingCourse, setEditingCourse] = useState<AdminCourseItem | null>(null);
  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [courseFacultyId, setCourseFacultyId] = useState('');
  const [courseCredits, setCourseCredits] = useState(3);
  const [courseDesc, setCourseDesc] = useState('');
  const [courseSaving, setCourseSaving] = useState(false);

  // Lecturer form state
  const [editingLecturer, setEditingLecturer] = useState<AdminLecturerItem | null>(null);
  const [lecName, setLecName] = useState('');
  const [lecEmail, setLecEmail] = useState('');
  const [lecFacultyId, setLecFacultyId] = useState('');
  const [lecTitle, setLecTitle] = useState('Giảng viên');
  const [lecBio, setLecBio] = useState('');
  const [lecSaving, setLecSaving] = useState(false);

  // Archive / Restore modal state
  const [archiveModal, setArchiveModal] = useState<ArchiveModalState | null>(null);
  const [archiveReason, setArchiveReason] = useState('');
  const [archiveSubmitting, setArchiveSubmitting] = useState(false);
  const [archiveError, setArchiveError] = useState('');

  const refreshFacultyOptions = useCallback(async () => {
    const seq = ++facultyOptionsSeqRef.current;
    try {
      const res = await moderationService.listCatalogAdmin({ includeArchived: true });
      if (seq === facultyOptionsSeqRef.current) {
        setAllFaculties(res.faculties || []);
      }
    } catch {
      // Keep existing faculty options if background option refresh fails.
    }
  }, []);

  const loadCatalog = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    const trimmedQ = q.trim();
    setError('');
    setLoading(true);
    try {
      const res = await moderationService.listCatalogAdmin({
        q: trimmedQ || undefined,
        facultyId: facultyFilter || undefined,
        includeArchived,
      });
      if (seq !== loadSeqRef.current) return;
      setData(res);
      if (!trimmedQ && !facultyFilter && includeArchived) {
        facultyOptionsSeqRef.current += 1;
        setAllFaculties(res.faculties || []);
      }
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setError(err instanceof Error ? err.message : 'Không thể tải danh mục học thuật.');
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [q, facultyFilter, includeArchived]);

  useEffect(() => {
    void loadCatalog();
    return () => {
      loadSeqRef.current += 1;
    };
  }, [loadCatalog]);

  useEffect(() => () => {
    facultyOptionsSeqRef.current += 1;
  }, []);

  const facultyOptions = allFaculties.length > 0 ? allFaculties : data.faculties;
  const activeFaculties = facultyOptions.filter((f) => !f.isArchived);

  const closeArchiveModal = () => {
    if (archiveSubmitting) return;
    setArchiveModal(null);
    setArchiveReason('');
    setArchiveError('');
  };

  const archiveDialogRef = useDialog(closeArchiveModal, Boolean(archiveModal));

  const resetFacultyForm = () => {
    setEditingFaculty(null);
    setFacCode('');
    setFacName('');
    setFacDesc('');
  };

  const resetCourseForm = () => {
    setEditingCourse(null);
    setCourseCode('');
    setCourseName('');
    setCourseFacultyId('');
    setCourseCredits(3);
    setCourseDesc('');
  };

  const resetLecturerForm = () => {
    setEditingLecturer(null);
    setLecName('');
    setLecEmail('');
    setLecFacultyId('');
    setLecTitle('Giảng viên');
    setLecBio('');
  };

  const handleSaveFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (facSaving) return;
    setError('');
    setNotice('');
    setFacSaving(true);
    try {
      const savedCode = facCode.trim().toUpperCase();
      const wasEditing = Boolean(editingFaculty);
      if (editingFaculty) {
        await moderationService.updateFaculty(editingFaculty.id, {
          code: savedCode,
          name: facName.trim(),
          description: facDesc.trim() || null,
        });
      } else {
        await moderationService.createFaculty({
          code: savedCode,
          name: facName.trim(),
          description: facDesc.trim() || null,
        });
      }
      resetFacultyForm();
      if (q.trim() || facultyFilter || !includeArchived) {
        await Promise.all([loadCatalog(), refreshFacultyOptions()]);
      } else {
        await loadCatalog();
      }
      setNotice(wasEditing ? `Đã cập nhật khoa/viện ${savedCode}.` : `Đã tạo khoa/viện ${savedCode}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu khoa/viện.');
    } finally {
      setFacSaving(false);
    }
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (courseSaving) return;
    setError('');
    setNotice('');
    setCourseSaving(true);
    try {
      const savedCode = courseCode.trim().toUpperCase();
      const wasEditing = Boolean(editingCourse);
      if (editingCourse) {
        await moderationService.updateCourse(editingCourse.id, {
          code: savedCode,
          name: courseName.trim(),
          facultyId: courseFacultyId,
          credits: Number(courseCredits),
          description: courseDesc.trim() || null,
        });
      } else {
        await moderationService.createCourse({
          code: savedCode,
          name: courseName.trim(),
          facultyId: courseFacultyId,
          credits: Number(courseCredits),
          description: courseDesc.trim() || null,
        });
      }
      resetCourseForm();
      await loadCatalog();
      setNotice(wasEditing ? `Đã cập nhật học phần ${savedCode}.` : `Đã tạo học phần ${savedCode}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu học phần.');
    } finally {
      setCourseSaving(false);
    }
  };

  const handleSaveLecturer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lecSaving) return;
    setError('');
    setNotice('');
    setLecSaving(true);
    try {
      const savedName = lecName.trim();
      const wasEditing = Boolean(editingLecturer);
      if (editingLecturer) {
        await moderationService.updateLecturer(editingLecturer.id, {
          fullName: savedName,
          email: lecEmail.trim() || null,
          facultyId: lecFacultyId,
          academicTitle: lecTitle.trim() || 'Giảng viên',
          bio: lecBio.trim() || null,
        });
      } else {
        await moderationService.createLecturer({
          fullName: savedName,
          email: lecEmail.trim() || null,
          facultyId: lecFacultyId,
          academicTitle: lecTitle.trim() || 'Giảng viên',
          bio: lecBio.trim() || null,
        });
      }
      resetLecturerForm();
      await loadCatalog();
      setNotice(wasEditing ? `Đã cập nhật giảng viên ${savedName}.` : `Đã tạo giảng viên ${savedName}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu giảng viên.');
    } finally {
      setLecSaving(false);
    }
  };

  const handleArchiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!archiveModal || archiveSubmitting) return;
    const trimmed = archiveReason.trim();
    if (trimmed.length < 5) {
      setArchiveError('Vui lòng nhập lý do từ 5 ký tự trở lên.');
      return;
    }
    setArchiveError('');
    setArchiveSubmitting(true);
    try {
      if (archiveModal.entity === 'FACULTY') {
        if (archiveModal.archive) await moderationService.archiveFaculty(archiveModal.id, trimmed);
        else await moderationService.restoreFaculty(archiveModal.id, trimmed);
      } else if (archiveModal.entity === 'COURSE') {
        if (archiveModal.archive) await moderationService.archiveCourse(archiveModal.id, trimmed);
        else await moderationService.restoreCourse(archiveModal.id, trimmed);
      } else {
        if (archiveModal.archive) await moderationService.archiveLecturer(archiveModal.id, trimmed);
        else await moderationService.restoreLecturer(archiveModal.id, trimmed);
      }
      const completedModal = archiveModal;
      setArchiveModal(null);
      setArchiveReason('');
      if (completedModal.entity === 'FACULTY' && (q.trim() || facultyFilter || !includeArchived)) {
        await Promise.all([loadCatalog(), refreshFacultyOptions()]);
      } else {
        await loadCatalog();
      }
      setNotice(
        completedModal.archive
          ? `Đã lưu trữ ${completedModal.label} (giữ nguyên toàn bộ dữ liệu lịch sử).`
          : `Đã khôi phục ${completedModal.label}.`
      );
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái lưu trữ.');
    } finally {
      setArchiveSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className={styles.infoBox}>
        Quản trị danh mục học thuật (chỉ <strong>ADMIN</strong>): luôn dùng <strong>Lưu trữ (Archive)</strong> thay vì xóa cứng để bảo toàn lịch sử bài viết, đánh giá, tài liệu, nhóm học và theo dõi học phần. Mã học thuật đã lưu trữ không được tái sử dụng tự động.
      </div>

      <div className={styles.tabBar}>
        <button
          type="button"
          onClick={() => setSubTab('FACULTIES')}
          className={`${styles.tabBtn} ${subTab === 'FACULTIES' ? styles.tabBtnActive : ''}`}
        >
          🏛️ Khoa / Viện ({data.faculties.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('COURSES')}
          className={`${styles.tabBtn} ${subTab === 'COURSES' ? styles.tabBtnActive : ''}`}
        >
          📚 Học phần ({data.courses.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('LECTURERS')}
          className={`${styles.tabBtn} ${subTab === 'LECTURERS' ? styles.tabBtnActive : ''}`}
        >
          👨‍🏫 Giảng viên ({data.lecturers.length})
        </button>
      </div>

      <div className={styles.filterBar}>
        <label className={styles.filterField} style={{ flex: '2 1 200px' }}>
          Tìm kiếm danh mục
          <input
            type="search"
            aria-label="Tìm kiếm danh mục"
            placeholder="Nhập mã hoặc tên..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className={styles.input}
          />
        </label>

        {subTab !== 'FACULTIES' && (
          <label className={styles.filterField}>
            Lọc theo Khoa / Viện
            <select
              aria-label="Lọc danh mục theo khoa"
              value={facultyFilter}
              onChange={(e) => setFacultyFilter(e.target.value)}
              className={styles.select}
            >
              <option value="">Tất cả khoa / viện</option>
              {facultyOptions.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code} · {f.name} {f.isArchived ? '(Đã lưu trữ)' : ''}
                </option>
              ))}
            </select>
          </label>
        )}

        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => setIncludeArchived(e.target.checked)}
          />
          Hiển thị bản ghi đã lưu trữ
        </label>
      </div>

      {notice && (
        <div role="status" className={styles.notice}>
          {notice}
        </div>
      )}

      {error && (
        <div role="alert" className={styles.alert}>
          <span>{error}</span>
          <button type="button" onClick={() => void loadCatalog()} className={styles.btn}>
            Tải lại
          </button>
        </div>
      )}

      {subTab === 'FACULTIES' && (
        <>
          <form onSubmit={handleSaveFaculty} className={styles.panel}>
            <h3 style={{ margin: 0, fontSize: 15 }}>
              {editingFaculty ? `Chỉnh sửa khoa/viện: ${editingFaculty.code}` : 'Thêm mới Khoa / Viện'}
            </h3>
            <div className={styles.formGrid}>
              <label className={styles.filterField}>
                Mã khoa (2–20 ký tự in hoa) *
                <input
                  required
                  minLength={2}
                  maxLength={20}
                  value={facCode}
                  onChange={(e) => setFacCode(e.target.value)}
                  placeholder="VD: SOICT"
                  className={styles.input}
                />
              </label>
              <label className={styles.filterField}>
                Tên khoa / viện *
                <input
                  required
                  minLength={2}
                  maxLength={150}
                  value={facName}
                  onChange={(e) => setFacName(e.target.value)}
                  placeholder="VD: Trường Công nghệ Thông tin và Truyền thông"
                  className={styles.input}
                />
              </label>
            </div>
            <label className={styles.filterField}>
              Mô tả (tùy chọn)
              <input
                maxLength={500}
                value={facDesc}
                onChange={(e) => setFacDesc(e.target.value)}
                className={styles.input}
              />
            </label>
            <div className={styles.actionsRow}>
              {editingFaculty && (
                <button type="button" onClick={resetFacultyForm} className={styles.btn}>
                  Hủy sửa
                </button>
              )}
              <button type="submit" disabled={facSaving} className={`${styles.btn} ${styles.btnPrimary}`}>
                {facSaving ? 'Đang lưu...' : editingFaculty ? 'Lưu cập nhật khoa' : 'Tạo khoa/viện'}
              </button>
            </div>
          </form>

          {loading ? (
            <div className={styles.emptyState}>Đang tải danh sách khoa/viện...</div>
          ) : data.faculties.length === 0 ? (
            <div className={styles.emptyState}>Không có khoa/viện nào phù hợp.</div>
          ) : (
            <div className={styles.list}>
              {data.faculties.map((f) => (
                <article key={f.id} className={styles.card}>
                  <div className={styles.cardHeader}>
                    <div>
                      <div className={styles.badgeRow}>
                        <strong>{f.code}</strong> — <span>{f.name}</span>
                        <span className={`${styles.badge} ${f.isArchived ? styles.badgeMuted : styles.badgeSuccess}`}>
                          {f.isArchived ? 'Đã lưu trữ' : 'Đang hoạt động'}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                        Học phần hoạt động: <strong>{f.activeCoursesCount}</strong> • Giảng viên hoạt động:{' '}
                        <strong>{f.activeLecturersCount}</strong>
                      </div>
                      {f.archiveReason && (
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                          Lý do lưu trữ: {f.archiveReason}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {!f.isArchived && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingFaculty(f);
                            setFacCode(f.code);
                            setFacName(f.name);
                            setFacDesc(f.description || '');
                          }}
                          className={styles.btn}
                        >
                          Sửa
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setArchiveModal({
                            entity: 'FACULTY',
                            id: f.id,
                            label: `khoa ${f.code}`,
                            archive: !f.isArchived,
                          });
                          setArchiveReason('');
                          setArchiveError('');
                        }}
                        className={`${styles.btn} ${f.isArchived ? styles.btnPrimary : styles.btnWarn}`}
                      >
                        {f.isArchived ? 'Khôi phục' : 'Lưu trữ'}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {subTab === 'COURSES' && (
        <>
          <form onSubmit={handleSaveCourse} className={styles.panel}>
            <h3 style={{ margin: 0, fontSize: 15 }}>
              {editingCourse ? `Chỉnh sửa học phần: ${editingCourse.code}` : 'Thêm mới Học phần'}
            </h3>
            <div className={styles.formGrid}>
              <label className={styles.filterField}>
                Mã học phần *
                <input
                  required
                  minLength={2}
                  maxLength={20}
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  placeholder="VD: IT4409"
                  className={styles.input}
                />
              </label>
              <label className={styles.filterField}>
                Tên học phần *
                <input
                  required
                  minLength={2}
                  maxLength={200}
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="VD: Công nghệ Web và dịch vụ trực tuyến"
                  className={styles.input}
                />
              </label>
              <label className={styles.filterField}>
                Khoa / Viện đang hoạt động *
                <select
                  required
                  value={courseFacultyId}
                  onChange={(e) => setCourseFacultyId(e.target.value)}
                  className={styles.select}
                >
                  <option value="">Chọn khoa/viện</option>
                  {activeFaculties.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.code} · {f.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.filterField}>
                Số tín chỉ (0–15) *
                <input
                  type="number"
                  required
                  min={0}
                  max={15}
                  value={courseCredits}
                  onChange={(e) => setCourseCredits(Number(e.target.value))}
                  className={styles.input}
                />
              </label>
            </div>
            <label className={styles.filterField}>
              Mô tả (tùy chọn)
              <input
                maxLength={500}
                value={courseDesc}
                onChange={(e) => setCourseDesc(e.target.value)}
                className={styles.input}
              />
            </label>
            <div className={styles.actionsRow}>
              {editingCourse && (
                <button type="button" onClick={resetCourseForm} className={styles.btn}>
                  Hủy sửa
                </button>
              )}
              <button type="submit" disabled={courseSaving} className={`${styles.btn} ${styles.btnPrimary}`}>
                {courseSaving ? 'Đang lưu...' : editingCourse ? 'Lưu cập nhật học phần' : 'Tạo học phần'}
              </button>
            </div>
          </form>

          {loading ? (
            <div className={styles.emptyState}>Đang tải danh sách học phần...</div>
          ) : data.courses.length === 0 ? (
            <div className={styles.emptyState}>Không có học phần nào phù hợp.</div>
          ) : (
            <div className={styles.list}>
              {data.courses.map((c) => (
                <article key={c.id} className={styles.card}>
                  <div className={styles.cardHeader}>
                    <div>
                      <div className={styles.badgeRow}>
                        <strong>{c.code}</strong> — <span>{c.name}</span>
                        <span className={`${styles.badge} ${c.isArchived ? styles.badgeMuted : styles.badgeSuccess}`}>
                          {c.isArchived ? 'Đã lưu trữ' : 'Đang hoạt động'}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                        Khoa: <strong>{c.facultyCode}</strong> ({c.facultyName}) • {c.credits} tín chỉ
                      </div>
                      {c.archiveReason && (
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                          Lý do lưu trữ: {c.archiveReason}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {!c.isArchived && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCourse(c);
                            setCourseCode(c.code);
                            setCourseName(c.name);
                            setCourseFacultyId(c.facultyId);
                            setCourseCredits(c.credits);
                            setCourseDesc(c.description || '');
                          }}
                          className={styles.btn}
                        >
                          Sửa
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setArchiveModal({
                            entity: 'COURSE',
                            id: c.id,
                            label: `học phần ${c.code}`,
                            archive: !c.isArchived,
                          });
                          setArchiveReason('');
                          setArchiveError('');
                        }}
                        className={`${styles.btn} ${c.isArchived ? styles.btnPrimary : styles.btnWarn}`}
                      >
                        {c.isArchived ? 'Khôi phục' : 'Lưu trữ'}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {subTab === 'LECTURERS' && (
        <>
          <form onSubmit={handleSaveLecturer} className={styles.panel}>
            <h3 style={{ margin: 0, fontSize: 15 }}>
              {editingLecturer ? `Chỉnh sửa giảng viên: ${editingLecturer.fullName}` : 'Thêm mới Giảng viên'}
            </h3>
            <div className={styles.formGrid}>
              <label className={styles.filterField}>
                Họ tên giảng viên *
                <input
                  required
                  minLength={2}
                  maxLength={150}
                  value={lecName}
                  onChange={(e) => setLecName(e.target.value)}
                  placeholder="VD: TS. Nguyễn Văn A"
                  className={styles.input}
                />
              </label>
              <label className={styles.filterField}>
                Khoa / Viện đang hoạt động *
                <select
                  required
                  value={lecFacultyId}
                  onChange={(e) => setLecFacultyId(e.target.value)}
                  className={styles.select}
                >
                  <option value="">Chọn khoa/viện</option>
                  {activeFaculties.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.code} · {f.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.filterField}>
                Học hàm / Chức danh
                <input
                  maxLength={80}
                  value={lecTitle}
                  onChange={(e) => setLecTitle(e.target.value)}
                  className={styles.input}
                />
              </label>
              <label className={styles.filterField}>
                Email (tùy chọn)
                <input
                  type="email"
                  maxLength={255}
                  value={lecEmail}
                  onChange={(e) => setLecEmail(e.target.value)}
                  placeholder="lecturer@hust.edu.vn"
                  className={styles.input}
                />
              </label>
            </div>
            <label className={styles.filterField}>
              Giới thiệu (tùy chọn)
              <input
                maxLength={500}
                value={lecBio}
                onChange={(e) => setLecBio(e.target.value)}
                className={styles.input}
              />
            </label>
            <div className={styles.actionsRow}>
              {editingLecturer && (
                <button type="button" onClick={resetLecturerForm} className={styles.btn}>
                  Hủy sửa
                </button>
              )}
              <button type="submit" disabled={lecSaving} className={`${styles.btn} ${styles.btnPrimary}`}>
                {lecSaving ? 'Đang lưu...' : editingLecturer ? 'Lưu cập nhật giảng viên' : 'Tạo giảng viên'}
              </button>
            </div>
          </form>

          {loading ? (
            <div className={styles.emptyState}>Đang tải danh sách giảng viên...</div>
          ) : data.lecturers.length === 0 ? (
            <div className={styles.emptyState}>Không có giảng viên nào phù hợp.</div>
          ) : (
            <div className={styles.list}>
              {data.lecturers.map((l) => (
                <article key={l.id} className={styles.card}>
                  <div className={styles.cardHeader}>
                    <div>
                      <div className={styles.badgeRow}>
                        <strong>{l.fullName}</strong>
                        <span className={styles.badge}>{l.academicTitle}</span>
                        <span className={`${styles.badge} ${l.isArchived ? styles.badgeMuted : styles.badgeSuccess}`}>
                          {l.isArchived ? 'Đã lưu trữ' : 'Đang hoạt động'}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                        Khoa: <strong>{l.facultyCode}</strong> ({l.facultyName})
                        {l.email ? ` • ${l.email}` : ''}
                      </div>
                      {l.archiveReason && (
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                          Lý do lưu trữ: {l.archiveReason}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {!l.isArchived && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLecturer(l);
                            setLecName(l.fullName);
                            setLecEmail(l.email || '');
                            setLecFacultyId(l.facultyId);
                            setLecTitle(l.academicTitle);
                            setLecBio(l.bio || '');
                          }}
                          className={styles.btn}
                        >
                          Sửa
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setArchiveModal({
                            entity: 'LECTURER',
                            id: l.id,
                            label: `giảng viên ${l.fullName}`,
                            archive: !l.isArchived,
                          });
                          setArchiveReason('');
                          setArchiveError('');
                        }}
                        className={`${styles.btn} ${l.isArchived ? styles.btnPrimary : styles.btnWarn}`}
                      >
                        {l.isArchived ? 'Khôi phục' : 'Lưu trữ'}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {archiveModal && (
        <div
          ref={archiveDialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={archiveModal.archive ? 'Lưu trữ danh mục' : 'Khôi phục danh mục'}
          tabIndex={-1}
          className={styles.modalOverlay}
        >
          <div className={styles.modalCard}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>
                {archiveModal.archive ? `Lưu trữ ${archiveModal.label}` : `Khôi phục ${archiveModal.label}`}
              </h3>
              <button
                type="button"
                disabled={archiveSubmitting}
                onClick={closeArchiveModal}
                aria-label="Đóng hộp thoại"
                className={styles.btn}
              >
                ✕
              </button>
            </div>
            <p className={styles.subtitle}>
              {archiveModal.archive
                ? 'Bản ghi sẽ không còn hiển thị trong lựa chọn mới, nhưng toàn bộ bài viết, đánh giá và theo dõi lịch sử vẫn được bảo toàn.'
                : 'Bản ghi sẽ hoạt động trở lại trong danh mục học thuật (nếu khoa chủ quản đang hoạt động).'}
            </p>
            {archiveError && (
              <div role="alert" className={styles.alert}>
                <span>{archiveError}</span>
              </div>
            )}
            <form onSubmit={handleArchiveSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label className={styles.filterField}>
                Lý do (bắt buộc, tối thiểu 5 ký tự) *
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  maxLength={1000}
                  value={archiveReason}
                  onChange={(e) => setArchiveReason(e.target.value)}
                  className={styles.textarea}
                />
              </label>
              <div className={styles.actionsRow}>
                <button type="button" disabled={archiveSubmitting} onClick={closeArchiveModal} className={styles.btn}>
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={archiveSubmitting}
                  className={`${styles.btn} ${archiveModal.archive ? styles.btnWarn : styles.btnPrimary}`}
                >
                  {archiveSubmitting ? 'Đang xử lý...' : archiveModal.archive ? 'Xác nhận lưu trữ' : 'Xác nhận khôi phục'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
