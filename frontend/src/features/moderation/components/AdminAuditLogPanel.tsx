import React, { useCallback, useEffect, useRef, useState } from 'react';
import { moderationService } from '../../../services/moderation.service';
import {
  AdminAuditLogItem,
  AuditScope,
  PaginationMeta,
} from '../../../types/moderation.types';
import styles from '../ModerationAdmin.module.css';

interface AdminAuditLogPanelProps {
  actorRole: string;
}

const SCOPE_LABELS: Record<AuditScope, string> = {
  MODERATION: 'Kiểm duyệt nội dung',
  USER_SANCTION: 'Chế tài tài khoản',
  IDENTITY_TRACE: 'Truy vết ẩn danh',
  CATALOG: 'Danh mục học thuật',
  SETTINGS: 'Cấu hình tự động',
};

export const AdminAuditLogPanel: React.FC<AdminAuditLogPanelProps> = ({ actorRole }) => {
  const isAdmin = actorRole === 'ADMIN';
  const [logs, setLogs] = useState<AdminAuditLogItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0 });
  const [scope, setScope] = useState<AuditScope | ''>('');
  const [action, setAction] = useState('');
  const [targetType, setTargetType] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const loadSeqRef = useRef(0);

  const loadLogs = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setError('');
    setLoading(true);
    try {
      const fromIso = fromDate ? new Date(`${fromDate}T00:00:00`) : null;
      const toIso = toDate ? new Date(`${toDate}T23:59:59.999`) : null;
      const res = await moderationService.listAuditLogs({
        scope: scope || undefined,
        action: action.trim() || undefined,
        targetType: targetType || undefined,
        from: fromIso && !Number.isNaN(fromIso.getTime()) ? fromIso.toISOString() : undefined,
        to: toIso && !Number.isNaN(toIso.getTime()) ? toIso.toISOString() : undefined,
        page,
        limit: 20,
      });
      if (seq !== loadSeqRef.current) return;
      setLogs(res.items);
      setMeta(res.meta);
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setError(err instanceof Error ? err.message : 'Không thể tải nhật ký quản trị.');
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [scope, action, targetType, fromDate, toDate, page]);

  useEffect(() => {
    void loadLogs();
    return () => {
      loadSeqRef.current += 1;
    };
  }, [loadLogs]);

  const totalPages = Math.max(1, Math.ceil(meta.total / Math.max(1, meta.limit)));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className={styles.infoBox}>
        Nhật ký quản trị là chỉ đọc, ghi nhận đồng bộ trong giao dịch với thao tác nghiệp vụ. Danh tính thực của nội dung ẩn danh không được hiển thị trực tiếp trong danh sách nhật ký.
      </div>

      <div className={styles.filterBar}>
        <label className={styles.filterField}>
          Phạm vi
          <select
            aria-label="Lọc nhật ký theo phạm vi"
            value={scope}
            onChange={(e) => {
              setScope(e.target.value as AuditScope | '');
              setPage(1);
            }}
            className={styles.select}
          >
            <option value="">Tất cả phạm vi được phép</option>
            <option value="MODERATION">Kiểm duyệt nội dung</option>
            <option value="USER_SANCTION">Chế tài & khôi phục tài khoản</option>
            <option value="IDENTITY_TRACE">Truy vết tác giả ẩn danh</option>
            {isAdmin && <option value="CATALOG">Quản trị danh mục</option>}
            {isAdmin && <option value="SETTINGS">Cấu hình tự động</option>}
          </select>
        </label>

        <label className={styles.filterField}>
          Loại mục tiêu
          <select
            aria-label="Lọc nhật ký theo mục tiêu"
            value={targetType}
            onChange={(e) => {
              setTargetType(e.target.value);
              setPage(1);
            }}
            className={styles.select}
          >
            <option value="">Tất cả đối tượng</option>
            <option value="POST">POST</option>
            <option value="COMMENT">COMMENT</option>
            <option value="COURSE_REVIEW">COURSE_REVIEW</option>
            <option value="DOCUMENT">DOCUMENT</option>
            <option value="USER">USER</option>
            {isAdmin && <option value="FACULTY">FACULTY</option>}
            {isAdmin && <option value="COURSE">COURSE</option>}
            {isAdmin && <option value="LECTURER">LECTURER</option>}
            {isAdmin && <option value="AUTO_MOD_SETTING">AUTO_MOD_SETTING</option>}
          </select>
        </label>

        <label className={styles.filterField}>
          Mã hành động
          <input
            type="text"
            aria-label="Lọc theo hành động"
            placeholder="VD: AUTO_HIDE, SUSPEND_USER..."
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setPage(1);
            }}
            className={styles.input}
          />
        </label>

        <label className={styles.filterField}>
          Từ ngày
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            className={styles.input}
          />
        </label>

        <label className={styles.filterField}>
          Đến ngày
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            className={styles.input}
          />
        </label>
      </div>

      {error && (
        <div role="alert" className={styles.alert}>
          <span>{error}</span>
          <button type="button" onClick={() => void loadLogs()} className={styles.btn}>
            Thử lại
          </button>
        </div>
      )}

      {loading ? (
        <div className={styles.emptyState}>Đang tải nhật ký quản trị...</div>
      ) : logs.length === 0 ? (
        <div className={styles.emptyState}>Chưa có bản ghi nhật ký phù hợp với bộ lọc.</div>
      ) : (
        <div className={styles.list}>
          {logs.map((log) => (
            <article key={log.id} className={styles.card}>
              <div className={styles.cardHeader}>
                <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                  <div className={styles.badgeRow} style={{ marginBottom: 4 }}>
                    <span className={styles.badge}>{log.action}</span>
                    <span className={`${styles.badge} ${styles.badgeMuted}`}>
                      {SCOPE_LABELS[log.scope] || log.scope}
                    </span>
                    <span className={`${styles.badge} ${styles.badgeSuccess}`}>{log.result}</span>
                    {log.is_anonymous_target && (
                      <span className={`${styles.badge} ${styles.badgeWarn}`}>
                        🎭 Ẩn danh (đã che danh tính)
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>
                    Mục tiêu: {log.target_type} · <code>{log.target_id.slice(0, 12)}</code>
                    {log.target_user && !log.is_anonymous_target && (
                      <span style={{ fontWeight: 400, color: 'var(--text-secondary)' }}>
                        {' '}• Tài khoản: <strong>{log.target_user.full_name}</strong> ({log.target_user.status})
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                    Lý do: {log.reason}
                  </div>
                </div>

                <div style={{ textAlign: 'right', fontSize: 11, color: 'var(--text-muted)' }}>
                  <div>{new Date(log.created_at).toLocaleString('vi-VN')}</div>
                  <div>
                    Thực hiện:{' '}
                    <strong>
                      {log.actor ? `${log.actor.full_name} (${log.actor_type})` : 'Hệ thống (SYSTEM)'}
                    </strong>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className={styles.pagination}>
        <span>
          Trang {meta.page} / {totalPages} • Tổng {meta.total} bản ghi nhật ký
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
    </div>
  );
};
