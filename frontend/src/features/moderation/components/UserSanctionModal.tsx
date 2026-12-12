import React, { useEffect, useState } from 'react';
import { useDialog } from '../../../hooks/useDialog';
import {
  AccountStatus,
  SanctionActionType,
  SanctionDurationDays,
} from '../../../types/moderation.types';
import styles from '../ModerationAdmin.module.css';

export interface SanctionTargetUser {
  id: string;
  fullName: string;
  email: string;
  role: 'UNVERIFIED_USER' | 'VERIFIED_STUDENT' | 'MODERATOR' | 'ADMIN';
  status: AccountStatus;
}

interface UserSanctionModalProps {
  target: SanctionTargetUser | null;
  actorRole: string;
  onClose: () => void;
  onSubmit: (payload: {
    userId: string;
    action: SanctionActionType;
    reason: string;
    durationDays?: SanctionDurationDays | null;
  }) => Promise<void>;
}

export const UserSanctionModal: React.FC<UserSanctionModalProps> = ({
  target,
  actorRole,
  onClose,
  onSubmit,
}) => {
  const isAdmin = actorRole === 'ADMIN';
  const [action, setAction] = useState<SanctionActionType>('WARN');
  const [durationDays, setDurationDays] = useState<SanctionDurationDays>(7);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (target) {
      setAction(target.status === 'SUSPENDED' ? 'TEMPORARY_BAN' : 'WARN');
      setDurationDays(7);
      setReason('');
      setError('');
      setSubmitting(false);
    }
  }, [target?.id, target?.status]);

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const dialogRef = useDialog(handleClose, Boolean(target));

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setError('Vui lòng nhập lý do chế tài từ 5 ký tự trở lên.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onSubmit({
        userId: target.id,
        action,
        reason: trimmed,
        durationDays: action === 'TEMPORARY_BAN' ? durationDays : null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thực thi chế tài tài khoản.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Áp dụng chế tài tài khoản"
      tabIndex={-1}
      className={styles.modalOverlay}
    >
      <div className={styles.modalCard}>
        <div className={styles.modalHeader}>
          <h3 className={styles.modalTitle}>⚖️ Áp dụng chế tài tài khoản</h3>
          <button
            type="button"
            disabled={submitting}
            onClick={handleClose}
            aria-label="Đóng hộp thoại chế tài"
            className={styles.btn}
          >
            ✕
          </button>
        </div>

        <div className={styles.metaBox}>
          <div>
            <strong>{target.fullName}</strong> ({target.email})
          </div>
          <span className={styles.badge}>
            {target.role} · {target.status}
          </span>
        </div>

        {error && (
          <div role="alert" className={styles.alert}>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label className={styles.filterField}>
            Hình thức chế tài *
            <select
              id="UserSanctionModal-action"
              value={action}
              onChange={(e) => setAction(e.target.value as SanctionActionType)}
              className={styles.select}
            >
              {target.status !== 'SUSPENDED' && (
                <option value="WARN">⚠️ Cảnh cáo không khóa tài khoản (WARNED)</option>
              )}
              <option value="TEMPORARY_BAN">⛔ Đình chỉ tạm thời (SUSPENDED — thu hồi mọi phiên)</option>
              {isAdmin && (
                <option value="PERMANENT_BAN">🚫 Khóa tài khoản vĩnh viễn (BANNED — thu hồi mọi phiên)</option>
              )}
            </select>
          </label>

          {action === 'TEMPORARY_BAN' && (
            <label className={styles.filterField}>
              Thời hạn đình chỉ tạm thời *
              <select
                id="UserSanctionModal-duration"
                value={durationDays}
                onChange={(e) => setDurationDays(Number(e.target.value) as SanctionDurationDays)}
                className={styles.select}
              >
                <option value={1}>1 ngày</option>
                <option value={7}>7 ngày</option>
                <option value={30}>30 ngày</option>
              </select>
            </label>
          )}

          {action !== 'WARN' && (
            <div className={styles.infoBox}>
              Toàn bộ phiên đăng nhập hiện hành của người dùng sẽ bị thu hồi ngay lập tức. Khi hết hạn đình chỉ hoặc được khôi phục, các phiên cũ sẽ không được kích hoạt lại; người dùng phải đăng nhập mới.
            </div>
          )}

          <label className={styles.filterField}>
            Lý do chế tài (bắt buộc, lưu nhật ký quản trị) *
            <textarea
              id="UserSanctionModal-reason"
              rows={3}
              required
              minLength={5}
              maxLength={1000}
              placeholder="Ghi rõ căn cứ vi phạm và quyết định xử lý..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className={styles.textarea}
            />
          </label>

          <div className={styles.actionsRow}>
            <button type="button" disabled={submitting} onClick={handleClose} className={styles.btn}>
              Hủy
            </button>
            <button type="submit" disabled={submitting} className={`${styles.btn} ${styles.btnDanger}`}>
              {submitting ? 'Đang thực thi...' : 'Xác nhận áp dụng chế tài'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
