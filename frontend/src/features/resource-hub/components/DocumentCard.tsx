import React from 'react';
import { Link } from 'react-router-dom';
import { DocumentItem } from '../../../types/resource-hub.types';
import { ResourceReliabilityVote } from './ResourceReliabilityVote';

interface DocumentCardProps {
  doc: DocumentItem;
  isOwner?: boolean;
  onPreview: (doc: DocumentItem) => void;
  onDownload: (docId: string) => void;
  onVote: (docId: string, voteType: 'UPVOTE' | 'DOWNVOTE') => void;
  onEdit?: (doc: DocumentItem) => void;
  onDelete?: (doc: DocumentItem) => void;
}

const DOC_BADGE_MAP: Record<string, { label: string; color: string }> = {
  MIDTERM_EXAM: { label: 'Đề thi Giữa kỳ', color: '#b45309' },
  FINAL_EXAM: { label: 'Đề thi Cuối kỳ', color: '#b91c1c' },
  ASSIGNMENT_PROJECT: { label: 'BTL / Code mẫu', color: '#1d4ed8' },
  LECTURE_SLIDE: { label: 'Slide Bài giảng', color: '#047857' },
  SUMMARY_NOTE: { label: 'Tóm tắt Lý thuyết', color: '#6d28d9' },
};

export const DocumentCard: React.FC<DocumentCardProps> = ({
  doc,
  isOwner = false,
  onPreview,
  onDownload,
  onVote,
  onEdit,
  onDelete,
}) => {
  const badge = DOC_BADGE_MAP[doc.doc_type] || {
    label: doc.doc_type,
    color: 'var(--color-charcoal-ink)',
  };

  const isPendingModeration = doc.status === 'HIDDEN_PENDING_REVIEW';

  return (
    <div
      style={{
        backgroundColor: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-lg)',
        padding: 18,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: '3px 8px',
              borderRadius: 20,
              backgroundColor: 'var(--color-fog-mist)',
              color: badge.color,
            }}
          >
            {badge.label}
          </span>
          {doc.course && (
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-charcoal-ink)' }}>
              #{doc.course.code}
            </span>
          )}
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            · Kỳ {doc.semester}
          </span>
          {isPendingModeration && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: 20,
                backgroundColor: 'var(--color-sand-wash)',
                color: 'var(--color-charcoal-ink)',
              }}
            >
              ⏳ Đang tạm ẩn chờ duyệt
            </span>
          )}
        </div>

        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          ⬇ {doc.download_count} lượt mở
        </span>
      </div>

      <Link
        to={`/resources/${doc.id}`}
        style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-charcoal-ink)' }}
      >
        {doc.title}
      </Link>

      {doc.description && (
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
          {doc.description}
        </p>
      )}

      <div
        style={{
          fontSize: 12,
          color: 'var(--text-muted)',
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <span>
          Chia sẻ bởi: <strong>{doc.uploader?.full_name || 'Sinh viên'}</strong>
        </span>
        <span>Tệp ngoài: {doc.file_name}</span>
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderTop: '1px solid var(--border-color)',
          paddingTop: 10,
          marginTop: 4,
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <ResourceReliabilityVote
          upvoteCount={doc.upvote_count}
          downvoteCount={doc.downvote_count}
          onVote={(vt) => onVote(doc.id, vt)}
        />

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => onPreview(doc)}
            style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-color)',
              color: 'var(--color-charcoal-ink)',
              padding: '6px 12px',
              borderRadius: 20,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            👁️ Xem trước
          </button>
          <button
            type="button"
            onClick={() => onDownload(doc.id)}
            style={{
              background: 'var(--brand-primary)',
              border: 'none',
              color: '#fff',
              padding: '6px 12px',
              borderRadius: 20,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            ↗ Mở liên kết
          </button>
        </div>
      </div>

      {isOwner && (onEdit || onDelete) && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
            paddingTop: 6,
            borderTop: '1px dashed var(--border-color)',
          }}
        >
          {onEdit && !isPendingModeration && (
            <button
              type="button"
              onClick={() => onEdit(doc)}
              style={{
                background: 'var(--color-fog-mist)',
                border: '1px solid var(--border-color)',
                color: 'var(--color-charcoal-ink)',
                padding: '5px 12px',
                borderRadius: 20,
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              ✏️ Sửa metadata
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(doc)}
              style={{
                background: 'transparent',
                border: '1px solid var(--border-color)',
                color: '#b91c1c',
                padding: '5px 12px',
                borderRadius: 20,
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              🗑️ Gỡ khỏi kho
            </button>
          )}
        </div>
      )}
    </div>
  );
};
