import React, { useEffect, useState } from 'react';
import { useDialog } from '../../../hooks/useDialog';
import { moderationService } from '../../../services/moderation.service';
import {
  ModerationQueueItem,
  TracedAnonymousAuthorResponse,
} from '../../../types/moderation.types';
import styles from '../ModerationAdmin.module.css';

interface AnonymousTraceModalProps {
  item: ModerationQueueItem | null;
  actorId?: string;
  actorRole?: string;
  onClose: () => void;
  onTracedAuditRecorded?: () => void;
  onOpenSanctionForUser?: (user: {
    id: string;
    fullName: string;
    email: string;
    role: 'UNVERIFIED_USER' | 'VERIFIED_STUDENT' | 'MODERATOR' | 'ADMIN';
    status: 'ACTIVE' | 'WARNED' | 'SUSPENDED' | 'BANNED';
  }) => void;
}

export const AnonymousTraceModal: React.FC<AnonymousTraceModalProps> = ({
  item,
  actorId,
  actorRole,
  onClose,
  onTracedAuditRecorded,
  onOpenSanctionForUser,
}) => {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  // Ephemeral component state ONLY — cleared immediately on close/unmount, never persisted.
  const [result, setResult] = useState<TracedAnonymousAuthorResponse | null>(null);

  useEffect(() => {
    setReason('');
    setError('');
    setResult(null);
    setSubmitting(false);
  }, [item?.target_type, item?.target_id]);

  const handleClose = () => {
    if (submitting) return;
    setResult(null);
    setReason('');
    setError('');
    onClose();
  };

  const dialogRef = useDialog(handleClose, Boolean(item));

  if (!item) return null;
  if (
    item.target_type !== 'POST' &&
    item.target_type !== 'COMMENT' &&
    item.target_type !== 'COURSE_REVIEW'
  ) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const trimmed = reason.trim();
    if (trimmed.length < 10) {
      setError('Vui lòng nhập lý do truy vết rõ ràng (tối thiểu 10 ký tự).');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const traced = await moderationService.traceAnonymousAuthor({
        targetType: item.target_type as 'POST' | 'COMMENT' | 'COURSE_REVIEW',
        targetId: item.target_id,
        reason: trimmed,
      });
      setResult(traced);
      onTracedAuditRecorded?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể truy vết danh tính tác giả.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Truy vết tác giả ẩn danh"
      tabIndex={-1}
      className={styles.modalOverlay}
    >
      <div className={styles.modalCard}>
        <div className={styles.modalHeader}>
          <h3 className={styles.modalTitle}>🔍 Truy vết danh tính tác giả ẩn danh</h3>
          <button
            type="button"
            disabled={submitting}
            onClick={handleClose}
            aria-label="Đóng hộp thoại truy vết"
            className={styles.btn}
          >
            ✕
          </button>
        </div>

        <div className={styles.infoBox}>
          Thao tác này chỉ áp dụng cho nội dung ẩn danh đã có báo cáo vi phạm. Mọi yêu cầu truy vết đều được ghi nhận bắt buộc vào <strong>Nhật ký quản trị bất biến</strong> (người thực hiện, mục tiêu, lý do, thời điểm). Thông tin hiển thị tạm thời và không lưu trên trình duyệt.
        </div>

        <div className={styles.metaBox}>
          <span>
            Mục tiêu: <strong>{item.target_type}</strong> · <code>{item.target_id.slice(0, 8)}…</code>
          </span>
          <span>{item.report_count} báo cáo</span>
        </div>

        {error && (
          <div role="alert" className={styles.alert}>
            <span>{error}</span>
          </div>
        )}

        {result ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className={styles.notice}>
              Đã ghi nhật ký truy vết (Mã audit: <code>{result.auditLogId.slice(0, 8)}…</code>)
            </div>
            <div className={styles.card}>
              <div style={{ fontSize: 14, fontWeight: 700 }}>{result.author.fullName}</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Email: <strong>{result.author.email}</strong>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                MSSV: <strong>{result.author.studentCode || 'Chưa cập nhật'}</strong> • Vai trò: <strong>{result.author.role}</strong> • Trạng thái: <strong>{result.author.accountStatus}</strong> • Karma: <strong>{result.author.karmaPoints}</strong>
              </div>
            </div>

            <div className={styles.actionsRow}>
              {onOpenSanctionForUser &&
                result.author.userId !== actorId &&
                (actorRole === 'ADMIN' ||
                  (result.author.role !== 'ADMIN' && result.author.role !== 'MODERATOR')) && (
                <button
                  type="button"
                  onClick={() => {
                    const author = result.author;
                    handleClose();
                    onOpenSanctionForUser({
                      id: author.userId,
                      fullName: author.fullName,
                      email: author.email,
                      role: author.role,
                      status: author.accountStatus,
                    });
                  }}
                  className={`${styles.btn} ${styles.btnWarn}`}
                >
                  ⚖️ Áp dụng chế tài tài khoản...
                </button>
              )}
              <button type="button" onClick={handleClose} className={`${styles.btn} ${styles.btnPrimary}`}>
                Đóng & xóa khỏi màn hình
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label className={styles.filterField}>
              Lý do truy vết danh tính (bắt buộc, tối thiểu 10 ký tự) *
              <textarea
                id="AnonymousTraceModal-reason"
                rows={3}
                required
                minLength={10}
                maxLength={1000}
                placeholder="VD: Nội dung ẩn danh bị báo cáo phát tán đề thi mật, cần xác minh tài khoản để xem xét chế tài..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className={styles.textarea}
              />
            </label>

            <div className={styles.actionsRow}>
              <button type="button" disabled={submitting} onClick={handleClose} className={styles.btn}>
                Hủy
              </button>
              <button type="submit" disabled={submitting} className={`${styles.btn} ${styles.btnPrimary}`}>
                {submitting ? 'Đang ghi nhận & truy vết...' : 'Xác nhận truy vết có audit'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
