import { useSearchParams } from 'react-router-dom';
import React, { useEffect, useRef, useState } from 'react';
import { MainLayout } from '../../../components/layout/MainLayout';
import { studyGroupService } from '../../../services/study-group.service';
import { resourceHubService } from '../../../services/resource-hub.service';
import { identityService } from '../../../services/identity.service';
import { useAuth } from '../../../hooks/useAuth';
import { useDemoStore } from '../../../demo/demo.store';
import {
  StudyGroupItem,
  StudyGroupPaginationMeta,
  TargetGradeGoal,
} from '../../../types/study-group.types';
import { TeamRecruitmentCard } from '../components/TeamRecruitmentCard';
import { CreateRecruitmentModal } from '../components/CreateRecruitmentModal';
import { TeamApplicationDrawer } from '../components/TeamApplicationDrawer';

export const TeammateMatchingPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const code = params.get('code');
  const { user } = useAuth();
  const demo = useDemoStore(state => state.active);
  const [groups, setGroups] = useState<StudyGroupItem[]>([]);
  const [courses, setCourses] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [activeCourses, setActiveCourses] = useState<typeof courses>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState<StudyGroupPaginationMeta | null>(null);

  const courseId = courses.find((course) => course.code === code)?.id;
  const [error, setError] = useState('');
  const requestVersion = useRef(0);
  const [targetGrade, setTargetGrade] = useState<TargetGradeGoal | ''>('');
  const [roleName, setRoleName] = useState('');
  const [onlyRecruiting, setOnlyRecruiting] = useState(true);
  const [search, setSearch] = useState('');

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedGroupForApply, setSelectedGroupForApply] =
    useState<StudyGroupItem | null>(null);

  const loadData = async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setError('');
    try {
      const [hierarchy, activeCatalog] = await Promise.all([
        resourceHubService.getHierarchyTree(), identityService.getCatalog(),
      ]);
      if (version !== requestVersion.current) return;
      setActiveCourses(activeCatalog.courses);
      setCourses(
        (hierarchy || []).flatMap((f) =>
          (f.courses || []).map((c) => ({
            id: String(c.id),
            code: c.code,
            name: c.name,
          }))
        )
      );
      const scopedCourse = hierarchy
        .flatMap((faculty) => faculty.courses || [])
        .find((course) => course.code === code);
      if (code !== null && !scopedCourse) {
        throw new Error(
          'Không tìm thấy học phần. Vui lòng chọn học phần hợp lệ trong danh sách.'
        );
      }
      const res = await studyGroupService.listStudyGroupsWithMeta({
        courseId: code ? String(scopedCourse!.id) : undefined,
        targetGrade: targetGrade || undefined,
        roleName: roleName || undefined,
        onlyRecruiting,
        search: search || undefined,
        page,
        limit: 20,
      });
      if (version === requestVersion.current) {
        setGroups(res.items);
        setMeta(res.meta);
      }
    } catch (err) {
      if (version === requestVersion.current) {
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể tải nhóm học. Vui lòng thử lại.'
        );
      }
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    return () => {
      requestVersion.current++;
    };
  }, [code, targetGrade, onlyRecruiting, page]);

  const totalPages = meta
    ? Math.max(1, Math.ceil(meta.total / Math.max(1, meta.limit)))
    : 1;

  return (
    <MainLayout pageClassName="campus-page campus-groups">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: 16,
            padding: 20,
          }}
        >
          <div>
            <h1 style={{ margin: 0, fontSize: 22, color: 'var(--text-primary)' }}>
              🤝 Tìm Nhóm &amp; Quản lý Đồ án (Teammate Matching)
            </h1>
            <p
              style={{
                margin: '6px 0 0',
                fontSize: 13,
                color: 'var(--text-secondary)',
              }}
            >
              Tìm đồng đội cùng mục tiêu điểm số (A+/A), đúng kỹ năng chuyên môn và quản lý tiến độ nhóm trên Mini-Kanban.
            </p>
          </div>
          <button
            type="button"
            disabled={demo || !user?.isVerifiedStudent || loading || activeCourses.length === 0
              || (code !== null && !activeCourses.some(course => course.id === courseId))}
            onClick={() => setIsCreateOpen(true)}
            style={{
              padding: '10px 18px',
              borderRadius: 20,
              background: 'var(--brand-primary)',
              border: 'none',
              color: '#fff',
              fontWeight: 700,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            + Đăng tin Tuyển đồng đội
          </button>
        </div>

        {/* Filters */}
        <div
          style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: 16,
            padding: 14,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: 10,
            alignItems: 'center',
          }}
        >
          <input
            aria-label="Tìm nhóm học"
            placeholder="Tìm theo tên nhóm hoặc đề tài..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setPage(1);
                loadData();
              }
            }}
            style={{
              padding: '9px 12px',
              borderRadius: 14,
              background: '#ffffff',
              border: '1px solid var(--border-color)',
              color: 'var(--color-charcoal-ink)',
              fontSize: 13,
            }}
          />

          <select
            aria-label="Lọc theo học phần"
            value={courseId || ''}
            onChange={(e) => {
              setPage(1);
              const next = new URLSearchParams(params);
              const course = courses.find((item) => String(item.id) === e.target.value);
              if (course) next.set('code', course.code);
              else next.delete('code');
              setParams(next);
            }}
            style={{
              padding: '9px 10px',
              borderRadius: 14,
              background: '#ffffff',
              border: '1px solid var(--border-color)',
              color: 'var(--color-charcoal-ink)',
              fontSize: 13,
            }}
          >
            <option value="">Tất cả học phần</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Mục tiêu điểm"
            value={targetGrade}
            onChange={(e) => {
              setPage(1);
              setTargetGrade(e.target.value as TargetGradeGoal | '');
            }}
            style={{
              padding: '9px 10px',
              borderRadius: 14,
              background: '#ffffff',
              border: '1px solid var(--border-color)',
              color: 'var(--color-charcoal-ink)',
              fontSize: 13,
            }}
          >
            <option value="">Mọi mục tiêu điểm</option>
            <option value="A+">Mục tiêu A+</option>
            <option value="A">Mục tiêu A</option>
            <option value="B+">Mục tiêu B+</option>
            <option value="PASS">Qua môn (PASS)</option>
          </select>

          <input
            aria-label="Lọc theo vị trí tuyển"
            placeholder="Lọc vị trí (Backend, AI...)"
            value={roleName}
            onChange={(e) => setRoleName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setPage(1);
                loadData();
              }
            }}
            style={{
              padding: '9px 12px',
              borderRadius: 14,
              background: '#ffffff',
              border: '1px solid var(--border-color)',
              color: 'var(--color-charcoal-ink)',
              fontSize: 13,
            }}
          />

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12,
              color: 'var(--text-secondary)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={onlyRecruiting}
              onChange={(e) => {
                setPage(1);
                setOnlyRecruiting(e.target.checked);
              }}
            />
            Đang tuyển
          </label>
        </div>

        {/* List */}
        {error && (
          <div role="alert" className="campus-error">
            {error}{' '}
            <button type="button" onClick={loadData}>
              Thử lại
            </button>
          </div>
        )}
        {error ? null : loading ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
            Đang tải danh sách nhóm đồ án...
          </div>
        ) : groups.length === 0 ? (
          <div
            style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: 16,
              padding: 36,
              textAlign: 'center',
              color: 'var(--text-secondary)',
            }}
          >
            Chưa có nhóm đồ án nào khớp bộ lọc. Hãy là người đầu tiên khởi tạo nhóm!
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {groups.map((group) => (
                <TeamRecruitmentCard
                  key={group.id}
                  group={group}
                  onApplyClick={(g) => setSelectedGroupForApply(g)}
                />
              ))}
            </div>

            {totalPages > 1 && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  ← Trang trước
                </button>
                <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  Trang {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Trang sau →
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {isCreateOpen && <CreateRecruitmentModal
        isOpen={isCreateOpen}
        courses={activeCourses}
        defaultCourseId={courseId}
        onClose={() => setIsCreateOpen(false)}
        onSubmit={async (payload) => {
          await studyGroupService.createStudyGroup(payload);
          await loadData();
        }}
      />}

      <TeamApplicationDrawer
        group={selectedGroupForApply}
        onClose={() => setSelectedGroupForApply(null)}
        onSubmit={async (groupId, payload) => {
          await studyGroupService.applyToStudyGroup(groupId, payload);
          await loadData();
        }}
      />
    </MainLayout>
  );
};
