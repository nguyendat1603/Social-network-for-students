import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { MainLayout } from '../../../components/layout/MainLayout';
import { EmojiPickerButton } from '../../../components/common/EmojiPickerButton';
import { RichTextEditor } from '../../../components/common/RichTextEditor';
import { APP_ROUTES } from '../../../config/routes.config';
import { useAnonymousMode } from '../../../hooks/useAnonymousMode';
import { useAuth } from '../../../hooks/useAuth';
import { useDialog } from '../../../hooks/useDialog';
import { isDemoMode } from '../../../demo/demo.store';
import { ApiError } from '../../../services/api.client';
import { feedService } from '../../../services/feed.service';
import { identityService } from '../../../services/identity.service';
import { PostItem } from '../../../types/feed.types';
import { PostComposerModal } from '../components/PostComposerModal';
import { NestedCommentTree } from '../components/NestedCommentTree';
import { PostCard } from '../components/PostCard';

type Catalog = Awaited<ReturnType<typeof identityService.getCatalog>>;
export function PostDetailPage() {
  const { postId = '' } = useParams();
  const { user } = useAuth();
  const [search] = useSearchParams();
  return <PostDetail key={`${postId}:${user?.userId ?? ''}:${Boolean(user?.isVerifiedStudent)}`} postId={postId}
    canContribute={Boolean(user?.isVerifiedStudent) && !isDemoMode()} context={search.get('code')} />;
}

