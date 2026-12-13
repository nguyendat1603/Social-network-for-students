import React, { useEffect, useRef, useState } from 'react';
import { POST_REACTION_EMOJIS, PostReactionEmoji } from '../../../types/feed.types';
import { feedService } from '../../../services/feed.service';
import { useAuth } from '../../../hooks/useAuth';
import { isDemoMode } from '../../../demo/demo.store';

interface PostReactionBarProps {
  postId: string;
  initialCounts?: Record<string, number>;
  initialMyReaction?: string | null;
}

export const PostReactionBar: React.FC<PostReactionBarProps> = ({
  postId,
  initialCounts,
  initialMyReaction = null,
}) => {
  const { user } = useAuth();
  const [counts, setCounts] = useState<Record<string, number>>(initialCounts || {});
  const [myReaction, setMyReaction] = useState<string | null>(initialMyReaction);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCounts(initialCounts || {});
  }, [initialCounts]);

  useEffect(() => {
    setMyReaction(initialMyReaction ?? null);
  }, [initialMyReaction]);

  useEffect(() => {
    if (!pickerOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickerOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [pickerOpen]);

  const disabled = !user?.isVerifiedStudent || isDemoMode() || pending;

  const activeReactions = POST_REACTION_EMOJIS.filter((emoji) => (counts[emoji] || 0) > 0);

  const handleToggle = async (emoji: PostReactionEmoji) => {
    if (disabled) return;
    setPending(true);
    setError('');
    setPickerOpen(false);
    try {
      const res = await feedService.togglePostReaction(postId, emoji);
      setCounts(res.reactionCounts || {});
      setMyReaction(res.myReaction ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thả cảm xúc.');
    } finally {
      setPending(false);
    }
  };

  return (
    <div
      ref={wrapperRef}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        flexWrap: 'wrap',
        position: 'relative',
        marginTop: 8,
      }}
    >
      {activeReactions.map((emoji) => {
        const isMine = myReaction === emoji;
        return (
          <button
            key={emoji}
            type="button"
            disabled={disabled}
            aria-pressed={isMine}
            aria-label={`Cảm xúc ${emoji} (${counts[emoji]})`}
            onClick={() => void handleToggle(emoji)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              minHeight: 28,
              padding: '2px 9px',
              borderRadius: 9999,
              border: isMine ? '1px solid var(--brand-primary)' : '1px solid var(--border-color)',
              background: isMine ? 'var(--color-sand-wash)' : 'var(--bg-secondary)',
              color: isMine ? 'var(--brand-primary)' : 'var(--text-primary)',
              fontSize: 13,
              fontWeight: isMine ? 600 : 500,
              cursor: disabled ? 'default' : 'pointer',
            }}
          >
            <span>{emoji}</span>
            <span>{counts[emoji]}</span>
          </button>
        );
      })}

      <div style={{ position: 'relative', display: 'inline-flex' }}>
        <button
          type="button"
          disabled={disabled}
          aria-label="Thả cảm xúc cho bài viết"
          aria-expanded={pickerOpen}
          title={
            isDemoMode()
              ? 'Đăng nhập thật để thả cảm xúc'
              : !user?.isVerifiedStudent
              ? 'Xác minh sinh viên để thả cảm xúc'
              : 'Thả cảm xúc'
          }
          onClick={() => setPickerOpen((prev) => !prev)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            minHeight: 28,
            padding: '2px 9px',
            borderRadius: 9999,
            border: '1px dashed var(--border-color)',
            background: pickerOpen ? 'var(--bg-secondary)' : 'transparent',
            color: 'var(--text-secondary)',
            fontSize: 12,
            cursor: disabled ? 'not-allowed' : 'pointer',
            opacity: disabled ? 0.55 : 1,
          }}
        >
          <span>😊</span>
          <span>+</span>
        </button>

        {pickerOpen && !disabled && (
          <div
            role="menu"
            aria-label="Chọn cảm xúc cho bài viết"
            style={{
              position: 'absolute',
              bottom: 'calc(100% + 6px)',
              left: 0,
              zIndex: 50,
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              padding: '5px 8px',
              background: '#ffffff',
              border: '1px solid var(--border-color)',
              borderRadius: 9999,
              boxShadow: '0 8px 20px rgba(15, 23, 42, 0.14)',
            }}
          >
            {POST_REACTION_EMOJIS.map((emoji) => {
              const isMine = myReaction === emoji;
              return (
                <button
                  key={emoji}
                  type="button"
                  role="menuitem"
                  aria-label={`Thả ${emoji}`}
                  onClick={() => void handleToggle(emoji)}
                  style={{
                    width: 32,
                    height: 32,
                    minHeight: 32,
                    padding: 0,
                    borderRadius: '50%',
                    border: isMine ? '1px solid var(--brand-primary)' : 'none',
                    background: isMine ? 'var(--color-sand-wash)' : 'transparent',
                    fontSize: 17,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {emoji}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {error && (
        <span role="alert" style={{ fontSize: 12, color: 'var(--danger)' }}>
          {error}
        </span>
      )}
    </div>
  );
};
