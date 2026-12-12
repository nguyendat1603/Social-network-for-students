import React from 'react';
import { KarmaSummaryResponse, PaginationMeta } from '../../../types/moderation.types';
import styles from '../ModerationAdmin.module.css';

interface KarmaPointsSummaryProps {
  summary: KarmaSummaryResponse;
  historyMeta?: PaginationMeta | null;
  historyLoading?: boolean;
  onPageChange?: (nextPage: number) => void;
}

const ACTION_LABELS: Record<string, { label: string; icon: string }> = {
  DOCUMENT_UPVOTED: { label: 'Tài liệu học tập nhận đánh giá tích cực', icon: '📄' },
  ANSWER_ACCEPTED: { label: 'Câu trả lời được chọn là Accepted Answer', icon: '✅' },
  POST_OR_COMMENT_UPVOTED: { label: 'Bài viết hoặc bình luận nhận lượt bình chọn tích cực', icon: '👍' },
  KANBAN_TASK_COMPLETED_ON_TIME: { label: 'Ghi nhận lịch sử: Hoàn thành công việc nhóm', icon: '🗂️' },
  MARKETPLACE_FREE_GIVEAWAY: { label: 'Ghi nhận lịch sử: Tặng đồ học tập miễn phí', icon: '🎁' },
  CONTENT_REMOVED_VIOLATION: { label: 'Nội dung bị gỡ bỏ do xác nhận vi phạm quy định', icon: '⚠️' },
};

export const KarmaPointsSummary: React.FC<KarmaPointsSummaryProps> = ({
  summary,
  historyMeta,
  historyLoading = false,
  onPageChange,
}) => {
  const isPositive = summary.currentKarma >= 0;
  const transactions = summary.history?.items ?? summary.recentTransactions;
  const meta = historyMeta ?? summary.history?.meta ?? {
    page: 1,
    limit: 20,
    total: summary.stats.transactionsCount,
  };
  const totalPages = Math.max(1, Math.ceil(meta.total / Math.max(1, meta.limit)));
  const breakdown = summary.stats.breakdown;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Điểm Uy tín Học thuật (Academic Karma)
          </div>
          <div
            className={styles.statNumber}
            style={{ color: isPositive ? '#166534' : '#b91c1c' }}
          >
            {summary.currentKarma > 0 ? `+${summary.currentKarma}` : summary.currentKarma}
          </div>
          <div>
            <span className={styles.badge}>{summary.tier.badgeLabel}</span>
          </div>
        </div>

        <div className={styles.statCard}>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Tổng điểm đã tích lũy
          </div>
          <div className={styles.statNumber}>+{summary.stats.totalEarned}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Từ câu trả lời đúng, bình chọn tích cực & chia sẻ học thuật
          </div>
        </div>

        <div className={styles.statCard}>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Điểm trừ do vi phạm xác nhận
          </div>
          <div
            className={styles.statNumber}
            style={{ color: summary.stats.totalDeducted > 0 ? '#b91c1c' : 'var(--text-muted)' }}
          >
            -{summary.stats.totalDeducted}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {summary.stats.totalDeducted === 0
              ? 'Không có vi phạm bị xác nhận'
              : 'Chỉ trừ khi kiểm duyệt viên xác nhận gỡ vi phạm'}
          </div>
        </div>

        <div className={styles.statCard}>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Tổng số ghi nhận trên sổ cái
          </div>
          <div className={styles.statNumber}>{summary.stats.transactionsCount}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Mỗi nội dung đóng góp chỉ ghi nhận một lần
          </div>
        </div>
      </div>

      {breakdown && (
        <div className={styles.panel}>
          <h3 style={{ margin: 0, fontSize: 15, color: 'var(--text-primary)' }}>
            📊 Thống kê đóng góp học thuật
          </h3>
          <div className={styles.statsGrid}>
            <div className={styles.card}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Câu trả lời được chấp nhận (+15)</span>
              <strong>{breakdown.acceptedAnswers.count} lần · +{breakdown.acceptedAnswers.points} điểm</strong>
            </div>
            <div className={styles.card}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Bài viết / bình luận được bình chọn (+2)</span>
              <strong>{breakdown.positiveVotes.count} lần · +{breakdown.positiveVotes.points} điểm</strong>
            </div>
            <div className={styles.card}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Tài liệu nhận bình chọn tích cực (+5)</span>
              <strong>{breakdown.documentUpvotes.count} lần · +{breakdown.documentUpvotes.points} điểm</strong>
            </div>
            <div className={styles.card}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Gỡ vi phạm đã xác nhận (-20)</span>
              <strong>{breakdown.violationRemovals.count} lần · {breakdown.violationRemovals.points} điểm</strong>
            </div>
          </div>
        </div>
      )}

      <div className={styles.panel}>
        <div className={styles.cardHeader}>
          <h3 style={{ margin: 0, fontSize: 16, color: 'var(--text-primary)' }}>
            📜 Lịch sử biến động điểm Karma
          </h3>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Tổng {meta.total} giao dịch
          </span>
        </div>

        {historyLoading ? (
          <div className={styles.emptyState}>Đang tải lịch sử biến động điểm...</div>
        ) : transactions.length === 0 ? (
          <div className={styles.emptyState}>
            Chưa có biến động điểm Karma nào. Hãy chia sẻ kiến thức hoặc giải đáp thắc mắc cho bạn học để bắt đầu tích lũy!
          </div>
        ) : (
          <div className={styles.list}>
            {transactions.map((tx) => {
              const metaLabel = ACTION_LABELS[tx.action_type] || {
                label: tx.action_type,
                icon: '⭐',
              };
              const isPlus = tx.points_delta > 0;

              return (
                <div key={tx.id} className={styles.card}>
                  <div className={styles.cardHeader}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 18 }}>{metaLabel.icon}</span>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-charcoal-ink)' }}>
                          {metaLabel.label}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                          {new Date(tx.created_at).toLocaleString('vi-VN')} • Loại: {tx.reference_type}
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        fontSize: 14,
                        fontWeight: 700,
                        color: isPlus ? '#166534' : '#b91c1c',
                      }}
                    >
                      {isPlus ? `+${tx.points_delta}` : tx.points_delta} Karma
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {onPageChange && totalPages > 1 && (
          <div className={styles.pagination}>
            <span>
              Trang {meta.page} / {totalPages}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                disabled={historyLoading || meta.page <= 1}
                onClick={() => onPageChange(meta.page - 1)}
                className={styles.btn}
              >
                ← Trang trước
              </button>
              <button
                type="button"
                disabled={historyLoading || meta.page >= totalPages}
                onClick={() => onPageChange(meta.page + 1)}
                className={styles.btn}
              >
                Trang sau →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
