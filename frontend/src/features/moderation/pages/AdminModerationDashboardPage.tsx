import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MainLayout } from '../../../components/layout/MainLayout';
import { useAuth } from '../../../hooks/useAuth';
import { moderationService } from '../../../services/moderation.service';
import {
  AutoModSettingItem,
  ModerationQueueItem,
  PaginationMeta,
  ReportReasonCode,
  ReportStatus,
  ReportTargetType,
} from '../../../types/moderation.types';
import { ModerationQueueTable } from '../components/ModerationQueueTable';
import { AutoModThresholdSettings } from '../components/AutoModThresholdSettings';
import { AnonymousTraceModal } from '../components/AnonymousTraceModal';
import { UserAdministrationPanel } from '../components/UserAdministrationPanel';
import { CatalogAdministrationPanel } from '../components/CatalogAdministrationPanel';
import { AdminAuditLogPanel } from '../components/AdminAuditLogPanel';
import { SanctionTargetUser, UserSanctionModal } from '../components/UserSanctionModal';
import styles from '../ModerationAdmin.module.css';

type AdminTab = 'QUEUE' | 'USERS' | 'CATALOG' | 'AUDIT' | 'SETTINGS';

export const AdminModerationDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const actorRole = user?.role || 'MODERATOR';
  const isAdmin = actorRole === 'ADMIN';

  const [activeTab, setActiveTab] = useState<AdminTab>('QUEUE');
  const [statusError, setStatusError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  // Queue state
  const [queueItems, setQueueItems] = useState<ModerationQueueItem[]>([]);
  const [queueMeta, setQueueMeta] = useState<PaginationMeta>({ page: 1, limit: 15, total: 0 });
  const [filterStatus, setFilterStatus] = useState<ReportStatus>('PENDING');
  const [filterTargetType, setFilterTargetType] = useState<ReportTargetType | ''>('');
  const [filterReason, setFilterReason] = useState<ReportReasonCode | ''>('');
  const [queuePage, setQueuePage] = useState(1);

  // Settings state
  const [settings, setSettings] = useState<AutoModSettingItem[]>([]);

  // Trace & quick sanction modals from queue
  const [traceItem, setTraceItem] = useState<ModerationQueueItem | null>(null);
  const [tracedSanctionTarget, setTracedSanctionTarget] = useState<SanctionTargetUser | null>(null);
  const loadSeqRef = useRef(0);

  const loadTabData = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setStatusError('');
    if (activeTab === 'QUEUE') {
      setLoading(true);
      try {
        const res = await moderationService.getModerationQueueWithMeta({
          status: filterStatus,
          targetType: filterTargetType || undefined,
          reasonCode: filterReason || undefined,
          page: queuePage,
          limit: 15,
        });
        if (seq !== loadSeqRef.current) return;
        if (queuePage > 1 && res.items.length === 0 && res.meta.total > 0) {
          setQueuePage(Math.max(1, Math.ceil(res.meta.total / Math.max(1, res.meta.limit))));
          return;
        }
        setQueueItems(res.items);
        setQueueMeta(res.meta);
      } catch (err) {
        if (seq !== loadSeqRef.current) return;
        setStatusError(err instanceof Error ? err.message : 'Không thể tải hàng đợi kiểm duyệt.');
      } finally {
        if (seq === loadSeqRef.current) setLoading(false);
      }
    } else if (activeTab === 'SETTINGS') {
      setLoading(true);
      try {
        const res = await moderationService.getAutoModSettings();
        if (seq !== loadSeqRef.current) return;
        setSettings(res || []);
      } catch (err) {
        if (seq !== loadSeqRef.current) return;
        setStatusError(err instanceof Error ? err.message : 'Không thể tải cấu hình kiểm duyệt.');
      } finally {
        if (seq === loadSeqRef.current) setLoading(false);
      }
    } else {
      setLoading(false);
    }
  }, [activeTab, filterStatus, filterTargetType, filterReason, queuePage]);

  useEffect(() => {
    void loadTabData();
    return () => {
      loadSeqRef.current += 1;
    };
  }, [loadTabData]);

  // Ensure MODERATOR cannot remain on ADMIN-only CATALOG tab if role changes
  useEffect(() => {
    if (!isAdmin && activeTab === 'CATALOG') {
      setActiveTab('QUEUE');
    }
  }, [isAdmin, activeTab]);

  const handleResolve = async (
    targetType: ReportTargetType,
    targetId: string,
    status: 'RESOLVED_REMOVED' | 'RESOLVED_DISMISSED',
    reason: string
  ) => {
    setStatusError('');
    setNotice('');
    await moderationService.resolveReports(targetType, targetId, {
      status,
      reason,
      actionTaken: status === 'RESOLVED_REMOVED' ? 'DELETE_CONTENT' : undefined,
    });
    setNotice('Đã cập nhật kết quả kiểm duyệt và ghi nhật ký quản trị.');
    await loadTabData();
  };

  const handleDirectModerate = async (
    targetType: ReportTargetType,
    targetId: string,
    action: 'HIDE_CONTENT' | 'RESTORE_CONTENT' | 'DELETE_CONTENT',
    reason: string
  ) => {
    setStatusError('');
    setNotice('');
    await moderationService.moderateContent(targetType, targetId, { action, reason });
    setNotice('Đã thực thi thao tác kiểm duyệt nội dung và ghi nhật ký quản trị.');
    await loadTabData();
  };

  return (
    <MainLayout pageClassName="campus-page campus-reputation">
      <div className={styles.page}>
        <div className={styles.headerCard}>
          <div className={styles.headerTop}>
            <div>
              <div className={styles.headerMeta}>
                <span className={styles.roleBadge}>{actorRole}</span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Quản trị & Kiểm duyệt học thuật Campus Social
                </span>
              </div>
              <h1 className={styles.title}>🛡️ Trung tâm Quản trị & Kiểm duyệt</h1>
            </div>
          </div>

          <nav className={styles.tabBar} aria-label="Phân khu quản trị">
            <button
              type="button"
              onClick={() => {
                setActiveTab('QUEUE');
                setNotice('');
              }}
              className={`${styles.tabBtn} ${activeTab === 'QUEUE' ? styles.tabBtnActive : ''}`}
            >
              🚩 Hàng đợi báo cáo
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('USERS');
                setNotice('');
              }}
              className={`${styles.tabBtn} ${activeTab === 'USERS' ? styles.tabBtnActive : ''}`}
            >
              👥 Quản trị người dùng
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('CATALOG');
                  setNotice('');
                }}
                className={`${styles.tabBtn} ${activeTab === 'CATALOG' ? styles.tabBtnActive : ''}`}
              >
                🏛️ Danh mục học thuật
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveTab('AUDIT');
                setNotice('');
              }}
              className={`${styles.tabBtn} ${activeTab === 'AUDIT' ? styles.tabBtnActive : ''}`}
            >
              📜 Nhật ký quản trị
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('SETTINGS');
                setNotice('');
              }}
              className={`${styles.tabBtn} ${activeTab === 'SETTINGS' ? styles.tabBtnActive : ''}`}
            >
              ⚙️ Cấu hình tự động
            </button>
          </nav>
        </div>

        {notice && (
          <div role="status" className={styles.notice}>
            {notice}
          </div>
        )}

        {statusError && (
          <div role="alert" className={styles.alert}>
            <span>{statusError}</span>
            <button type="button" onClick={() => void loadTabData()} className={styles.btn}>
              Thử lại
            </button>
          </div>
        )}

        {activeTab === 'QUEUE' && (
          <>
            <div className={styles.filterBar}>
              <label className={styles.filterField}>
                Trạng thái báo cáo
                <select
                  aria-label="Lọc theo trạng thái báo cáo"
                  value={filterStatus}
                  onChange={(e) => {
                    setFilterStatus(e.target.value as ReportStatus);
                    setQueuePage(1);
                  }}
                  className={styles.select}
                >
                  <option value="PENDING">Đang chờ xử lý (PENDING)</option>
                  <option value="RESOLVED_REMOVED">Đã gỡ vi phạm (RESOLVED_REMOVED)</option>
                  <option value="RESOLVED_DISMISSED">Đã bác bỏ (RESOLVED_DISMISSED)</option>
                </select>
              </label>

              <label className={styles.filterField}>
                Loại nội dung
                <select
                  aria-label="Lọc theo loại nội dung"
                  value={filterTargetType}
                  onChange={(e) => {
                    setFilterTargetType(e.target.value as ReportTargetType | '');
                    setQueuePage(1);
                  }}
                  className={styles.select}
                >
                  <option value="">Tất cả loại nội dung</option>
                  <option value="POST">Bài viết (POST)</option>
                  <option value="COMMENT">Bình luận (COMMENT)</option>
                  <option value="COURSE_REVIEW">Đánh giá môn (COURSE_REVIEW)</option>
                  <option value="DOCUMENT">Tài liệu (DOCUMENT)</option>
                  <option value="MARKETPLACE_ITEM">Lịch sử đã ngừng: MARKETPLACE_ITEM</option>
                  <option value="HOUSING_LISTING">Lịch sử đã ngừng: HOUSING_LISTING</option>
                </select>
              </label>

              <label className={styles.filterField}>
                Lý do vi phạm
                <select
                  aria-label="Lọc theo lý do vi phạm"
                  value={filterReason}
                  onChange={(e) => {
                    setFilterReason(e.target.value as ReportReasonCode | '');
                    setQueuePage(1);
                  }}
                  className={styles.select}
                >
                  <option value="">Tất cả lý do</option>
                  <option value="LEAKED_EXAM">Đề thi cấm leak</option>
                  <option value="HARASSMENT_TOXIC">Công kích / Độc hại</option>
                  <option value="COPYRIGHT_WRONG_DOC">Tài liệu sai / Bản quyền</option>
                  <option value="SPAM">Spam</option>
                  <option value="SCAM_HOUSING">Lý do lịch sử: SCAM_HOUSING</option>
                </select>
              </label>
            </div>

            {loading ? (
              <div className={styles.emptyState}>Đang tải hàng đợi báo cáo...</div>
            ) : (
              <ModerationQueueTable
                items={queueItems}
                meta={queueMeta}
                actorId={user?.userId}
                loading={loading}
                onPageChange={setQueuePage}
                onResolve={handleResolve}
                onDirectModerate={handleDirectModerate}
                onTraceClick={(item) => setTraceItem(item)}
              />
            )}
          </>
        )}

        {activeTab === 'USERS' && <UserAdministrationPanel actorRole={actorRole} />}

        {activeTab === 'CATALOG' && isAdmin && <CatalogAdministrationPanel />}

        {activeTab === 'AUDIT' && <AdminAuditLogPanel actorRole={actorRole} />}

        {activeTab === 'SETTINGS' &&
          (loading ? (
            <div className={styles.emptyState}>Đang tải cấu hình tự động...</div>
          ) : (
            <AutoModThresholdSettings
              settings={settings}
              canEdit={isAdmin}
              onUpdate={async (reasonCode, thresholdCount, isEnabled, reason) => {
                setStatusError('');
                await moderationService.updateAutoModSetting(reasonCode, {
                  thresholdCount,
                  isEnabled,
                  reason,
                });
                setNotice(`Đã lưu cấu hình tự động tạm ẩn cho ${reasonCode} và ghi nhật ký quản trị.`);
                await loadTabData();
              }}
            />
          ))}
      </div>

      <AnonymousTraceModal
        item={traceItem}
        actorId={user?.userId}
        actorRole={actorRole}
        onClose={() => setTraceItem(null)}
        onOpenSanctionForUser={(u) => setTracedSanctionTarget(u)}
      />

      <UserSanctionModal
        target={tracedSanctionTarget}
        actorRole={actorRole}
        onClose={() => setTracedSanctionTarget(null)}
        onSubmit={async (payload) => {
          await moderationService.sanctionUser(payload.userId, {
            action: payload.action,
            reason: payload.reason,
            durationDays: payload.durationDays,
          });
          setNotice('Đã thực thi chế tài tài khoản và ghi nhật ký quản trị.');
        }}
      />
    </MainLayout>
  );
};
