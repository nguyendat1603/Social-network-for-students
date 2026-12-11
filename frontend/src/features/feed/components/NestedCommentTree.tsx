import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CommentItem, VoteType } from '../../../types/feed.types';
import { LatexMathRenderer } from '../../../components/common/LatexMathRenderer';
import { ReportViolationModal } from '../../moderation/components/ReportViolationModal';
import { AcceptedAnswerBadge } from './AcceptedAnswerBadge';
import { VoteEndorseBar } from './VoteEndorseBar';

interface Actions {
  canContribute: boolean; canAcceptAnswer: boolean; accepting: boolean;
  onReply: (parentId: string, body: string, anonymous: boolean) => Promise<void>;
  onVoteComment: (commentId: string, vote: VoteType | null) => Promise<void>;
  onAcceptAnswer: (commentId: string | null) => Promise<void>;
  onReport: () => void;
}

function CommentNode({ comment: c, depth, actions }: { comment: CommentItem; depth: number; actions: Actions }) {
  const [reply, setReply] = useState(false);
  const [body, setBody] = useState('');
  const [anon, setAnon] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState(false);
  const author = c.is_anonymous
    ? `🎭 @${c.author?.anonymous_handle || 'SinhVienAnDanh'}`
    : c.author?.full_name || 'Sinh viên';
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending || !body.trim()) return;
    setPending(true); setError('');
    try { await actions.onReply(c.id, body, anon); setBody(''); setReply(false); }
    catch (err) { setError(err instanceof Error ? err.message : 'Không gửi được phản hồi.'); }
    finally { setPending(false); }
  }
  return <div style={{ display: 'grid', gap: 8 }}>
    <article style={{
      padding: 12, overflowWrap: 'anywhere', background: c.is_accepted ? 'var(--color-highlight-yellow)' : 'var(--bg-secondary)',
      border: '1px solid var(--border-color)', borderRadius: 16, display: 'grid', gap: 8, minWidth: 0,
    }}>
      <header style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <strong>{!c.is_anonymous && c.author?.id ? <Link to={`/profile/${encodeURIComponent(c.author.id)}`}>{author}</Link> : author}</strong>
        <time style={{ fontSize: 12 }} dateTime={c.created_at}>{new Date(c.created_at).toLocaleString('vi-VN')}</time>
        {c.is_accepted && <AcceptedAnswerBadge />}
      </header>
      <LatexMathRenderer content={c.content_body} />
      <VoteEndorseBar upvoteCount={c.upvote_count} downvoteCount={c.downvote_count} helpfulCount={c.helpful_count}
        ownContent={c.viewerOwns} currentVote={c.currentVote} onVote={vote => actions.onVoteComment(c.id, vote)} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {actions.canContribute && depth < 31 && <button disabled={pending} type="button" onClick={() => setReply(!reply)}>↩ Trả lời</button>}
        {actions.canAcceptAnswer && c.parent_comment_id === null && c.canBeAccepted &&
          <button disabled={actions.accepting} type="button" onClick={() => void actions.onAcceptAnswer(c.is_accepted ? null : c.id)}>
            {c.is_accepted ? 'Bỏ câu trả lời đúng' : '✓ Chọn làm Câu trả lời đúng'}
          </button>}
        {actions.canContribute && !c.viewerOwns && <button type="button" onClick={() => setReport(true)}>Báo cáo bình luận</button>}
      </div>
      {report && <ReportViolationModal isOpen targetType="COMMENT" targetId={c.id}
        onClose={() => setReport(false)} onSuccess={actions.onReport} />}
      {reply && <form onSubmit={submit} style={{ display: 'grid', gap: 8 }}>
        <textarea aria-label="Nội dung phản hồi" rows={2} maxLength={10000} value={body} onChange={e => setBody(e.target.value)}
          placeholder="Nhập phản hồi của bạn (hỗ trợ LaTeX $...$ và Code ```)..."/>
        {error && <p role="alert">{error}</p>}
        <label><input type="checkbox" checked={anon} onChange={e => setAnon(e.target.checked)} /> Phản hồi ẩn danh</label>
        <button type="submit" disabled={pending || !body.trim()}>{pending ? 'Đang gửi…' : 'Gửi phản hồi'}</button>
      </form>}
    </article>
    {!!c.replies?.length && <div style={{ paddingInlineStart: depth < 4 ? 8 : 0, display: 'grid', gap: 8 }}>
      {c.replies.map(child => <CommentNode key={child.id} comment={child} depth={depth + 1} actions={actions} />)}
    </div>}
  </div>;
}

export function NestedCommentTree({ comments, ...actions }: Actions & { comments: CommentItem[] }) {
  return comments.length ? <div style={{ display: 'grid', gap: 12 }}>
    {comments.map(comment => <CommentNode key={comment.id} comment={comment} depth={0} actions={actions} />)}
  </div> : <p role="status">Chưa có bình luận.</p>;
}
