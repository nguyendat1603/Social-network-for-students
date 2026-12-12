import React, { useState } from 'react';
import { useDialog } from '../../../hooks/useDialog';
import {
  ModerationQueueItem,
  PaginationMeta,
  ReportTargetType,
} from '../../../types/moderation.types';
import styles from '../ModerationAdmin.module.css';

interface ModerationQueueTableProps {
  items: ModerationQueueItem[];
  meta: PaginationMeta;
  actorId?: string;
  loading?: boolean;
  onPageChange: (nextPage: number) => void;
  onResolve: (
    targetType: ReportTargetType,
    targetId: string,
    status: 'RESOLVED_REMOVED' | 'RESOLVED_DISMISSED',
    reason: string
  ) => Promise<void>;
  onDirectModerate: (
    targetType: ReportTargetType,
    targetId: string,
    action: 'HIDE_CONTENT' | 'RESTORE_CONTENT' | 'DELETE_CONTENT',
    reason: string
  ) => Promise<void>;
  onTraceClick: (item: ModerationQueueItem) => void;
}

type PendingDecision = {
  item: ModerationQueueItem;
  mode: 'DISMISS' | 'REMOVE' | 'DIRECT_REMOVE' | 'HIDE' | 'RESTORE' | 'ARCHIVE_LEGACY';
  title: string;
  description: string;
  defaultReason: string;
  confirmLabel: string;
  danger?: boolean;
};

const REASON_LABELS: Record<string, string> = {
  LEAKED_EXAM: 'Đề thi cấm leak',
  SCAM_HOUSING: 'Lịch sử: SCAM_HOUSING',
  HARASSMENT_TOXIC: 'Công kích / Độc hại',
  COPYRIGHT_WRONG_DOC: 'Tài liệu sai / Bản quyền',
  SPAM: 'Spam quảng cáo',
};

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  PUBLISHED: { label: 'Đang hiển thị (PUBLISHED)', cls: styles.badgeSuccess },
  HIDDEN_PENDING_REVIEW: { label: 'Tạm ẩn chờ duyệt (HIDDEN)', cls: styles.badgeWarn },
  DELETED: { label: 'Đã gỡ mềm (DELETED)', cls: styles.badgeDanger },
  RETIRED: { label: 'Lịch sử đã ngừng (RETIRED)', cls: styles.badgeMuted },
};

