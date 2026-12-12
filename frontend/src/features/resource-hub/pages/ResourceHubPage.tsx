import { useSearchParams } from 'react-router-dom';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MainLayout } from '../../../components/layout/MainLayout';
import { PdfViewerModal } from '../../../components/common/PdfViewerModal';
import { useAuth } from '../../../hooks/useAuth';
import { useDemoStore } from '../../../demo/demo.store';
import { identityService } from '../../../services/identity.service';
import { resourceHubService } from '../../../services/resource-hub.service';
import { CourseItem, FacultyItem } from '../../../types/identity.types';
import {
  DocumentItem,
  DocumentType,
  HierarchyFacultyNode,
  ResourcePaginationMeta,
} from '../../../types/resource-hub.types';
import { DocumentCard } from '../components/DocumentCard';
import { FacultyCourseSemesterTree } from '../components/FacultyCourseSemesterTree';
import { UploadResourceModal } from '../components/UploadResourceModal';

export const ResourceHubPage: React.FC = () => {
  const { user } = useAuth();
  const demo = useDemoStore((state) => state.active);
  const [params, setParams] = useSearchParams();
  const code = params.get('code') ?? params.get('courseCode');

  const [viewMode, setViewMode] = useState<'ALL' | 'MINE'>('ALL');
  const [page, setPage] = useState(1);
  const [paginationMeta, setPaginationMeta] = useState<ResourcePaginationMeta | null>(null);

  const [tree, setTree] = useState<HierarchyFacultyNode[]>([]);
  const [faculties, setFaculties] = useState<FacultyItem[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [selectedFacultyId, setSelectedFacultyId] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedSemester, setSelectedSemester] = useState('');
  const [selectedDocType, setSelectedDocType] = useState<DocumentType | ''>('');
  const [keyword, setKeyword] = useState('');
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [editingDoc, setEditingDoc] = useState<DocumentItem | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [catalogState, setCatalogState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [catalogError, setCatalogError] = useState('');
  const documentVersion = useRef(0);
  const catalogVersion = useRef(0);

  const loadHierarchyAndCatalog = useCallback(async () => {
    const version = ++catalogVersion.current;
    setCatalogState('loading');
    setCatalogError('');
    documentVersion.current++;
    try {
      const [hierarchyData, catalogData] = await Promise.all([
        resourceHubService.getHierarchyTree(),
        identityService.getCatalog(),
      ]);
      if (version !== catalogVersion.current) return;
      setTree(hierarchyData);
      setFaculties(catalogData.faculties);
      setCourses(catalogData.courses);
      setCatalogState('ready');
    } catch (err) {
      if (version !== catalogVersion.current) return;
      setCatalogError(err instanceof Error ? err.message : 'Không thể tải danh mục học phần.');
      setCatalogState('error');
    }
  }, []);

  const historicalCourse = code
    ? tree.flatMap(faculty => faculty.courses).find(course => course.code.toUpperCase() === code.trim().toUpperCase())
    : undefined;
  const historicalCourseId = historicalCourse ? String(historicalCourse.id) : undefined;

  useEffect(() => {
    setSelectedCourseId(historicalCourseId || '');
    setPage(1);
  }, [code, historicalCourseId]);

  const loadDocuments = useCallback(async () => {
    const version = ++documentVersion.current;
    setStatusError(null);
    if (catalogState !== 'ready') {
      setLoading(false);
      return;
    }
    setLoading(true);

    if (viewMode === 'MINE') {
      try {
        const res = await resourceHubService.listMyResources(page, 20);
        if (version !== documentVersion.current) return;
        setDocuments(res.items);
        setPaginationMeta(res.meta);
        setStatusError(null);
      } catch (err) {
        if (version === documentVersion.current) {
          setStatusError(
            err instanceof Error ? err.message : 'Không thể tải tài liệu của bạn.'
          );
        }
      } finally {
        if (version === documentVersion.current) setLoading(false);
      }
      return;
    }

    if (code !== null && !historicalCourseId) {
      setDocuments([]);
      setPaginationMeta(null);
      setStatusError('Không tìm thấy học phần. Hãy chọn học phần hợp lệ hoặc xem tất cả tài liệu.');
      setLoading(false);
      return;
    }

    try {
      const res = await resourceHubService.listResourcesWithMeta({
        facultyId: selectedFacultyId || undefined,
        courseId:
          (code ? historicalCourseId : selectedCourseId) ||
          undefined,
        semester: selectedSemester || undefined,
        docType: selectedDocType || undefined,
        q: keyword || undefined,
        page,
        limit: 20,
      });
      if (version !== documentVersion.current) return;
      setDocuments(res.items);
      setPaginationMeta(res.meta);
      setStatusError(null);
    } catch (err) {
      if (version === documentVersion.current) {
        setStatusError(err instanceof Error ? err.message : 'Không thể tải tài liệu.');
      }
    } finally {
      if (version === documentVersion.current) setLoading(false);
    }
  }, [
    viewMode,
    page,
    code,
    catalogState,
    historicalCourseId,
    selectedFacultyId,
    selectedCourseId,
    selectedSemester,
    selectedDocType,
    keyword,
  ]);

  useEffect(() => {
    loadHierarchyAndCatalog();
    return () => {
      catalogVersion.current++;
    };
  }, [loadHierarchyAndCatalog]);

  useEffect(() => {
    loadDocuments();
    return () => {
      documentVersion.current++;
    };
  }, [loadDocuments]);

  const handleDownload = async (docId: string) => {
    setStatusError(null);
    try {
      const res = await resourceHubService.downloadResource(docId);
      window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
      await loadDocuments();
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Không thể mở liên kết tài liệu.'
      );
    }
  };

  const handleVote = async (docId: string, voteType: 'UPVOTE' | 'DOWNVOTE') => {
    setStatusError(null);
    try {
      await resourceHubService.voteResource(docId, voteType);
      await loadDocuments();
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Không thể bình chọn tài liệu.'
      );
    }
  };

  const handleDeleteOwned = async (doc: DocumentItem) => {
    const confirmed = window.confirm(
      `Gỡ liên kết "${doc.title}" khỏi Kho Tài liệu?\nLưu ý: Hệ thống chỉ ẩn metadata trong kho; tệp lưu trên máy chủ bên ngoài sẽ không bị xóa tự động.`
    );
    if (!confirmed) return;

    setStatusError(null);
    setStatusNotice(null);
    try {
      const res = await resourceHubService.deleteResource(doc.id);
      setStatusNotice(
        res.externalFileNote ||
          'Đã gỡ tài liệu khỏi kho. Tệp gốc trên liên kết bên ngoài không bị xóa.'
      );
      await loadHierarchyAndCatalog();
      await loadDocuments();
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : 'Không thể gỡ tài liệu.'
      );
    }
  };

  const totalPages = paginationMeta
    ? Math.max(1, Math.ceil(paginationMeta.total / Math.max(1, paginationMeta.limit)))
    : 1;

  return (
    <MainLayout pageClassName="campus-page campus-resources">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>
              📂 Kho Tài liệu Mở (Academic Resource Hub)
            </h1>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '6px 0 0' }}>
              Chia sẻ liên kết tài liệu học phần theo Khoa/Viện → Mã môn → Kỳ học → Loại tài liệu. Không giới hạn lượt tải theo Karma.
            </p>
          </div>

          <button
            type="button"
            disabled={demo || !user?.isVerifiedStudent || catalogState !== 'ready' || courses.length === 0}
            onClick={() => {
              setEditingDoc(null);
              setShowUploadModal(true);
            }}
            style={{
              background: 'var(--brand-primary)',
              color: '#fff',
              border: 'none',
              padding: '10px 18px',
              borderRadius: 20,
              fontWeight: 700,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            + Chia sẻ Tài liệu mới
          </button>
        </div>

        {/* All vs Owned Resource Switch (M3.6) */}
        {!demo && user?.isVerifiedStudent && (
          <div role="tablist" aria-label="Phạm vi hiển thị tài liệu" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'ALL'}
              onClick={() => {
                setViewMode('ALL');
                setPage(1);
              }}
              style={{
                padding: '7px 14px',
                borderRadius: 20,
                border: '1px solid var(--border-color)',
                background: viewMode === 'ALL' ? 'var(--brand-primary)' : 'var(--bg-secondary)',
                color: viewMode === 'ALL' ? '#fff' : 'var(--text-primary)',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Tất cả tài liệu
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'MINE'}
              onClick={() => {
                setViewMode('MINE');
                setPage(1);
              }}
              style={{
                padding: '7px 14px',
                borderRadius: 20,
                border: '1px solid var(--border-color)',
                background: viewMode === 'MINE' ? 'var(--brand-primary)' : 'var(--bg-secondary)',
                color: viewMode === 'MINE' ? '#fff' : 'var(--text-primary)',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Tài liệu của tôi
            </button>
          </div>
        )}

        {statusNotice && (
          <div
            role="status"
            style={{
              padding: '10px 14px',
              borderRadius: 12,
              background: 'var(--color-highlight-yellow)',
              color: 'var(--color-charcoal-ink)',
              fontSize: 13,
            }}
          >
            {statusNotice}
          </div>
        )}

        {(catalogError || statusError) && (
          <div
            role="alert"
            style={{
              padding: '10px 14px',
              borderRadius: 20,
              background: 'var(--color-fog-mist)',
              color: 'var(--color-charcoal-ink)',
              fontSize: 13,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <span>{catalogError || statusError}</span>
            <button
              type="button"
              onClick={() =>
                catalogState === 'error' ? loadHierarchyAndCatalog() : loadDocuments()
              }
            >
              Thử lại
            </button>
            {code && (
              <button
                type="button"
                data-demo-read-action
                onClick={() => {
                  const next = new URLSearchParams(params);
                  next.delete('code');
                  next.delete('courseCode');
                  setParams(next);
                }}
              >
                Xem tất cả tài liệu
              </button>
            )}
          </div>
        )}

        {viewMode === 'ALL' && (
          <>
            <FacultyCourseSemesterTree
              tree={tree}
              selectedFacultyId={selectedFacultyId}
              selectedCourseId={selectedCourseId}
              selectedSemester={selectedSemester}
              selectedDocType={selectedDocType}
              onSelectFaculty={(id) => {
                setSelectedFacultyId(id);
                setPage(1);
              }}
              onSelectCourse={(id) => {
                setSelectedCourseId(id);
                setPage(1);
                const next = new URLSearchParams(params);
                const course = courses.find((item) => item.id === id);
                if (course) next.set('code', course.code);
                else next.delete('code');
                next.delete('courseCode');
                setParams(next);
              }}
              onSelectSemester={(sem) => {
                setSelectedSemester(sem);
                setPage(1);
              }}
              onSelectDocType={(dt) => {
                setSelectedDocType(dt);
                setPage(1);
              }}
            />

            <input
              aria-label="Từ khóa"
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value);
                setPage(1);
              }}
              placeholder="🔍 Tìm nhanh đề thi, slide bài giảng, tóm tắt công thức hoặc code mẫu..."
            />
          </>
        )}

        {catalogState === 'error' || statusError ? null : catalogState === 'loading' || loading ? (
          <div>Đang tải kho tài liệu...</div>
        ) : documents.length === 0 ? (
          <div
            style={{
              padding: 36,
              textAlign: 'center',
              background: 'var(--bg-card)',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-muted)',
            }}
          >
            {viewMode === 'MINE'
              ? 'Bạn chưa chia sẻ tài liệu nào trong Kho Tài liệu Mở.'
              : 'Chưa có tài liệu nào khớp bộ lọc. Hãy chia sẻ liên kết tài liệu đầu tiên cho cộng đồng học phần!'}
          </div>
        ) : (
          <>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
                gap: 16,
              }}
            >
              {documents.map((doc) => {
                const isOwner = Boolean(!demo && user?.userId && doc.uploader_id === user.userId);
                return (
                  <DocumentCard
                    key={doc.id}
                    doc={doc}
                    isOwner={isOwner}
                    onPreview={(d) => setPreviewDoc(d)}
                    onDownload={handleDownload}
                    onVote={handleVote}
                    onEdit={(d) => {
                      setEditingDoc(d);
                      setShowUploadModal(true);
                    }}
                    onDelete={handleDeleteOwned}
                  />
                );
              })}
            </div>

            {totalPages > 1 && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: 12,
                  paddingTop: 8,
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
                  Trang {page} / {totalPages} ({paginationMeta?.total ?? documents.length} tài liệu)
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

        {previewDoc && (
          <PdfViewerModal
            title={previewDoc.title}
            fileUrl={previewDoc.preview_url || previewDoc.file_url}
            onClose={() => setPreviewDoc(null)}
          />
        )}

        {showUploadModal && (
          <UploadResourceModal
            faculties={faculties}
            courses={courses}
            defaultCourseId={selectedCourseId || undefined}
            initialDoc={editingDoc}
            onClose={() => {
              setShowUploadModal(false);
              setEditingDoc(null);
            }}
            onSubmit={async (payload) => {
              if (editingDoc) {
                await resourceHubService.updateResource(editingDoc.id, payload);
                setStatusNotice('Đã cập nhật metadata tài liệu.');
              } else {
                await resourceHubService.uploadResource(payload);
                setStatusNotice('Đã chia sẻ liên kết tài liệu lên Kho Tài liệu Mở.');
              }
              await loadHierarchyAndCatalog();
              await loadDocuments();
            }}
          />
        )}
      </div>
    </MainLayout>
  );
};