function RemovePostDialog({ onClose, postId, onRemoved }: { onClose: () => void; postId: string; onRemoved: () => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const dialog = useDialog(() => { if (!pending) onClose(); });
  async function remove() {
    if (pending) return;
    setPending(true); setError('');
    try { await feedService.deletePost(postId); onRemoved(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Không thể gỡ bài.'); }
    finally { setPending(false); }
  }
  return <div ref={dialog} role="dialog" aria-modal="true" aria-label="Gỡ bài viết" tabIndex={-1}
    style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', padding: 20, background: '#020617bf', zIndex: 95 }}>
    <section style={{ background: 'var(--bg-card)', borderRadius: 16, padding: 24, width: 'min(100%,420px)' }}>
      <h3>Gỡ bài viết này?</h3><p>Bài viết sẽ không còn hiển thị công khai. Lịch sử thảo luận vẫn được giữ.</p>
      {error && <p role="alert">{error}</p>}
      <button type="button" disabled={pending} onClick={onClose}>Hủy</button>{' '}
      <button type="button" disabled={pending} onClick={() => void remove()}>{pending ? 'Đang gỡ…' : 'Xác nhận gỡ bài'}</button>
    </section>
  </div>;
}

function PostDetail({ postId, canContribute, context }: { postId: string; canContribute: boolean; context: string | null }) {
  const navigate = useNavigate();
  const { isAnonymousActive } = useAnonymousMode();
  const [post, setPost] = useState<PostItem | null>(null);
  const [commentBody, setCommentBody] = useState('');
  const [commentAnon, setCommentAnon] = useState(isAnonymousActive);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [commentError, setCommentError] = useState('');
  const [commentPending, setCommentPending] = useState(false);
  const [answerError, setAnswerError] = useState('');
  const [accepting, setAccepting] = useState(false);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState('');
  const [remove, setRemove] = useState(false);
  const [notice, setNotice] = useState('');
  const version = useRef(0);
  const active = useRef(false);

  const loadDetail = useCallback(async () => {
    if (!active.current) return;
    const seq = ++version.current;
    setLoading(true); setError('');
    try {
      const data = await feedService.getPostDetail(postId);
      if (seq === version.current) setPost(data);
    } catch (err) {
      if (seq !== version.current) return;
      if (err instanceof ApiError && [401, 403, 404].includes(err.status)) setPost(null);
      setError(err instanceof Error ? err.message : 'Không tải được bài viết.');
    } finally {
      if (seq === version.current) setLoading(false);
    }
  }, [postId]);
  useEffect(() => {
    active.current = true;
    void loadDetail();
    return () => { active.current = false; version.current++; };
  }, [loadDetail]);

  async function addComment(body: string, anon: boolean, parentId?: string) {
    await feedService.createComment(postId, { contentBody: body, isAnonymous: anon, parentCommentId: parentId });
    setNotice('Đã gửi bình luận.');
    await loadDetail();
  }
  async function submitComment(event: React.FormEvent) {
    event.preventDefault();
    if (commentPending || !commentBody.trim()) return;
    setCommentPending(true); setCommentError('');
    try { await addComment(commentBody, commentAnon); setCommentBody(''); }
    catch (err) { setCommentError(err instanceof Error ? err.message : 'Không gửi được bình luận.'); }
    finally { setCommentPending(false); }
  }
  async function accept(id: string | null) {
    if (accepting) return;
    setAccepting(true); setAnswerError('');
    try {
      if (id) await feedService.acceptAnswer(postId, id); else await feedService.clearAcceptedAnswer(postId);
      setNotice(id ? 'Đã chọn câu trả lời.' : 'Đã bỏ chọn câu trả lời.');
      await loadDetail();
    } catch (err) { setAnswerError(err instanceof Error ? err.message : 'Không thể cập nhật câu trả lời.'); }
    finally { setAccepting(false); }
  }
  async function startEdit() {
    if (editLoading) return;
    setEditLoading(true); setEditError('');
    try { setCatalog(await identityService.getCatalog()); }
    catch (err) { setEditError(err instanceof Error ? err.message : 'Không tải được danh mục.'); }
    finally { setEditLoading(false); }
  }
  const courseCode = context && (post?.course?.code === context || post?.courseTags?.some(tag => tag.code === context))
    ? context : post?.course?.code ?? post?.courseTags?.[0]?.code;
  const backTo = courseCode
    ? post?.post_type === 'QUESTION' ? `/course-reviews/forum?courseCode=${encodeURIComponent(courseCode)}`
      : `${APP_ROUTES.COURSE_FEED}?code=${encodeURIComponent(courseCode)}`
    : post?.feed_scope === 'DEPARTMENT' ? APP_ROUTES.DEPARTMENT_FEED : APP_ROUTES.CAMPUS_FEED;
  return <MainLayout courseCode={courseCode}>
    <div style={{ display: 'grid', gap: 20 }}>
      <Link to={backTo}>← {courseCode ? `Quay lại ${courseCode}` : 'Quay lại Bảng tin Học thuật'}</Link>
      {loading && <p role="status">Đang tải chi tiết bài thảo luận…</p>}
      {error && <p role="alert">{error} <button type="button" onClick={() => void loadDetail()}>Thử lại</button></p>}
      {!!post && <>
        <PostCard post={post} onVote={async (id, vote) => { await feedService.votePost(id, vote); await loadDetail(); }}
          onEdit={canContribute ? () => void startEdit() : undefined}
          onRemove={canContribute ? () => setRemove(true) : undefined}
          onReport={() => void loadDetail()} />
        {editLoading && <p role="status">Đang tải danh mục…</p>}
        {editError && <p role="alert">{editError} <button type="button" onClick={() => void startEdit()}>Thử lại</button></p>}
        {notice && <p role="status">{notice}</p>}
        {canContribute ? <form onSubmit={submitComment} style={{
          display: 'grid', gap: 12, padding: 20, border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-lg)', background: 'var(--bg-card)',
        }}>
          <h4>Gửi Câu trả lời / Bình luận Học thuật</h4>
          <RichTextEditor rows={4} value={commentBody} onChange={setCommentBody}
            placeholder="Nhập câu trả lời chi tiết (hỗ trợ LaTeX $$...$$ và Code ```)..."/>
          {commentError && <p role="alert">{commentError}</p>}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <label><input type="checkbox" checked={commentAnon} onChange={e => setCommentAnon(e.target.checked)} /> Trả lời ẩn danh</label>
            <EmojiPickerButton
              label="Chèn emoji vào bình luận"
              align="right"
              disabled={commentPending}
              onSelect={(emoji) => setCommentBody((prev) => `${prev}${emoji}`)}
            />
          </div>
          <button type="submit" className="substack-btn-primary" disabled={commentPending || !commentBody.trim()}>
            {commentPending ? 'Đang gửi…' : 'Gửi Bình luận'}
          </button>
        </form> : !isDemoMode() && <p>Đăng nhập tài khoản sinh viên đã xác minh để tham gia.</p>}
        <section style={{ display: 'grid', gap: 12 }}>
          <h4>Thảo luận & Câu trả lời ({post.comment_count})</h4>
          {answerError && <p role="alert">{answerError}</p>}
          <NestedCommentTree comments={post.comments ?? []} canContribute={canContribute}
            canAcceptAnswer={canContribute && Boolean(post.permissions?.canAcceptAnswer)} accepting={accepting}
            onReply={(parent, body, anon) => addComment(body, anon, parent)}
            onVoteComment={async (id, vote) => { await feedService.voteComment(id, vote); await loadDetail(); }}
            onAcceptAnswer={accept} onReport={() => void loadDetail()} />
        </section>
        {catalog && canContribute && post.permissions?.canEdit && <PostComposerModal post={post} {...catalog}
          onClose={() => setCatalog(null)} onSubmit={async payload => {
            await feedService.updatePost(postId, payload); setNotice('Đã lưu bài viết.'); await loadDetail();
          }} />}
        {remove && canContribute && post.permissions?.canDelete && <RemovePostDialog postId={postId} onClose={() => setRemove(false)}
          onRemoved={() => { if (active.current) navigate(backTo, { replace: true }); }} />}
      </>}
    </div>
  </MainLayout>;
}
