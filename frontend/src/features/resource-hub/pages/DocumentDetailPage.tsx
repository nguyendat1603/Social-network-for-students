import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { MainLayout } from '../../../components/layout/MainLayout';
import { APP_ROUTES } from '../../../config/routes.config';
import { useAuth } from '../../../hooks/useAuth';
import { useDemoStore } from '../../../demo/demo.store';
import { identityService } from '../../../services/identity.service';
import { resourceHubService } from '../../../services/resource-hub.service';
import { CourseItem, FacultyItem } from '../../../types/identity.types';
import { DocumentItem } from '../../../types/resource-hub.types';
import { InlinePdfPreview } from '../components/InlinePdfPreview';
import { ResourceReliabilityVote } from '../components/ResourceReliabilityVote';
import { UploadResourceModal } from '../components/UploadResourceModal';

export const DocumentDetailPage: React.FC = () => {
  const { docId } = useParams<{ docId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const demo = useDemoStore((state) => state.active);

  const [doc, setDoc] = useState<DocumentItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [faculties, setFaculties] = useState<FacultyItem[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);

  const loadDetail = useCallback(async () => {
    if (!docId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await resourceHubService.getDetail(docId);
      setDoc(data);
    } catch (err) {
      setDoc(null);
      setLoadError(
        err instanceof Error ? err.message : 'Không thể tải chi tiết tài liệu.'
      );
    } finally {
      setLoading(false);
    }
  }, [docId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleOpenEdit = async () => {
    setError(null);
    try {
      if (faculties.length === 0 || courses.length === 0) {
        const catalog = await identityService.getCatalog();
        setFaculties(catalog.faculties || []);
        setCourses(catalog.courses || []);
      }
      setEditing(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể tải danh mục để chỉnh sửa.'
      );
    }
  };

  const handleDelete = async () => {
    if (!doc) return;
    const confirmed = window.confirm(
      `Gỡ liên kết "${doc.title}" khỏi Kho Tài liệu?\nLưu ý: Tệp lưu trên máy chủ bên ngoài sẽ không bị xóa tự động.`
    );
    if (!confirmed) return;
    setError(null);
    try {
      await resourceHubService.deleteResource(doc.id);
      navigate(APP_ROUTES.RESOURCE_HUB);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gỡ tài liệu.');
    }
  };

  const handleDownload = async () => {
    if (!doc) return;
    setError(null);
    try {
      const res = await resourceHubService.downloadResource(doc.id);
      window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi mở liên kết tài liệu.');
    }
  };

  const handleVote = async (vt: 'UPVOTE' | 'DOWNVOTE') => {
    if (!doc) return;
    setError(null);
    try {
      await resourceHubService.voteResource(doc.id, vt);
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể bình chọn tài liệu.');
    }
  };

  if (loading) {
    return (
      <MainLayout courseCode={doc?.course?.code}>
        <div>Đang tải thông tin tài liệu...</div>
      </MainLayout>
    );
  }

  if (loadError || !doc) {
    return (
      <MainLayout>
        <div role="alert" className="campus-error" style={{ padding: 20, borderRadius: 12 }}>
          <p style={{ margin: '0 0 12px' }}>
            {loadError || 'Không tìm thấy tài liệu hoặc tài liệu đã bị gỡ.'}
          </p>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={loadDetail}>
              Thử lại
            </button>
            <Link to={APP_ROUTES.RESOURCE_HUB}>← Quay lại Kho Tài liệu Mở</Link>
          </div>
        </div>
      </MainLayout>
    );
  }

  const isOwner = Boolean(!demo && user?.userId && doc.uploader_id === user.userId);

  return (
    <MainLayout courseCode={doc?.course?.code}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <Link to={APP_ROUTES.RESOURCE_HUB} style={{ fontSize: 13 }}>
          ← Quay lại Kho Tài liệu Mở
        </Link>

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
            <div style={{ fontSize: 12, color: 'var(--color-charcoal-ink)', fontWeight: 700 }}>
              [{doc.faculty?.code}] → #{doc.course?.code} ({doc.course?.name}) → Kỳ {doc.semester} → {doc.doc_type}
            </div>
            <h1 style={{ fontSize: 21, fontWeight: 800, marginTop: 4 }}>
              {doc.title}
            </h1>
            {doc.description && (
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                {doc.description}
              </p>
            )}
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
              Chia sẻ bởi: <strong>{doc.uploader?.full_name || 'Sinh viên đóng góp'}</strong> · Tệp: {doc.file_name} · ⬇{' '}
              {doc.download_count} lượt mở
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <ResourceReliabilityVote
              upvoteCount={doc.upvote_count}
              downvoteCount={doc.downvote_count}
              onVote={handleVote}
            />
            <button
              type="button"
              onClick={handleDownload}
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
              ↗ Mở / Tải từ liên kết ngoài
            </button>
            {isOwner && (
              <>
                <button
                  type="button"
                  onClick={handleOpenEdit}
                  style={{
                    background: 'var(--color-fog-mist)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--color-charcoal-ink)',
                    padding: '9px 14px',
                    borderRadius: 20,
                    fontWeight: 600,
                    fontSize: 12,
                    cursor: 'pointer',
                  }}
                >
                  ✏️ Sửa
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  style={{
                    background: 'transparent',
                    border: '1px solid var(--border-color)',
                    color: '#b91c1c',
                    padding: '9px 14px',
                    borderRadius: 20,
                    fontWeight: 600,
                    fontSize: 12,
                    cursor: 'pointer',
                  }}
                >
                  🗑️ Gỡ khỏi kho
                </button>
              </>
            )}
          </div>
        </div>

        <InlinePdfPreview
          fileUrl={doc.preview_url || doc.file_url}
          title={doc.title}
        />

        {editing && (
          <UploadResourceModal
            faculties={faculties}
            courses={courses}
            initialDoc={doc}
            onClose={() => setEditing(false)}
            onSubmit={async (payload) => {
              await resourceHubService.updateResource(doc.id, payload);
              await loadDetail();
            }}
          />
        )}
      </div>
    </MainLayout>
  );
};
