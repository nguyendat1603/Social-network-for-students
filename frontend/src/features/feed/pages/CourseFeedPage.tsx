import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { APP_ROUTES } from '../../../config/routes.config';
import { MainLayout } from '../../../components/layout/MainLayout';
import { feedService, hasNextPage } from '../../../services/feed.service';
import { useAuth } from '../../../hooks/useAuth';
import { isDemoMode } from '../../../demo/demo.store';
import { identityService } from '../../../services/identity.service';
import { CourseItem, FacultyItem } from '../../../types/identity.types';
import { PostItem, VoteType } from '../../../types/feed.types';
import { PostCard } from '../components/PostCard';
import { PostComposerModal } from '../components/PostComposerModal';
import { useCourseFollows } from '../useCourseFollows';

export const CourseFeedPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedCourseCode = (searchParams.get('code') ?? searchParams.get('courseCode'))?.trim().toUpperCase();
  const { user } = useAuth();
  const follows = useCourseFollows();

  const [faculties, setFaculties] = useState<FacultyItem[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [sort, setSort] = useState<'new' | 'hot'>('new');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [showComposer, setShowComposer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestVersion = useRef(0);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState(false);
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const selectedCourse = courses.find(course => course.code === selectedCourseCode);

  useEffect(() => {
    let active = true;
    setCatalogLoading(true); setCatalogError(false);
    identityService.getCatalog().then((res) => {
      if (!active) return;
      setFaculties(res.faculties);
      setCourses(res.courses);
    }).catch(() => { if (active) setCatalogError(true); })
      .finally(() => { if (active) setCatalogLoading(false); });
    return () => { active = false; };
  }, [catalogAttempt]);

  const loadFeed = useCallback(async (nextPage = 1) => {
    const version = ++requestVersion.current;
    setError('');
    if (selectedCourseCode === undefined) { setPosts([]); setHasMore(false); setLoading(false); setLoadingMore(false); return; }
    if (nextPage === 1) { setLoading(true); setLoadingMore(false); } else setLoadingMore(true);
    try {
      const result = await feedService.listPostsPage({
        scope: 'COURSE',
        courseCode: selectedCourseCode,
        postType: 'DISCUSSION',
        sort, q, page: nextPage, limit: 20,
      });
      if (version !== requestVersion.current) return;
      setPosts(previous => nextPage === 1 ? result.data : [...previous, ...result.data.filter(post => !previous.some(item => item.id === post.id))]);
      setPage(nextPage);
      setHasMore(hasNextPage(result.meta, nextPage, 20, result.data.length));
      setError('');
    } catch (err) {
      if (version !== requestVersion.current) return;
      if (nextPage === 1) { setPosts([]); setHasMore(false); }
      setError(err instanceof Error ? err.message : 'Không thể tải bài viết học phần. Vui lòng thử lại.');
    } finally {
      if (version === requestVersion.current) { setLoading(false); setLoadingMore(false); }
    }
  }, [selectedCourseCode, sort, q, user?.userId, user?.isVerifiedStudent]);

  useEffect(() => {
    loadFeed();
    return () => { requestVersion.current++; };
  }, [loadFeed]);

  const handleSelectCourse = (code: string) => {
    setShowComposer(false);
    setSearchParams(code ? { code } : {});
  };

  const handleVote = async (postId: string, voteType: VoteType | null) => {
    const request = requestVersion.current;
    const res = await feedService.votePost(postId, voteType);
    if (request !== requestVersion.current) return;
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
      {catalogError && <p role="alert">Không thể tải danh sách học phần. <button type="button" onClick={() => setCatalogAttempt(i => i + 1)}>Thử lại</button></p>}
      {error && <p role="alert">{error} <button type="button" onClick={() => loadFeed()}>Thử lại</button></p>}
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
              Thảo luận {selectedCourseCode ? `· ${selectedCourseCode}` : 'học phần'}
            </h1>
            <p style={{ fontSize: 14, color: 'var(--color-stone)', marginTop: 4 }}>
              Trao đổi cách học, kinh nghiệm và bài tập lớn. Câu hỏi cần lời giải nằm trong tab Hỏi đáp.
            </p>
          </div>
          {user?.isVerifiedStudent && !isDemoMode() && <button
            type="button"
            disabled={!courses.some(course => course.code === selectedCourseCode)}
            onClick={() => setShowComposer(true)}
            className="substack-btn-primary"
          >
            + Đăng bài thảo luận
          </button>}
        </div>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
          Học phần
          <select value={selectedCourseCode ?? ''} onChange={event => handleSelectCourse(event.target.value)} disabled={catalogLoading}>
            <option value="">Chọn một học phần</option>
            {courses.map(course => <option key={course.id} value={course.code}>{course.code} · {course.name}</option>)}
          </select>
        </label>
        {selectedCourse && follows.enabled && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="substack-btn-outline" type="button" disabled={!follows.ready || Boolean(follows.pending)}
            onClick={() => void follows.toggle(selectedCourse)}>{follows.pending ? 'Đang cập nhật…' :
              follows.items.some(item => item.id === selectedCourse.id) ? 'Bỏ theo dõi' : 'Theo dõi học phần'}</button>
          <Link to={APP_ROUTES.COURSES}>Các học phần đang theo dõi</Link>
          {follows.error && <p role="alert">{follows.error} <button type="button" onClick={follows.retry}>Tải lại</button></p>}
        </div>}
        <label>Tìm bài thảo luận<input type="search" maxLength={200} value={q} onChange={e => setQ(e.target.value)} /></label>
        <label>Sắp xếp bài viết<select value={sort} onChange={event => setSort(event.target.value as typeof sort)}>
          <option value="new">Mới nhất</option><option value="hot">Sôi nổi nhất</option>
        </select></label>

        {catalogLoading || loading ? (
          <div>Đang tải bài viết của học phần #{selectedCourseCode}...</div>
        ) : selectedCourseCode === undefined ? <p>Chọn một môn ở trên hoặc <Link to={APP_ROUTES.COURSES}>xem danh mục học phần</Link>.</p> : posts.length === 0 ? !error && (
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
            Chưa có bài thảo luận cho học phần này. Bạn có thể xem câu hỏi trong tab Hỏi đáp.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {posts.map((p) => (
              <PostCard key={p.id} post={p} onVote={handleVote} detailHref={`/feed/posts/${p.id}?code=${encodeURIComponent(selectedCourseCode ?? '')}`} />
            ))}
          </div>
        )}
        {!loading && hasMore && <button type="button" disabled={loadingMore} onClick={() => loadFeed(page + 1)}>{loadingMore ? 'Đang tải…' : 'Tải thêm bài viết'}</button>}

        {showComposer && user?.isVerifiedStudent && !isDemoMode() && selectedCourse && (
          <PostComposerModal
            defaultScope="COURSE"
            defaultPostType="DISCUSSION"
            defaultCourseId={selectedCourse.id}
            faculties={faculties}
            courses={courses}
            onClose={() => setShowComposer(false)}
            onSubmit={async (payload) => {
              const request = requestVersion.current;
              await feedService.createPost(payload);
              if (request === requestVersion.current) await loadFeed();
            }}
          />
        )}
      </div>
    </MainLayout>
  );
};
