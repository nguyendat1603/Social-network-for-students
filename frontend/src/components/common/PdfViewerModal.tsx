import React from 'react';

export function toEmbedPreviewUrl(rawUrl: string): string {
  if (!rawUrl || rawUrl.startsWith('data:application/pdf;base64,')) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();

    if (host === 'drive.google.com') {
      const fileMatch = parsed.pathname.match(/^\/file\/d\/([^/]+)/);
      if (fileMatch) {
        return `https://drive.google.com/file/d/${fileMatch[1]}/preview`;
      }
      const folderMatch = parsed.pathname.match(/^\/drive\/(?:u\/\d+\/)?folders\/([^/?#]+)/);
      if (folderMatch) {
        return `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderMatch[1])}#list`;
      }
      const idParam = parsed.searchParams.get('id');
      if (idParam && (parsed.pathname === '/open' || parsed.pathname === '/uc')) {
        return `https://drive.google.com/file/d/${encodeURIComponent(idParam)}/preview`;
      }
    }

    if (host === 'docs.google.com') {
      const docsMatch = parsed.pathname.match(/^\/(document|spreadsheets|presentation)\/d\/([^/]+)/);
      if (docsMatch) {
        return `https://docs.google.com/${docsMatch[1]}/d/${docsMatch[2]}/preview`;
      }
    }
  } catch {
    return rawUrl;
  }
  return rawUrl;
}

interface PdfViewerModalProps {
  title: string;
  fileUrl: string;
  onClose: () => void;
}

export const PdfViewerModal: React.FC<PdfViewerModalProps> = ({
  title,
  fileUrl,
  onClose,
}) => {
  const embedUrl = toEmbedPreviewUrl(fileUrl);
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(2, 6, 23, 0.82)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
        padding: 24,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 960,
          height: '85vh',
          backgroundColor: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-lg)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '12px 18px',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <strong style={{ fontSize: 14 }}>📄 Xem trước PDF: {title}</strong>
          <div style={{ display: 'flex', gap: 10 }}>
            <a
              href={fileUrl}
              target="_blank"
              rel="noreferrer"
              style={{
                padding: '5px 12px',
                borderRadius: 20,
                background: 'var(--brand-primary)',
                color: '#ffffff',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              Mở tab mới
            </a>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: 'transparent',
                border: '1px solid var(--border-color)',
                color: 'var(--text-secondary)',
                padding: '5px 12px',
                borderRadius: 20,
                fontSize: 12,
              }}
            >
              Đóng
            </button>
          </div>
        </div>
        <iframe
          src={embedUrl}
          title={title}
          style={{ width: '100%', flex: 1, border: 'none', background: '#fff' }}
        />
      </div>
    </div>
  );
};
