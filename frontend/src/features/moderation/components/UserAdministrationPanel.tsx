import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useDialog } from '../../../hooks/useDialog';
import { moderationService } from '../../../services/moderation.service';
import {
  AccountStatus,
  AdminUserItem,
  PaginationMeta,
} from '../../../types/moderation.types';
import { SanctionTargetUser, UserSanctionModal } from './UserSanctionModal';
import styles from '../ModerationAdmin.module.css';

interface UserAdministrationPanelProps {
  actorRole: string;
}

const STATUS_CLASS: Record<AccountStatus, string> = {
  ACTIVE: styles.badgeSuccess,
  WARNED: styles.badgeWarn,
  SUSPENDED: styles.badgeDanger,
  BANNED: styles.badgeDanger,
};

export const UserAdministrationPanel: React.FC<UserAdministrationPanelProps> = ({
  actorRole,
}) => {
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 15, total: 0 });
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState<AccountStatus | ''>('');
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [sanctionTarget, setSanctionTarget] = useState<SanctionTargetUser | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<AdminUserItem | null>(null);
  const [restoreReason, setRestoreReason] = useState('');
  const [restoreSubmitting, setRestoreSubmitting] = useState(false);
  const [restoreError, setRestoreError] = useState('');
  const loadSeqRef = useRef(0);

  const loadUsers = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setError('');
    setLoading(true);
    try {
      const res = await moderationService.listUsers({
        q: q || undefined,
        status: statusFilter || undefined,
        role: roleFilter || undefined,
        page,
        limit: 15,
      });
      if (seq !== loadSeqRef.current) return;
      setUsers(res.items);
      setMeta(res.meta);
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách người dùng.');
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [q, statusFilter, roleFilter, page]);

  useEffect(() => {
    void loadUsers();
    return () => {
      loadSeqRef.current += 1;
    };
  }, [loadUsers]);

  const closeRestore = () => {
    if (restoreSubmitting) return;
    setRestoreTarget(null);
    setRestoreReason('');
    setRestoreError('');
  };

  const restoreDialogRef = useDialog(closeRestore, Boolean(restoreTarget));

  const handleRestoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restoreTarget || restoreSubmitting) return;
    const trimmed = restoreReason.trim();
    if (trimmed.length < 5) {
      setRestoreError('Vui lòng nhập lý do khôi phục tối thiểu 5 ký tự.');
      return;
    }
    setRestoreError('');
    setRestoreSubmitting(true);
    try {
      await moderationService.restoreUser(restoreTarget.id, trimmed);
      setNotice(
        `Đã khôi phục tài khoản ${restoreTarget.fullName} về ACTIVE. Các phiên đã thu hồi trước đó vẫn giữ nguyên trạng thái vô hiệu.`
      );
      setRestoreTarget(null);
      setRestoreReason('');
      await loadUsers();
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : 'Không thể khôi phục tài khoản.');
    } finally {
      setRestoreSubmitting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(meta.total / Math.max(1, meta.limit)));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <form
        className={styles.filterBar}
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setQ(searchInput.trim());
        }}
      >
        <label className={styles.filterField} style={{ flex: '2 1 220px' }}>
          Tìm người dùng (tên, email, MSSV)
          <input
            type="search"
            aria-label="Tìm kiếm người dùng"
            placeholder="Nhập họ tên, email HUST hoặc MSSV..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className={styles.input}
          />
        </label>

        <label className={styles.filterField}>
          Trạng thái tài khoản
          <select
            aria-label="Lọc trạng thái tài khoản"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as AccountStatus | '');
              setPage(1);
            }}
            className={styles.select}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="WARNED">WARNED</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="BANNED">BANNED</option>
          </select>
        </label>

        <label className={styles.filterField}>
          Vai trò
          <select
            aria-label="Lọc vai trò tài khoản"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className={styles.select}
          >
            <option value="">Tất cả vai trò</option>
            <option value="VERIFIED_STUDENT">VERIFIED_STUDENT</option>
            <option value="UNVERIFIED_USER">UNVERIFIED_USER</option>
            <option value="MODERATOR">MODERATOR</option>
            <option value="ADMIN">ADMIN</option>
          </select>
        </label>

        <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
          Tìm kiếm
        </button>
      </form>

      {notice && (
        <div role="status" className={styles.notice}>
          {notice}
        </div>
      )}

      {error && (
        <div role="alert" className={styles.alert}>
          <span>{error}</span>
          <button type="button" onClick={() => void loadUsers()} className={styles.btn}>
            Thử lại
          </button>
        </div>
      )}

      {loading ? (
        <div className={styles.emptyState}>Đang tải danh sách tài khoản...</div>
      ) : users.length === 0 ? (
        <div className={styles.emptyState}>Không tìm thấy tài khoản phù hợp với bộ lọc.</div>
      ) : (
        <div className={styles.list}>
          {users.map((u) => (
            <article key={u.id} className={styles.card}>
              <div className={styles.cardHeader}>
                <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                  <div className={styles.badgeRow} style={{ marginBottom: 4 }}>
                    <strong style={{ fontSize: 15 }}>{u.fullName}</strong>
                    <span className={styles.badge}>{u.role}</span>
                    <span className={`${styles.badge} ${STATUS_CLASS[u.status]}`}>{u.status}</span>
                    {u.isVerifiedStudent ? (
                      <span className={`${styles.badge} ${styles.badgeSuccess}`}>Đã xác minh</span>
                    ) : (
                      <span className={`${styles.badge} ${styles.badgeMuted}`}>Chưa xác minh</span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Email: <strong>{u.email}</strong>
                    {u.studentCode ? ` • MSSV: ${u.studentCode}` : ''}
                    {u.faculty ? ` • ${u.faculty.code}` : ''}
                    {' • '}Karma: <strong>{u.karmaPoints}</strong>
                    {' • '}Phiên hoạt động: <strong>{u.activeSessionCount}</strong>
                  </div>
                  {u.suspendedUntil && (
                    <div style={{ fontSize: 12, color: '#991b1b', marginTop: 4 }}>
                      Đình chỉ đến: <strong>{new Date(u.suspendedUntil).toLocaleString('vi-VN')}</strong>
                    </div>
                  )}
                  {u.sanctionReason && (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                      Lý do chế tài gần nhất: {u.sanctionReason}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {(u.canWarn || u.canSuspend || u.canBan) && (
                    <button
                      type="button"
                      onClick={() =>
                        setSanctionTarget({
                          id: u.id,
                          fullName: u.fullName,
                          email: u.email,
                          role: u.role,
                          status: u.status,
                        })
                      }
                      className={`${styles.btn} ${styles.btnWarn}`}
                    >
                      ⚖️ Chế tài
                    </button>
                  )}

                  {u.canRestore && (
                    <button
                      type="button"
                      onClick={() => {
                        setRestoreTarget(u);
                        setRestoreReason('');
                        setRestoreError('');
                      }}
                      className={`${styles.btn} ${styles.btnPrimary}`}
                    >
                      ↩ Khôi phục tài khoản
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className={styles.pagination}>
        <span>
          Trang {meta.page} / {totalPages} • Tổng {meta.total} tài khoản
        </span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            disabled={loading || meta.page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className={styles.btn}
          >
            ← Trang trước
          </button>
          <button
            type="button"
            disabled={loading || meta.page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className={styles.btn}
          >
            Trang sau →
          </button>
        </div>
      </div>

      <UserSanctionModal
        target={sanctionTarget}
        actorRole={actorRole}
        onClose={() => setSanctionTarget(null)}
        onSubmit={async (payload) => {
          await moderationService.sanctionUser(payload.userId, {
            action: payload.action,
            reason: payload.reason,
            durationDays: payload.durationDays,
          });
          setNotice('Đã thực thi chế tài tài khoản và ghi nhận vào nhật ký quản trị.');
          await loadUsers();
        }}
      />

      {restoreTarget && (
        <div
          ref={restoreDialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Khôi phục tài khoản"
          tabIndex={-1}
          className={styles.modalOverlay}
        >
          <div className={styles.modalCard}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>↩ Khôi phục tài khoản</h3>
              <button
                type="button"
                disabled={restoreSubmitting}
                onClick={closeRestore}
                aria-label="Đóng hộp thoại khôi phục"
                className={styles.btn}
              >
                ✕
              </button>
            </div>
            <div className={styles.metaBox}>
              <strong>{restoreTarget.fullName}</strong> ({restoreTarget.email}) • Trạng thái hiện tại: {restoreTarget.status}
            </div>
            <div className={styles.infoBox}>
              Khôi phục chuyển tài khoản về trạng thái <strong>ACTIVE</strong> nhưng không kích hoạt lại các phiên cũ đã thu hồi; người dùng cần đăng nhập mới.
            </div>
            {restoreError && (
              <div role="alert" className={styles.alert}>
                <span>{restoreError}</span>
              </div>
            )}
            <form onSubmit={handleRestoreSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label className={styles.filterField}>
                Lý do khôi phục (bắt buộc, lưu nhật ký quản trị) *
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  maxLength={1000}
                  placeholder="Nhập lý do khôi phục tài khoản..."
                  value={restoreReason}
                  onChange={(e) => setRestoreReason(e.target.value)}
                  className={styles.textarea}
                />
              </label>
              <div className={styles.actionsRow}>
                <button type="button" disabled={restoreSubmitting} onClick={closeRestore} className={styles.btn}>
                  Hủy
                </button>
                <button type="submit" disabled={restoreSubmitting} className={`${styles.btn} ${styles.btnPrimary}`}>
                  {restoreSubmitting ? 'Đang khôi phục...' : 'Xác nhận khôi phục'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
