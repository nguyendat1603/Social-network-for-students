import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PostItem, VoteType } from '../../../types/feed.types';
import { CourseTagPill } from '../../../components/common/CourseTagPill';
import { LatexMathRenderer } from '../../../components/common/LatexMathRenderer';
import { AcceptedAnswerBadge } from './AcceptedAnswerBadge';
import { PostReactionBar } from './PostReactionBar';
import { VoteEndorseBar } from './VoteEndorseBar';
import styles from './PostCard.module.css';
import { useAuth } from '../../../hooks/useAuth';
import { isDemoMode } from '../../../demo/demo.store';
import { ReportViolationModal } from '../../moderation/components/ReportViolationModal';

interface PostCardProps {
  post: PostItem;
  onVote: (postId: string, voteType: VoteType | null) => void | Promise<void>;
  compact?: boolean;
  detailHref?: string;
  onEdit?: () => void;
  onRemove?: () => void;
  onReport?: () => void;
}

export const PostCard: React.FC<PostCardProps> = ({ post, onVote, compact = false, detailHref, onEdit, onRemove, onReport }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [shareStatus, setShareStatus] = useState('');
  const [report, setReport] = useState(false);
  const href = detailHref ?? `/feed/posts/${post.id}`;

  const authorName = post.is_anonymous
    ? `@${post.author?.anonymous_handle || 'SinhVienAnDanh'}`
    : post.author?.full_name || 'Sinh viên Bách Khoa';

  const authorLabel = !post.is_anonymous && post.author?.id
    ? <Link to={`/profile/${encodeURIComponent(post.author.id)}`}>{authorName}</Link>
    : authorName;

  const initials = post.is_anonymous
    ? 'ẨN'
    : authorName
        .split(' ')
        .slice(-2)
        .map((w) => w[0])
        .join('')
        .toUpperCase();

  const postTypeLabel =
    post.post_type === 'QUESTION'
      ? 'Hỏi đáp Học thuật'
      : post.post_type === 'ANNOUNCEMENT'
      ? 'Thông báo Học vụ'
      : 'Góc Chia sẻ & Biên tập';

  const formattedTime = new Date(post.created_at).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/feed/posts/${post.id}`);
      setShareStatus('Đã chép liên kết');
    } catch {
      setShareStatus('Không thể sao chép. Hãy mở chi tiết và chép địa chỉ trang.');
    }
  };

  if (compact) return (
    <article className={styles.card}>
      <header className={styles.authorRow}>
        <span className={`${styles.avatar} ${post.is_anonymous ? styles.anonymous : ''}`} aria-hidden="true">{initials}</span>
        <div className={styles.authorInfo}>
          <strong>{authorLabel}</strong>
          <time dateTime={post.created_at}>{formattedTime}</time>
        </div>
        <span className={styles.type}>{post.post_type === 'QUESTION' ? 'Hỏi đáp' : post.post_type === 'ANNOUNCEMENT' ? 'Thông báo' : 'Chia sẻ'}</span>
      </header>
      <h2 className={styles.title}><Link to={href}>{post.title}</Link></h2>
      <div className={styles.preview}><LatexMathRenderer content={post.content_body} /></div>
      <Link className={styles.readMore} to={href}>Xem thêm →</Link>
      {(post.accepted_comment_id || !!post.courseTags?.length) && <div className={styles.tags}>
        {post.courseTags?.map(tag => <CourseTagPill key={tag.id} code={tag.code} name={tag.name} />)}
        {post.accepted_comment_id && <AcceptedAnswerBadge />}
      </div>}
      <footer className={styles.actions}>
        <VoteEndorseBar
          upvoteCount={post.upvote_count}
          downvoteCount={post.downvote_count}
          helpfulCount={post.helpful_count}
          currentVote={post.currentVote}
          ownContent={post.permissions?.canEdit}
          commentCount={post.comment_count}
          onVote={type => onVote(post.id, type)}
          onOpenComments={() => navigate(href)}
        />
        <button type="button" onClick={handleShare}>Chia sẻ</button>
      </footer>
      <PostReactionBar
        postId={post.id}
        initialCounts={post.reaction_counts}
        initialMyReaction={post.my_reaction}
      />
      {shareStatus && <p className={styles.shareStatus} role="status">{shareStatus}</p>}
    </article>
  );

  return (
    <article className="substack-post-item">
      {shareStatus && <p role="status">{shareStatus}</p>}
      {/* 1. Author Row + Top-right 'Theo dõi' (Subscribe) Link in #ff6719 */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 10,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            minWidth: 0,
          }}
        >
          {/* 32px Circular Avatar */}
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: '50%',
              backgroundColor: post.is_anonymous ? '#232525' : '#eeeeee',
              color: post.is_anonymous ? '#ffffff' : '#363737',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 12,
              fontWeight: 600,
              flexShrink: 0,
            }}
          >
            {initials}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: 6,
              flexWrap: 'wrap',
              minWidth: 0,
            }}
          >
            <span
              style={{
                fontFamily: 'var(--font-system-ui)',
                fontSize: 15,
                fontWeight: 600,
                color: 'var(--color-ink)',
              }}
            >
              {authorLabel}
            </span>

            <span style={{ fontSize: 13, color: 'var(--color-stone)' }}>
              · {formattedTime}
            </span>
          </div>
        </div>

        {/* Inline 'Theo dõi' (Subscribe) Link in #ff6719 */}

      </div>

      {/* 2. Substack AI / Academic Annotation Badge Row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
          marginBottom: 8,
        }}
      >
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 13,
            fontWeight: 500,
            color: 'var(--color-ink)',
          }}
        >
          <span
            style={{
              width: 16,
              height: 16,
              borderRadius: 4,
              backgroundColor: 'var(--color-cloud)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 10,
            }}
          >
            {post.post_type === 'QUESTION' ? '?' : '✦'}
          </span>
          <span>{postTypeLabel}</span>
          <span style={{ color: 'var(--color-stone)', fontWeight: 400 }}>
            · 3 phút đọc
          </span>
        </span>

        {post.accepted_comment_id && <AcceptedAnswerBadge />}

        {post.has_latex && (
          <span
            style={{
              fontSize: 12,
              fontFamily: 'var(--font-jetbrains-mono)',
              color: 'var(--color-stone)',
              backgroundColor: 'var(--color-cloud)',
              padding: '2px 8px',
              borderRadius: 9999,
            }}
          >
            ∑ LaTeX
          </span>
        )}

        {post.has_code && (
          <span
            style={{
              fontSize: 12,
              fontFamily: 'var(--font-jetbrains-mono)',
              color: 'var(--color-stone)',
              backgroundColor: 'var(--color-cloud)',
              padding: '2px 8px',
              borderRadius: 9999,
            }}
          >
            &lt;/&gt; Code
          </span>
        )}
      </div>

      {/* 3. Post Title (system-ui 600 at 20px #363737) */}
      <Link
        to={href}
        style={{
          display: 'block',
          fontFamily: 'var(--font-system-ui)',
          fontSize: 20,
          fontWeight: 600,
          color: 'var(--color-ink)',
          lineHeight: 1.35,
          marginBottom: 8,
          textDecoration: 'none',
        }}
      >
        {post.title}
      </Link>

      {/* 4. Long-form Post Body in Spectral Serif 18.5-19px */}
      <div style={{ marginBottom: 14 }}>
        <LatexMathRenderer content={post.content_body} />
      </div>
      {!!post.attachments?.length && <ul aria-label="Liên kết đính kèm">
        {post.attachments.filter(file => /^https?:\/\//i.test(file.file_url)).map(file =>
          <li key={file.id ?? file.file_url}><a href={file.file_url} target="_blank" rel="noopener noreferrer">{file.file_name}</a></li>)}
      </ul>}

      {/* 5. Course Hashtag Pills */}
      {post.courseTags && post.courseTags.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 14,
          }}
        >
          {post.courseTags.map((tag) => (
            <CourseTagPill key={tag.id} code={tag.code} name={tag.name} />
          ))}
        </div>
      )}

      {/* 6. Substack Engagement Action Row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          paddingTop: 4,
          flexWrap: 'wrap',
        }}
      >
        <VoteEndorseBar
          upvoteCount={post.upvote_count}
          downvoteCount={post.downvote_count}
          helpfulCount={post.helpful_count}
          currentVote={post.currentVote}
          ownContent={post.permissions?.canEdit}
          commentCount={post.comment_count}
          onVote={(type) => onVote(post.id, type)}
          onOpenComments={() => navigate(href)}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          {post.permissions?.canEdit && onEdit && <button type="button" onClick={onEdit}>Sửa bài</button>}
          {post.permissions?.canDelete && onRemove && <button type="button" onClick={onRemove}>Gỡ bài</button>}
          {onReport && user?.isVerifiedStudent && !isDemoMode() && !post.permissions?.canEdit &&
            <button type="button" onClick={() => setReport(true)}>Báo cáo bài viết</button>}
          {report && <ReportViolationModal isOpen targetType="POST" targetId={post.id} targetTitle={post.title}
            onClose={() => setReport(false)} onSuccess={onReport} />}
          <button
            type="button"
            onClick={handleShare}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: 'transparent',
              border: 'none',
              padding: '4px 6px',
              color: 'var(--color-stone)',
              fontSize: 13,
              fontWeight: 400,
            }}
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="18" cy="5" r="3" />
              <circle cx="6" cy="12" r="3" />
              <circle cx="18" cy="19" r="3" />
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
            </svg>
            <span>{shareStatus || 'Chia sẻ'}</span>
          </button>

          <Link
            to={href}
            style={{
              fontSize: 13,
              fontWeight: 500,
              color: 'var(--color-ink)',
            }}
          >
            Đọc chi tiết →
          </Link>
        </div>
      </div>

      <PostReactionBar
        postId={post.id}
        initialCounts={post.reaction_counts}
        initialMyReaction={post.my_reaction}
      />
    </article>
  );
};
