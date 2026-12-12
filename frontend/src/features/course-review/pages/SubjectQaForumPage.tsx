import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MainLayout } from '../../../components/layout/MainLayout';
import { PostCard } from '../../feed/components/PostCard';
import { courseReviewService } from '../../../services/course-review.service';
import { feedService, hasNextPage } from '../../../services/feed.service';
import { useAuth } from '../../../hooks/useAuth';
import { isDemoMode } from '../../../demo/demo.store';
import { identityService } from '../../../services/identity.service';
import { PostItem, VoteType } from '../../../types/feed.types';
import { CourseItem, FacultyItem } from '../../../types/identity.types';
import { PostComposerModal } from '../../feed/components/PostComposerModal';
import { SubjectQuestionSearch } from '../components/SubjectQuestionSearch';
import { M2Pagination } from '../../feed/components/M2Pagination';

export const SubjectQaForumPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedCourseCode = (searchParams.get('courseCode') ?? searchParams.get('code'))?.trim().toUpperCase();
  const { user } = useAuth();

  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [faculties, setFaculties] = useState<FacultyItem[]>([]);
  const [showComposer, setShowComposer] = useState(false);
  const [error, setError] = useState('');
  const [catalogError, setCatalogError] = useState(false);
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const requestVersion = useRef(0);
  const [keyword, setKeyword] = useState('');
  const [onlyAccepted, setOnlyAccepted] = useState(false);
  const [onlyUnanswered, setOnlyUnanswered] = useState(false);
  const [questions, setQuestions] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [sort, setSort] = useState<'new' | 'hot'>('new');

  useEffect(() => {
    let active = true;
    setCatalogError(false);
    identityService
      .getCatalog()
      .then(res => { if (active) { setCourses(res.courses); setFaculties(res.faculties); } })
      .catch(() => { if (active) setCatalogError(true); });
    return () => { active = false; };
  }, [catalogAttempt]);

  const runSearch = useCallback(async (nextPage = 1) => {
    const version = ++requestVersion.current;
    if (nextPage === 1) { setLoading(true); setLoadingMore(false); } else setLoadingMore(true);
    setError('');
    try {
      const result = await courseReviewService.searchSubjectForumPage({
        courseCode: selectedCourseCode,
        q: keyword || undefined,
        onlyAccepted,
        answered: onlyUnanswered ? false : undefined,
        sort,
        page: nextPage,
        limit: 20,
      });
      if (version === requestVersion.current) {
        const items = result.data.filter(question => question.post_type === 'QUESTION');
        setQuestions(previous => nextPage === 1 ? items : [...previous, ...items.filter(item => !previous.some(p => p.id === item.id))]);
        setPage(nextPage); setHasMore(hasNextPage(result.meta, nextPage, 20, result.data.length));
      }
    } catch (err) {
      if (version === requestVersion.current) {
        if (nextPage === 1) { setQuestions([]); setHasMore(false); }
        setError(err instanceof Error ? err.message : 'Không thể tải câu hỏi. Vui lòng thử lại.');
      }
    } finally {
      if (version === requestVersion.current) { setLoading(false); setLoadingMore(false); }
    }
  }, [selectedCourseCode, keyword, onlyAccepted, onlyUnanswered, sort, user?.userId, user?.isVerifiedStudent]);

  useEffect(() => {
    runSearch();
    return () => { requestVersion.current++; };
  }, [runSearch]);

  const handleVote = async (postId: string, voteType: VoteType | null) => {
    const seq = requestVersion.current;
    const { targetId: _, ...vote } = await feedService.votePost(postId, voteType);
    if (seq === requestVersion.current) setQuestions(items => items.map(item => item.id === postId ? { ...item, ...vote } : item));
  };

  return (
    <MainLayout pageClassName="campus-page campus-reviews" onAsk={courses.length && user?.isVerifiedStudent && !isDemoMode() ? () => setShowComposer(true) : undefined}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>
            Hỏi đáp học phần
          </h1>
          <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            Tra cứu câu hỏi học thuật cũ theo mã học phần, từ khóa lỗi hoặc lời giải đã được xác nhận Accepted Answer.
          </p>
        </div>

        <SubjectQuestionSearch
          courses={courses}
          selectedCourseCode={selectedCourseCode ?? ''}
          keyword={keyword}
          onlyAccepted={onlyAccepted}
          onCourseChange={code => {
            setShowComposer(false);
            const next = new URLSearchParams(searchParams);
            if (code) next.set('courseCode', code); else next.delete('courseCode');
            next.delete('code');
            setSearchParams(next);
          }}
          onKeywordChange={setKeyword}
          onOnlyAcceptedChange={value => { setOnlyAccepted(value); if (value) setOnlyUnanswered(false); }}
          onlyUnanswered={onlyUnanswered}
          onOnlyUnansweredChange={value => { setOnlyUnanswered(value); if (value) setOnlyAccepted(false); }}
        />
        <label>Sắp xếp câu hỏi<select value={sort} onChange={e => setSort(e.target.value as typeof sort)}>
          <option value="new">Mới nhất</option><option value="hot">Sôi nổi nhất</option>
        </select></label>
        {catalogError && <p role="alert">Không thể tải danh mục học phần. <button type="button" onClick={() => setCatalogAttempt(i => i+1)}>Thử lại</button></p>}
        {error && <p role="alert">{error} <button type="button" onClick={() => void runSearch()}>Thử lại</button></p>}

        {loading ? (
          <div>Đang tìm kiếm câu hỏi học thuật...</div>
        ) : questions.length === 0 ? !error && (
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
            Không tìm thấy câu hỏi nào khớp bộ lọc.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {questions.map((q) => (
              <PostCard key={q.id} post={q} onVote={handleVote}
                detailHref={selectedCourseCode ? `/feed/posts/${q.id}?code=${encodeURIComponent(selectedCourseCode)}` : undefined} />
            ))}
          </div>
        )}
        {!loading && questions.length > 0 && <M2Pagination page={page} loading={loadingMore} hasMore={hasMore} shown={questions.length}
          onMore={() => void runSearch(page + 1)} />}
        {showComposer && user?.isVerifiedStudent && !isDemoMode() && <PostComposerModal defaultScope={selectedCourseCode ? 'COURSE' : 'CAMPUS'} defaultPostType="QUESTION"
          defaultCourseId={courses.find(course => course.code === selectedCourseCode)?.id}
          courses={courses} faculties={faculties} onClose={() => setShowComposer(false)}
          onSubmit={async payload => {
            const version = requestVersion.current;
            await feedService.createPost(payload);
            if (version === requestVersion.current) await runSearch();
          }} />}
      </div>
    </MainLayout>
  );
};
