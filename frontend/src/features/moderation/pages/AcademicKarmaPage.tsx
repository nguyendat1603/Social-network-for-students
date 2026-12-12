import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MainLayout } from '../../../components/layout/MainLayout';
import { identityService } from '../../../services/identity.service';
import { moderationService } from '../../../services/moderation.service';
import { FacultyItem } from '../../../types/identity.types';
import {
  KarmaLeaderboardItem,
  KarmaSummaryResponse,
  PaginationMeta,
  UserPrivilegesResponse,
} from '../../../types/moderation.types';
import { KarmaPointsSummary } from '../components/KarmaPointsSummary';
import { PrivilegeUnlockProgress } from '../components/PrivilegeUnlockProgress';
import styles from '../ModerationAdmin.module.css';

export const AcademicKarmaPage: React.FC = () => {
  const [statusError, setStatusError] = useState('');
  const [summary, setSummary] = useState<KarmaSummaryResponse | null>(null);
  const [privileges, setPrivileges] = useState<UserPrivilegesResponse | null>(null);
  const [faculties, setFaculties] = useState<FacultyItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<KarmaLeaderboardItem[]>([]);
  const [leaderboardMeta, setLeaderboardMeta] = useState<PaginationMeta>({ page: 1, limit: 20, total: 0 });
  const [facultyId, setFacultyId] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const [leaderboardPage, setLeaderboardPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'LEADERBOARD'>('OVERVIEW');
  const overviewSeqRef = useRef(0);
  const leaderboardSeqRef = useRef(0);

  const loadOverview = useCallback(async (page = 1, initial = false) => {
    const seq = ++overviewSeqRef.current;
    setStatusError('');
    if (initial) setLoading(true);
    else setHistoryLoading(true);
    try {
      const [sumRes, privRes, catalogRes] = await Promise.all([
        moderationService.getMyKarma({ page, limit: 15 }),
        moderationService.getMyPrivileges(),
        initial ? identityService.getCatalog().catch(() => ({ faculties: [], courses: [] })) : Promise.resolve(null),
      ]);
      if (seq !== overviewSeqRef.current) return;
      setSummary(sumRes);
      setPrivileges(privRes);
      if (catalogRes) setFaculties(catalogRes.faculties || []);
    } catch (err) {
      if (seq !== overviewSeqRef.current) return;
      setStatusError(err instanceof Error ? err.message : 'Không thể tải dữ liệu điểm uy tín. Vui lòng thử lại.');
    } finally {
      if (seq === overviewSeqRef.current) {
        setLoading(false);
        setHistoryLoading(false);
      }
    }
  }, []);

  const loadLeaderboard = useCallback(async (selectedFaculty: string, page: number) => {
    const seq = ++leaderboardSeqRef.current;
    setStatusError('');
    setLeaderboardLoading(true);
    try {
      const res = await moderationService.getLeaderboardWithMeta({
        facultyId: selectedFaculty || undefined,
        page,
        limit: 15,
      });
      if (seq !== leaderboardSeqRef.current) return;
      setLeaderboard(res.items);
      setLeaderboardMeta(res.meta);
    } catch (err) {
      if (seq !== leaderboardSeqRef.current) return;
      setStatusError(err instanceof Error ? err.message : 'Không thể tải bảng vinh danh.');
    } finally {
      if (seq === leaderboardSeqRef.current) setLeaderboardLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview(1, true);
    return () => {
      overviewSeqRef.current += 1;
    };
  }, [loadOverview]);

  useEffect(() => {
    if (activeTab === 'LEADERBOARD') {
      void loadLeaderboard(facultyId, leaderboardPage);
      return () => {
        leaderboardSeqRef.current += 1;
      };
    }
    leaderboardSeqRef.current += 1;
  }, [activeTab, facultyId, leaderboardPage, loadLeaderboard]);

  const handleHistoryPageChange = (nextPage: number) => {
    setHistoryPage(nextPage);
    void loadOverview(nextPage, false);
  };

  const leaderboardPages = Math.max(1, Math.ceil(leaderboardMeta.total / Math.max(1, leaderboardMeta.limit)));

  return (
    <MainLayout pageClassName="campus-page campus-reputation">
      <div className={styles.page}>
        <div className={styles.headerCard}>
          <div className={styles.headerTop}>
            <div>
              <h1 className={styles.title}>⭐ Uy tín Học thuật (Academic Karma)</h1>
              <p className={styles.subtitle}>
                Ghi nhận đóng góp học thuật minh bạch: câu trả lời được chấp nhận (+15), tài liệu hữu ích (+5), bài viết/bình luận tích cực (+2). Không giới hạn quyền học tập theo điểm.
              </p>
            </div>

            <div className={styles.tabBar}>
              <button
                type="button"
                onClick={() => setActiveTab('OVERVIEW')}
                className={`${styles.tabBtn} ${activeTab === 'OVERVIEW' ? styles.tabBtnActive : ''}`}
              >
                Điểm & Lịch sử của tôi
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('LEADERBOARD')}
                className={`${styles.tabBtn} ${activeTab === 'LEADERBOARD' ? styles.tabBtnActive : ''}`}
              >
                🏆 Bảng Vinh danh
              </button>
            </div>
          </div>
        </div>

        {statusError && (
          <div role="alert" className={styles.alert}>
            <span>{statusError}</span>
            <button
              type="button"
              onClick={() =>
                activeTab === 'OVERVIEW'
                  ? void loadOverview(historyPage, true)
                  : void loadLeaderboard(facultyId, leaderboardPage)
              }
              className={styles.btn}
            >
              Thử lại
            </button>
          </div>
        )}

        {loading ? (
          <div className={styles.emptyState}>Đang tải dữ liệu uy tín học thuật...</div>
        ) : activeTab === 'OVERVIEW' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {summary && (
              <KarmaPointsSummary
                summary={summary}
                historyMeta={summary.history?.meta ?? { page: historyPage, limit: 15, total: summary.stats.transactionsCount }}
                historyLoading={historyLoading}
                onPageChange={handleHistoryPageChange}
              />
            )}
            {privileges && <PrivilegeUnlockProgress privileges={privileges} />}
          </div>
        ) : (
          <div className={styles.panel}>
            <div className={styles.cardHeader}>
              <div>
                <h2 style={{ margin: 0, fontSize: 17, color: 'var(--text-primary)' }}>
                  🌟 Bảng Vinh danh Sinh viên Đóng góp Học thuật
                </h2>
                <p className={styles.subtitle}>
                  Chỉ hiển thị thông tin học thuật công khai của sinh viên đã xác minh (không hiển thị MSSV, email hay bí danh ẩn danh).
                </p>
              </div>
              <label className={styles.filterField} style={{ maxWidth: 260 }}>
                Lọc theo Khoa / Viện
                <select
                  aria-label="Lọc bảng vinh danh theo khoa"
                  value={facultyId}
                  onChange={(e) => {
                    setFacultyId(e.target.value);
                    setLeaderboardPage(1);
                  }}
                  className={styles.select}
                >
                  <option value="">Toàn trường</option>
                  {faculties.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.code} · {f.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {leaderboardLoading ? (
              <div className={styles.emptyState}>Đang tải bảng vinh danh...</div>
            ) : leaderboard.length === 0 ? (
              <div className={styles.emptyState}>
                Chưa có sinh viên phù hợp trong bảng vinh danh.
              </div>
            ) : (
              <div className={styles.list}>
                {leaderboard.map((item) => {
                  const rankIcon =
                    item.rank === 1 ? '🥇' : item.rank === 2 ? '🥈' : item.rank === 3 ? '🥉' : `#${item.rank}`;

                  return (
                    <div key={item.userId} className={styles.card}>
                      <div className={styles.cardHeader}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <span style={{ fontWeight: 800, fontSize: item.rank <= 3 ? 20 : 14, minWidth: 30, textAlign: 'center' }}>
                            {rankIcon}
                          </span>
                          <div>
                            <div className={styles.badgeRow}>
                              <strong style={{ fontSize: 14 }}>{item.fullName}</strong>
                              <span className={styles.badge}>{item.badgeLabel}</span>
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                              {[item.facultyName, item.major].filter(Boolean).join(' • ') || 'Sinh viên HUST'}
                            </div>
                          </div>
                        </div>

                        <strong style={{ fontSize: 15, color: item.karmaPoints >= 0 ? '#166534' : '#b91c1c' }}>
                          {item.karmaPoints > 0 ? `+${item.karmaPoints}` : item.karmaPoints} Karma
                        </strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {leaderboardPages > 1 && (
              <div className={styles.pagination}>
                <span>
                  Trang {leaderboardMeta.page} / {leaderboardPages} (Tổng {leaderboardMeta.total} sinh viên)
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    disabled={leaderboardLoading || leaderboardMeta.page <= 1}
                    onClick={() => setLeaderboardPage((p) => Math.max(1, p - 1))}
                    className={styles.btn}
                  >
                    ← Trang trước
                  </button>
                  <button
                    type="button"
                    disabled={leaderboardLoading || leaderboardMeta.page >= leaderboardPages}
                    onClick={() => setLeaderboardPage((p) => p + 1)}
                    className={styles.btn}
                  >
                    Trang sau →
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </MainLayout>
  );
};
