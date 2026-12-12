import React from 'react';
import { UserPrivilegesResponse } from '../../../types/moderation.types';
import styles from '../ModerationAdmin.module.css';

interface PrivilegeUnlockProgressProps {
  privileges: UserPrivilegesResponse;
}

const RECOGNITION_RULES = [
  {
    code: 'ANSWER_ACCEPTED',
    delta: '+15 Karma',
    title: 'Câu trả lời được chọn làm đáp án đúng',
    detail: 'Ghi nhận một lần duy nhất cho mỗi câu trả lời gốc của bạn được chủ câu hỏi chấp nhận.',
  },
  {
    code: 'DOCUMENT_UPVOTED',
    delta: '+5 Karma',
    title: 'Tài liệu học tập nhận bình chọn tích cực',
    detail: 'Ghi nhận một lần cho mỗi tài liệu hữu ích bạn chia sẻ và nhận đánh giá tích cực từ người khác.',
  },
  {
    code: 'POST_OR_COMMENT_UPVOTED',
    delta: '+2 Karma',
    title: 'Bài viết hoặc bình luận hữu ích',
    detail: 'Ghi nhận một lần cho mỗi bài viết hoặc bình luận khi nhận bình chọn Upvote / Hữu ích từ sinh viên khác.',
  },
  {
    code: 'CONTENT_REMOVED_VIOLATION',
    delta: '-20 Karma',
    title: 'Nội dung bị gỡ do xác nhận vi phạm',
    detail: 'Chỉ áp dụng một lần khi kiểm duyệt viên xác nhận vi phạm và gỡ nội dung; tự động tạm ẩn không trừ điểm.',
  },
];

const BADGES = [
  { code: 'VERIFIED_MEMBER', label: 'Verified Student', range: 'Từ 0 Karma trở lên' },
  { code: 'ACTIVE_CONTRIBUTOR', label: 'Active Contributor', range: 'Từ 50 Karma trở lên' },
  { code: 'TRUSTED_SCHOLAR', label: 'Trusted Scholar', range: 'Từ 150 Karma trở lên' },
];

export const PrivilegeUnlockProgress: React.FC<PrivilegeUnlockProgressProps> = ({
  privileges,
}) => {
  return (
    <div className={styles.panel}>
      <div className={styles.cardHeader}>
        <div>
          <h3 style={{ margin: 0, fontSize: 16, color: 'var(--text-primary)' }}>
            🎓 Quy tắc ghi nhận Academic Karma đơn giản hóa
          </h3>
          <p className={styles.subtitle}>
            Academic Karma chỉ dùng để ghi nhận và vinh danh đóng góp học thuật. Điểm Karma <strong>không</strong> giới hạn lượt tải tài liệu, quyền đăng bài hay quyền tạo nhóm học tập.
          </p>
        </div>
        <span className={styles.badge}>Danh hiệu hiện tại: {privileges.badgeLabel}</span>
      </div>

      <div className={styles.infoBox}>
        Mọi sinh viên đã xác minh email HUST và có tài khoản ở trạng thái hoạt động đều có quyền tham gia học tập bình đẳng (không có hạn mức tải tài liệu theo Karma hay khóa tạo nhóm theo bậc điểm).
      </div>

      <div className={styles.statsGrid}>
        {RECOGNITION_RULES.map((rule) => (
          <div key={rule.code} className={styles.card}>
            <div className={styles.cardHeader}>
              <strong style={{ fontSize: 13 }}>{rule.title}</strong>
              <span
                className={`${styles.badge} ${
                  rule.delta.startsWith('-') ? styles.badgeDanger : styles.badgeSuccess
                }`}
              >
                {rule.delta}
              </span>
            </div>
            <p className={styles.subtitle} style={{ margin: 0 }}>
              {rule.detail}
            </p>
          </div>
        ))}
      </div>

      <div className={styles.badgeRow}>
        {BADGES.map((badge) => (
          <span
            key={badge.code}
            className={`${styles.badge} ${
              privileges.tierCode === badge.code ? styles.badgeSuccess : ''
            }`}
          >
            {badge.label} ({badge.range})
          </span>
        ))}
      </div>
    </div>
  );
};