export const ModerationQueueTable: React.FC<ModerationQueueTableProps> = ({
  items,
  meta,
  actorId,
  loading = false,
  onPageChange,
  onResolve,
  onDirectModerate,
  onTraceClick,
}) => {
  const [decision, setDecision] = useState<PendingDecision | null>(null);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  const closeDecision = () => {
    if (submitting) return;
    setDecision(null);
    setReason('');
    setModalError('');
  };

  const dialogRef = useDialog(closeDecision, Boolean(decision));

  const openDecision = (next: PendingDecision) => {
    setDecision(next);
    setReason(next.defaultReason);
    setModalError('');
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decision || submitting) return;
    const trimmed = reason.trim();
    if (trimmed.length < 5) {
      setModalError('Vui lòng nhập lý do kiểm duyệt từ 5 ký tự trở lên.');
      return;
    }
    setModalError('');
    setSubmitting(true);
    try {
      const { item, mode } = decision;
      if (mode === 'DISMISS' || mode === 'ARCHIVE_LEGACY') {
        await onResolve(item.target_type, item.target_id, 'RESOLVED_DISMISSED', trimmed);
      } else if (mode === 'REMOVE') {
        await onResolve(item.target_type, item.target_id, 'RESOLVED_REMOVED', trimmed);
      } else if (mode === 'DIRECT_REMOVE') {
        await onDirectModerate(item.target_type, item.target_id, 'DELETE_CONTENT', trimmed);
      } else if (mode === 'HIDE') {
        await onDirectModerate(item.target_type, item.target_id, 'HIDE_CONTENT', trimmed);
      } else if (mode === 'RESTORE') {
        await onDirectModerate(item.target_type, item.target_id, 'RESTORE_CONTENT', trimmed);
      }
      setDecision(null);
      setReason('');
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Không thể thực hiện quyết định kiểm duyệt.');
    } finally {
      setSubmitting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(meta.total / Math.max(1, meta.limit)));

  if (items.length === 0) {
    return (
      <div className={styles.emptyState}>
        🎉 Hiện không có mục nào phù hợp trong hàng đợi kiểm duyệt.
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className={styles.list}>
        {items.map((item) => {
          const retired =
            item.target_type === 'MARKETPLACE_ITEM' || item.target_type === 'HOUSING_LISTING';
          const status = item.target_content?.status || (retired ? 'RETIRED' : 'UNKNOWN');
          const statusMeta = STATUS_BADGE[status] || { label: status, cls: styles.badgeMuted };
          const hasPending = item.reports.some((r) => r.status === 'PENDING');
          const isAnonymous = Boolean(item.target_content?.is_anonymous);
          const canTrace = Boolean(item.target_content?.can_trace_anonymous) && !retired;
          const ownerRemoved = Boolean(item.target_content?.owner_removed);
          const isOwnNamedContent = Boolean(!isAnonymous && actorId && item.target_content?.author_id === actorId);

          return (
            <article key={`${item.target_type}:${item.target_id}`} className={styles.card}>
              <div className={styles.cardHeader}>
                <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                  <div className={styles.badgeRow} style={{ marginBottom: 6 }}>
                    <span className={styles.badge}>
                      {retired ? `Lịch sử đã ngừng: ${item.target_type}` : item.target_type}
                    </span>
                    <span className={`${styles.badge} ${statusMeta.cls}`}>{statusMeta.label}</span>
                    <span className={styles.badge}>
                      {REASON_LABELS[item.latest_reason] || item.latest_reason}
                    </span>
                    {ownerRemoved && (
                      <span className={`${styles.badge} ${styles.badgeMuted}`}>
                        Tác giả đã tự gỡ
                      </span>
                    )}
                  </div>
                  <h4 style={{ margin: 0, fontSize: 15, color: 'var(--text-primary)' }}>
                    {item.target_content?.title || `Nội dung #${item.target_id.slice(0, 8)}`}
                  </h4>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                    Mã mục tiêu: <code>{item.target_id}</code> • Báo cáo mới nhất:{' '}
                    {new Date(item.latest_reported_at).toLocaleString('vi-VN')}
                  </div>
                </div>

                <span className={`${styles.badge} ${styles.badgeDanger}`}>
                  🚩 {item.report_count} báo cáo ({item.unique_reporters_count} SV độc lập)
                </span>
              </div>

              {item.target_content?.content && (
                <div className={styles.snippet}>{item.target_content.content}</div>
              )}

              {/* Author privacy-safe block: NEVER exposes anonymous author in queue */}
              <div className={styles.metaBox}>
                <div>
                  {isAnonymous ? (
                    <span>
                      🎭 <strong>Nội dung đăng ẩn danh</strong> — danh tính tác giả được bảo vệ khỏi bản xem trước hàng đợi.
                    </span>
                  ) : retired ? (
                    <span>Bản ghi thuộc tính năng đã ngừng; chỉ được lưu lịch sử báo cáo.</span>
                  ) : (
                    <span>
                      Tác giả hiển thị:{' '}
                      <strong>{item.target_content?.author_name || 'Không xác định'}</strong>
                    </span>
                  )}
                </div>

                {canTrace && (
                  <button
                    type="button"
                    onClick={() => onTraceClick(item)}
                    className={styles.btn}
                  >
                    🔍 Truy vết tác giả ẩn danh
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Danh sách báo cáo ({item.reports.length}):
                </div>
                {item.reports.map((r) => (
                  <div
                    key={r.id}
                    style={{
                      fontSize: 12,
                      color: 'var(--text-muted)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 6,
                    }}
                  >
                    <span>
                      • <strong>{r.reporter?.full_name || 'Sinh viên'}</strong> ({r.reason_code}):{' '}
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {r.description || 'Không có mô tả thêm'}
                      </span>
                    </span>
                    <span>{new Date(r.created_at).toLocaleString('vi-VN')}</span>
                  </div>
                ))}
              </div>

              <div className={styles.actionsRow}>
                {retired ? (
                  hasPending && (
                    <button
                      type="button"
                      onClick={() =>
                        openDecision({
                          item,
                          mode: 'ARCHIVE_LEGACY',
                          title: 'Lưu lịch sử báo cáo cũ',
                          description:
                            'Báo cáo sẽ được đóng để lưu lịch sử mà không sửa bảng Marketplace/Housing hay điểm Karma.',
                          defaultReason: 'Lưu lịch sử báo cáo tính năng đã ngừng hỗ trợ.',
                          confirmLabel: 'Xác nhận lưu lịch sử',
                        })
                      }
                      className={styles.btn}
                    >
                      Lưu lịch sử báo cáo
                    </button>
                  )
                ) : (
                  <>
                    {status === 'PUBLISHED' && (
                      <button
                        type="button"
                        onClick={() =>
                          openDecision({
                            item,
                            mode: 'HIDE',
                            title: 'Tạm ẩn nội dung chờ kiểm duyệt',
                            description:
                              'Nội dung sẽ tạm ẩn khỏi sinh viên để xem xét thêm. Không trừ Karma khi chỉ tạm ẩn.',
                            defaultReason: 'Tạm ẩn nội dung để xác minh báo cáo vi phạm.',
                            confirmLabel: 'Xác nhận tạm ẩn',
                          })
                        }
                        className={`${styles.btn} ${styles.btnWarn}`}
                      >
                        ⏸ Tạm ẩn nội dung
                      </button>
                    )}

                    {hasPending && !isOwnNamedContent && (
                      <button
                        type="button"
                        onClick={() =>
                          openDecision({
                            item,
                            mode: 'DISMISS',
                            title:
                              status === 'HIDDEN_PENDING_REVIEW'
                                ? 'Bác bỏ báo cáo & khôi phục nội dung'
                                : 'Bác bỏ báo cáo',
                            description:
                              status === 'HIDDEN_PENDING_REVIEW'
                                ? 'Đóng các báo cáo đang chờ và khôi phục nội dung đang tạm ẩn về trạng thái PUBLISHED.'
                                : status === 'DELETED'
                                ? 'Đóng các báo cáo đang chờ. Nội dung đã bị gỡ vĩnh viễn/tác giả tự gỡ sẽ KHÔNG được khôi phục.'
                                : 'Đóng các báo cáo không đủ cơ sở vi phạm.',
                            defaultReason: 'Báo cáo không đủ cơ sở vi phạm tiêu chuẩn cộng đồng.',
                            confirmLabel: 'Xác nhận bác bỏ',
                          })
                        }
                        className={styles.btn}
                      >
                        ✓ {status === 'HIDDEN_PENDING_REVIEW' ? 'Bác bỏ & Khôi phục' : 'Bác bỏ báo cáo'}
                      </button>
                    )}

                    {!hasPending && status === 'HIDDEN_PENDING_REVIEW' && !isOwnNamedContent && (
                      <button
                        type="button"
                        onClick={() =>
                          openDecision({
                            item,
                            mode: 'RESTORE',
                            title: 'Khôi phục nội dung đang tạm ẩn',
                            description:
                              'Khôi phục nội dung từ HIDDEN_PENDING_REVIEW về PUBLISHED (không áp dụng cho nội dung đã gỡ vĩnh viễn).',
                            defaultReason: 'Nội dung hợp lệ sau khi xem xét kiểm duyệt.',
                            confirmLabel: 'Xác nhận khôi phục',
                          })
                        }
                        className={`${styles.btn} ${styles.btnPrimary}`}
                      >
                        ↩ Khôi phục nội dung
                      </button>
                    )}

                    {isOwnNamedContent && (hasPending || status === 'HIDDEN_PENDING_REVIEW') && (
                      <span className={`${styles.badge} ${styles.badgeMuted}`}>
                        Nội dung của bạn — cần nhân sự khác bác bỏ/khôi phục
                      </span>
                    )}

                    {status !== 'DELETED' && (
                      <button
                        type="button"
                        onClick={() =>
                          openDecision({
                            item,
                            mode: hasPending ? 'REMOVE' : 'DIRECT_REMOVE',
                            title: 'Gỡ mềm nội dung vi phạm (-20 Karma)',
                            description:
                              'Nội dung sẽ chuyển sang trạng thái DELETED (giữ bản ghi lịch sử), không thể khôi phục về sau, và trừ -20 Karma đúng một lần cho mục tiêu này.',
                            defaultReason: 'Xác nhận vi phạm quy định cộng đồng học thuật.',
                            confirmLabel: 'Xác nhận gỡ mềm & trừ -20 Karma',
                            danger: true,
                          })
                        }
                        className={`${styles.btn} ${styles.btnDanger}`}
                      >
                        🗑️ Gỡ mềm vi phạm (-20 Karma)
                      </button>
                    )}
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <div className={styles.pagination}>
        <span>
          Hiển thị trang {meta.page} / {totalPages} • Tổng {meta.total} nội dung được báo cáo
        </span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            disabled={loading || meta.page <= 1}
            onClick={() => onPageChange(meta.page - 1)}
            className={styles.btn}
          >
            ← Trang trước
          </button>
          <button
            type="button"
            disabled={loading || meta.page >= totalPages}
            onClick={() => onPageChange(meta.page + 1)}
            className={styles.btn}
          >
            Trang sau →
          </button>
        </div>
      </div>

      {decision && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={decision.title}
          tabIndex={-1}
          className={styles.modalOverlay}
        >
          <div className={styles.modalCard}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>{decision.title}</h3>
              <button
                type="button"
                disabled={submitting}
                onClick={closeDecision}
                aria-label="Đóng hộp thoại xác nhận"
                className={styles.btn}
              >
                ✕
              </button>
            </div>
            <p className={styles.subtitle}>{decision.description}</p>
            {modalError && (
              <div role="alert" className={styles.alert}>
                <span>{modalError}</span>
              </div>
            )}
            <form onSubmit={handleConfirm} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label className={styles.filterField}>
                Lý do quyết định (bắt buộc, lưu nhật ký quản trị) *
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  maxLength={1000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className={styles.textarea}
                />
              </label>
              <div className={styles.actionsRow}>
                <button type="button" disabled={submitting} onClick={closeDecision} className={styles.btn}>
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`${styles.btn} ${decision.danger ? styles.btnDanger : styles.btnPrimary}`}
                >
                  {submitting ? 'Đang xử lý...' : decision.confirmLabel}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
