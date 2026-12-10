import React, { useState } from 'react';
import { GroupDocumentItem } from '../../../types/study-group.types';

interface GroupSharedDocumentsProps {
  documents: GroupDocumentItem[];
  currentUserId?: string;
  isLead?: boolean;
  onUpload: (payload: {
    title: string;
    fileUrl: string;
    fileSizeBytes?: number;
  }) => Promise<void>;
  onDelete?: (docId: string) => Promise<void>;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const GroupSharedDocuments: React.FC<GroupSharedDocumentsProps> = ({
  documents,
  currentUserId,
  isLead = false,
  onUpload,
  onDelete,
}) => {
  const [title, setTitle] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim() || !fileUrl.trim()) return;
    if (!isSafeHttpUrl(fileUrl)) {
      setError('Đường dẫn tài liệu phải bắt đầu bằng http:// hoặc https://.');
      return;
    }

    setUploading(true);
    try {
      await onUpload({
        title: title.trim(),
        fileUrl: fileUrl.trim(),
      });
      setTitle('');
      setFileUrl('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu tài liệu nhóm.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-color)',
        borderRadius: 16,
        padding: 18,
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      <div>
        <h4 style={{ margin: 0, fontSize: 15, color: 'var(--text-primary)' }}>
          📂 Kho Tài liệu Nội bộ Nhóm Đồ án ({documents.length})
        </h4>
        <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
          Danh sách metadata chỉ hiển thị với thành viên hiện tại của nhóm. Lưu ý: Tệp lưu trên dịch vụ bên ngoài (Google Drive, GitHub, Figma...) vẫn phụ thuộc quyền chia sẻ tại dịch vụ đó — việc rời/loại thành viên không tự thu hồi quyền truy cập các URL ngoài đã biết.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            padding: '8px 12px',
            borderRadius: 10,
            background: 'var(--color-fog-mist)',
            color: '#b91c1c',
            fontSize: 12,
          }}
        >
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 8,
        }}
      >
        <input
          aria-label="Tên tài liệu nhóm"
          required
          placeholder="Tên tài liệu (VD: Slide Báo cáo Giữa kỳ)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          style={{
            padding: '8px 10px',
            borderRadius: 14,
            background: '#ffffff',
            border: '1px solid var(--border-color)',
            color: 'var(--color-charcoal-ink)',
            fontSize: 13,
          }}
        />
        <input
          aria-label="URL tài liệu nhóm"
          type="url"
          required
          placeholder="URL tài liệu (https://...)"
          value={fileUrl}
          onChange={(e) => setFileUrl(e.target.value)}
          style={{
            padding: '8px 10px',
            borderRadius: 14,
            background: '#ffffff',
            border: '1px solid var(--border-color)',
            color: 'var(--color-charcoal-ink)',
            fontSize: 13,
          }}
        />
        <button
          type="submit"
          disabled={uploading}
          style={{
            padding: '8px 14px',
            borderRadius: 14,
            background: 'var(--brand-primary)',
            border: 'none',
            color: '#fff',
            fontWeight: 600,
            fontSize: 12,
            cursor: 'pointer',
          }}
        >
          {uploading ? 'Đang lưu...' : 'Lưu liên kết'}
        </button>
      </form>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {documents.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            Chưa có tài liệu chung nào trong nhóm.
          </div>
        ) : (
          documents.map((doc) => {
            const canDelete = Boolean(
              onDelete &&
                (isLead ||
                  (currentUserId &&
                    (doc.uploaded_by === currentUserId ||
                      doc.uploader_id === currentUserId)))
            );
            return (
              <div
                key={doc.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                  padding: '10px 14px',
                  borderRadius: 14,
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--color-charcoal-ink)' }}>
                    📄 {doc.title}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                    Chia sẻ bởi {doc.uploader?.full_name || 'Thành viên'} •{' '}
                    {new Date(doc.created_at).toLocaleDateString('vi-VN')}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <a
                    href={doc.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      padding: '6px 12px',
                      borderRadius: 14,
                      background: 'var(--color-fog-mist)',
                      color: 'var(--color-charcoal-ink)',
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    Mở tài liệu ↗
                  </a>
                  {canDelete && onDelete && (
                    <button
                      type="button"
                      onClick={async () => {
                        setError(null);
                        try {
                          await onDelete(doc.id);
                        } catch (err) {
                          setError(
                            err instanceof Error
                              ? err.message
                              : 'Không thể gỡ liên kết tài liệu.'
                          );
                        }
                      }}
                      style={{
                        padding: '6px 10px',
                        borderRadius: 14,
                        background: 'transparent',
                        border: '1px solid var(--border-color)',
                        color: '#b91c1c',
                        fontSize: 12,
                        cursor: 'pointer',
                      }}
                    >
                      Gỡ
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
