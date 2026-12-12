import React, { useEffect, useState } from 'react';
import { useDialog } from '../../../hooks/useDialog';
import {
  AcademicReportTargetType,
  ReportReasonCode,
} from '../../../types/moderation.types';
import { moderationService } from '../../../services/moderation.service';
import styles from '../ModerationAdmin.module.css';

interface ReportViolationModalProps {
  isOpen: boolean;
  targetType: AcademicReportTargetType;
  targetId: string;
  targetTitle?: string;
  onClose: () => void;
  onSuccess?: () => void;
}

const REASONS: Array<{ code: ReportReasonCode; label: string; desc: string }> = [
  {
    code: 'LEAKED_EXAM',
    label: 'Đề thi cấm tiết lộ / Gian lận học thuật',
    desc: 'Đề thi bảo mật của trường hoặc tài liệu cấm chia sẻ trái phép',
  },
  {
    code: 'HARASSMENT_TOXIC',
    label: 'Ngôn từ công kích / Quấy rối / Độc hại',
    desc: 'Xúc phạm danh dự, kỳ thị hoặc vi phạm chuẩn mực văn hóa đại học',
  },
  {
    code: 'COPYRIGHT_WRONG_DOC',
    label: 'Tài liệu sai kiến thức / Vi phạm bản quyền',
    desc: 'Nội dung gây hiểu lầm nghiêm trọng trong học tập hoặc vi phạm bản quyền',
  },
  {
    code: 'SPAM',
    label: 'Spam / Quảng cáo trái phép',
    desc: 'Đăng tin rác lặp lại hoặc nội dung không liên quan đến đời sống học thuật',
  },
];

export const ReportViolationModal: React.FC<ReportViolationModalProps> = ({
  isOpen,
  targetType,
  targetId,
  targetTitle,
  onClose,
  onSuccess,
}) => {
  const [reasonCode, setReasonCode] = useState<ReportReasonCode>('LEAKED_EXAM');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{
    autoHidden: boolean;
    currentReportCount: number;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setReasonCode('LEAKED_EXAM');
      setDescription('');
      setError(null);
      setSubmittedResult(null);
    }
  }, [isOpen, targetType, targetId]);

  const handleClose = () => {
    if (submitting) return;
    const completed = submittedResult !== null;
    onClose();
    if (completed && onSuccess) onSuccess();
  };
  const dialogRef = useDialog(handleClose, isOpen);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await moderationService.submitReport({
        targetType,
        targetId,
        reasonCode,
        description: description.trim() || undefined,
      });

      setSubmittedResult({
        autoHidden: res.autoHidden,
        currentReportCount: res.currentReportCount,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi báo cáo vi phạm.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Báo cáo vi phạm"
      tabIndex={-1}
      className={styles.modalOverlay}
    >
      <div className={styles.modalCard}>
        <div className={styles.modalHeader}>
          <h3 className={styles.modalTitle}>🚩 Báo cáo vi phạm tiêu chuẩn cộng đồng</h3>
          <button
            type="button"
            disabled={submitting}
            onClick={handleClose}
            aria-label="Đóng hộp thoại báo cáo"
            className={styles.btn}
          >
            ✕
          </button>
        </div>

        {submittedResult ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'center', padding: '12px 0' }}>
            <div style={{ fontSize: 32 }}>✅</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-charcoal-ink)' }}>
              Báo cáo của bạn đã được ghi nhận!
            </div>
            <p className={styles.subtitle}>
              Nội dung này hiện có <strong>{submittedResult.currentReportCount}</strong> người báo cáo độc lập cho lý do đã chọn.
            </p>
            {submittedResult.autoHidden && (
              <div className={styles.infoBox}>
                ⚡ Nội dung này đã đạt ngưỡng tự động tạm ẩn và đang chờ Ban quản trị kiểm duyệt. Không có hình phạt nào được áp dụng trước khi kiểm duyệt viên xác minh.
              </div>
            )}
            <button type="button" onClick={handleClose} className={`${styles.btn} ${styles.btnPrimary}`}>
              Đóng cửa sổ
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {targetTitle && (
              <div className={styles.metaBox}>
                <span>
                  Đối tượng: <strong>{targetTitle}</strong> ({targetType})
                </span>
              </div>
            )}

            {error && (
              <div role="alert" className={styles.alert}>
                <span>{error}</span>
              </div>
            )}

            <div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
                Chọn lý do vi phạm *
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {REASONS.map((r) => (
                  <label
                    key={r.code}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 8,
                      padding: 10,
                      borderRadius: 9,
                      background: reasonCode === r.code ? 'var(--color-fog-mist)' : 'var(--bg-elevated)',
                      border: '1px solid var(--border-color)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="radio"
                      name="reportReason"
                      value={r.code}
                      checked={reasonCode === r.code}
                      onChange={() => setReasonCode(r.code)}
                      style={{ marginTop: 2 }}
                    />
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-charcoal-ink)' }}>
                        {r.label}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                        {r.desc}
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <label className={styles.filterField}>
              Mô tả chi tiết bằng chứng vi phạm (tùy chọn)
              <textarea
                id="ReportViolationModal-field-1"
                rows={3}
                maxLength={1000}
                placeholder="Cung cấp thêm chi tiết giúp kiểm duyệt viên xử lý chính xác hơn..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={styles.textarea}
              />
            </label>

            <div className={styles.actionsRow}>
              <button type="button" disabled={submitting} onClick={handleClose} className={styles.btn}>
                Hủy
              </button>
              <button type="submit" disabled={submitting} className={`${styles.btn} ${styles.btnDanger}`}>
                {submitting ? 'Đang gửi...' : 'Gửi báo cáo vi phạm'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
