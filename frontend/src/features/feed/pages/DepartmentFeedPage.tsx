import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MainLayout } from '../../../components/layout/MainLayout';
import { useAuth } from '../../../hooks/useAuth';
import { feedService, hasNextPage } from '../../../services/feed.service';
import { isDemoMode } from '../../../demo/demo.store';
import { identityService } from '../../../services/identity.service';
import { CourseItem, FacultyItem } from '../../../types/identity.types';
import { PostItem, VoteType } from '../../../types/feed.types';
import { ContextualFeedTabs } from '../components/ContextualFeedTabs';
import { PostCard } from '../components/PostCard';
import { PostComposerModal } from '../components/PostComposerModal';

export const DepartmentFeedPage: React.FC = () => {
  const { user } = useAuth();
  const [faculties, setFaculties] = useState<FacultyItem[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [selectedFacultyId, setSelectedFacultyId] = useState(
    user?.facultyId || ''
  );
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [showComposer, setShowComposer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sort, setSort] = useState<'new' | 'hot' | 'unanswered'>('new');
  const [q, setQ] = useState('');
  const [catalogError, setCatalogError] = useState(false);
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const requestId = useRef(0);
  const initializedFaculty = useRef(Boolean(user?.facultyId));

  useEffect(() => {
    let active = true;
    setCatalogError(false);
    identityService.getCatalog().then((res) => {
      if (!active) return;
      setFaculties(res.faculties);
      setCourses(res.courses);
      if (!initializedFaculty.current && res.faculties.length > 0) {
        initializedFaculty.current = true;
        setSelectedFacultyId(user?.facultyId || res.faculties[0].id);
      }
    }).catch(() => { if (active) setCatalogError(true); });
    return () => { active = false; };
  }, [user?.facultyId, catalogAttempt]);

  const loadFeed = useCallback(async (nextPage = 1) => {
    const request = ++requestId.current;
    if (nextPage === 1) setLoading(true); else setLoadingMore(true);
    setError('');
    try {
      const result = await feedService.listPostsPage({
        scope: 'DEPARTMENT',
        facultyId: selectedFacultyId || undefined,
        sort, q, page: nextPage, limit: 20,
      });
      if (request !== requestId.current) return;
      setPosts(previous => nextPage === 1 ? result.data : [...previous, ...result.data.filter(post => !previous.some(item => item.id === post.id))]);
      setPage(nextPage);
      setHasMore(hasNextPage(result.meta, nextPage, 20, result.data.length));
    } catch (err) {
      if (request === requestId.current) {
        if (nextPage === 1) { setPosts([]); setHasMore(false); }
        setError(err instanceof Error ? err.message : 'Không thể tải bài viết. Vui lòng thử lại.');
      }
    } finally {
      if (request === requestId.current) { setLoading(false); setLoadingMore(false); }
    }
  }, [selectedFacultyId, sort, q, user?.userId, user?.isVerifiedStudent]);

  useEffect(() => {
    loadFeed();
    return () => { requestId.current++; };
  }, [loadFeed]);

  const handleVote = async (postId: string, voteType: VoteType | null) => {
    const request = requestId.current;
    const res = await feedService.votePost(postId, voteType);
    if (request !== requestId.current) return;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              upvote_count: res.upvote_count,
              downvote_count: res.downvote_count,
                helpful_count: res.helpful_count,
                currentVote: res.currentVote,
            }
          : p
      )
    );
  };

  return (
    <MainLayout>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <h1
              style={{
                fontFamily: 'var(--font-cahuenga)',
                fontSize: 28,
                fontWeight: 500,
                color: 'var(--color-ink)',
                lineHeight: 1.24,
              }}
            >
              Chuyên mục theo Trường / Viện ĐHBK
            </h1>
            <p style={{ fontSize: 14, color: 'var(--color-stone)', marginTop: 4 }}>
              Không gian trao đổi học thuật chuyên sâu theo từng Trường, Khoa, Viện đào tạo.
            </p>
          </div>
          {user?.isVerifiedStudent && !isDemoMode() && <button
            type="button"
            onClick={() => setShowComposer(true)}
            className="substack-btn-primary"
          >
            + Viết bài trong Khoa/Viện
          </button>}
        </div>

        <ContextualFeedTabs />
        <label>Tìm bài viết<input type="search" maxLength={200} value={q} onChange={e => setQ(e.target.value)} /></label>
        <label>Sắp xếp bài viết<select value={sort} onChange={e => setSort(e.target.value as typeof sort)}>
          <option value="new">Mới nhất</option><option value="hot">Sôi nổi nhất</option><option value="unanswered">Chưa có lời giải</option>
        </select></label>

        <div>
          <label style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Chọn Khoa / Viện hiển thị:
          </label>
          <select
            value={selectedFacultyId}
            onChange={(e) => { initializedFaculty.current = true; setSelectedFacultyId(e.target.value); }}
            style={{ marginTop: 4 }}
          >
            <option value="">-- Tất cả Khoa / Viện --</option>
            {faculties.map((f) => (
              <option key={f.id} value={f.id}>
                [{f.code}] {f.name}
              </option>
            ))}
          </select>
        </div>

        {catalogError && <p role="alert">Không thể tải danh mục khoa. <button type="button" onClick={() => setCatalogAttempt(i => i + 1)}>Thử lại</button></p>}
        {error && <p role="alert">{error} <button type="button" onClick={() => loadFeed()}>Thử lại</button></p>}
        {loading ? (
          <div>Đang tải bài viết theo Khoa/Viện...</div>
        ) : posts.length === 0 ? !error && (
          <div
            style={{
              padding: 32,
              textAlign: 'center',
              background: 'var(--bg-card)',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-muted)',
            }}
          >
            Chưa có thảo luận nào trong Khoa/Viện này.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {posts.map((p) => (
              <PostCard key={p.id} post={p} onVote={handleVote} />
            ))}
          </div>
        )}
        {!loading && hasMore && <button type="button" disabled={loadingMore} onClick={() => loadFeed(page + 1)}>{loadingMore ? 'Đang tải…' : 'Tải thêm bài viết'}</button>}

        {showComposer && user?.isVerifiedStudent && !isDemoMode() && (
          <PostComposerModal
            defaultScope="DEPARTMENT"
            defaultFacultyId={selectedFacultyId}
            faculties={faculties}
            courses={courses}
            onClose={() => setShowComposer(false)}
            onSubmit={async (payload) => {
              const request = requestId.current;
              await feedService.createPost(payload);
              if (request === requestId.current) await loadFeed();
            }}
          />
        )}
      </div>
    </MainLayout>
  );
};
