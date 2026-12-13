import React, { useState } from 'react';
import { toEmbedPreviewUrl } from '../../../components/common/PdfViewerModal';

interface InlinePdfPreviewProps {
  fileUrl: string;
  title: string;
}

function isPreviewableUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  if (rawUrl.startsWith('data:application/pdf;base64,')) return true;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const InlinePdfPreview: React.FC<InlinePdfPreviewProps> = ({
  fileUrl,
  title,
}) => {
  const [embedBlocked, setEmbedBlocked] = useState(false);
  const safeUrl = isPreviewableUrl(fileUrl);
  const embedUrl = safeUrl ? toEmbedPreviewUrl(fileUrl) : '';

  return (
    <div
      style={{
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-lg)',
        overflow: 'hidden',
        backgroundColor: '#ffffff',
      }}
    >
      <div
        style={{
          padding: '10px 16px',
          backgroundColor: 'var(--bg-secondary)',
          borderBottom: '1px solid var(--border-color)',
          fontSize: 13,
          fontWeight: 600,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <span>📄 Xem trước tài liệu: {title}</span>
        {safeUrl && (
          <a
            href={fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{ fontSize: 12 }}
          >
            Mở liên kết gốc ↗
          </a>
        )}
      </div>

      <div
        style={{
          padding: '8px 16px',
          backgroundColor: 'var(--color-fog-mist)',
          borderBottom: '1px solid var(--border-color)',
          fontSize: 12,
          color: 'var(--text-secondary)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <span>
          Lưu ý: Tài liệu được lưu trữ tại liên kết bên ngoài. Nếu khung xem trước bị chặn bởi trang nguồn (Google Drive/GitHub...), hãy mở trực tiếp ở tab mới.
        </span>
        {safeUrl && !embedBlocked && (
          <button
            type="button"
            onClick={() => setEmbedBlocked(true)}
            style={{
              background: 'transparent',
              border: '1px solid var(--border-color)',
              borderRadius: 9,
              padding: '3px 8px',
              fontSize: 11,
              color: 'var(--text-secondary)',
              cursor: 'pointer',
            }}
          >
            Ẩn khung nhúng
          </button>
        )}
      </div>

      {!safeUrl ? (
        <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
          Liên kết tài liệu không hợp lệ hoặc không hỗ trợ xem trước trực tiếp.
        </div>
      ) : embedBlocked ? (
        <div style={{ padding: 28, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
            Bạn đã chuyển sang chế độ mở liên kết trực tiếp bên ngoài.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <a
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                padding: '8px 14px',
                borderRadius: 9,
                background: 'var(--brand-primary)',
                color: '#fff',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              Mở tài liệu ở tab mới ↗
            </a>
            <button
              type="button"
              onClick={() => setEmbedBlocked(false)}
              style={{
                padding: '8px 14px',
                borderRadius: 9,
                background: 'var(--color-fog-mist)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                fontSize: 13,
                cursor: 'pointer',
              }}
            >
              Hiện lại khung xem trước
            </button>
          </div>
        </div>
      ) : (
        <iframe
          src={embedUrl}
          title={title}
          onError={() => setEmbedBlocked(true)}
          style={{
            width: '100%',
            height: 540,
            border: 'none',
            backgroundColor: '#fff',
          }}
        />
      )}
    </div>
  );
};
