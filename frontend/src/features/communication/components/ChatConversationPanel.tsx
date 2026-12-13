import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChatMessageItem,
  ConversationItem,
} from '../../../types/communication.types';
import { EmojiPickerButton } from '../../../components/common/EmojiPickerButton';
import { ChatFileAttachment } from './ChatFileAttachment';

interface ChatConversationPanelProps {
  conversation: ConversationItem | null;
  messages: ChatMessageItem[];
  currentUserId?: string;
  hasMoreOlder?: boolean;
  loadingOlder?: boolean;
  onLoadOlder?: () => Promise<void>;
  onRefresh?: () => Promise<void>;
  onSendMessage: (payload: {
    content?: string;
    fileUrl?: string;
    fileName?: string;
  }) => Promise<void>;
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const ChatConversationPanel: React.FC<ChatConversationPanelProps> = ({
  conversation,
  messages,
  currentUserId,
  hasMoreOlder = false,
  loadingOlder = false,
  onLoadOlder,
  onRefresh,
  onSendMessage,
}) => {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  if (!conversation) {
    return (
      <div
        style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
          borderRadius: 9,
          padding: 40,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-muted)',
          minHeight: 480,
        }}
      >
        Chọn một cuộc trò chuyện bên trái để bắt đầu trao đổi học tập hoặc đồ án.
      </div>
    );
  }

  const peer =
    conversation.type === 'DIRECT'
      ? conversation.participants.find((p) => p.user_id !== currentUserId)?.user
      : null;

  const headerTitle =
    conversation.type === 'DIRECT'
      ? peer?.full_name || 'Trò chuyện 1-1'
      : conversation.title ||
        conversation.study_group?.group_name ||
        'Phòng Chat Nhóm';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setError('');
    setSending(true);
    try {
      await onSendMessage({ content: text.trim() });
      setText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi tin nhắn. Nội dung của bạn vẫn được giữ lại.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-color)',
        borderRadius: 9,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 520,
        maxHeight: '75vh',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '14px 18px',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div>
          <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--color-charcoal-ink)' }}>
            {headerTitle}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {conversation.type === 'DIRECT'
              ? 'Tin nhắn trực tiếp 1-1'
              : `${conversation.participants.length} thành viên trong nhóm`}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {onRefresh && (
            <button
              type="button"
              disabled={refreshing}
              onClick={async () => {
                setRefreshing(true);
                try {
                  await onRefresh();
                } finally {
                  setRefreshing(false);
                }
              }}
              style={{
                padding: '6px 10px',
                borderRadius: 9,
                border: '1px solid var(--border-color)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-secondary)',
                fontSize: 12,
                cursor: refreshing ? 'wait' : 'pointer',
              }}
            >
              {refreshing ? 'Đang tải...' : '↻ Làm mới'}
            </button>
          )}
          {conversation.study_group_id && (
            <Link
              to={`/study-groups/${conversation.study_group_id}/workspace`}
              style={{
                padding: '6px 12px',
                borderRadius: 9,
                background: 'var(--color-highlight-yellow)',
                color: 'var(--color-charcoal-ink)',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              🛠️ Mở Group Workspace →
            </Link>
          )}
        </div>
      </div>

      {/* Messages */}
      <div
        style={{
          flex: 1,
          padding: 18,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        {hasMoreOlder && onLoadOlder && (
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 4 }}>
            <button
              type="button"
              disabled={loadingOlder}
              onClick={() => void onLoadOlder()}
              style={{
                padding: '6px 14px',
                borderRadius: 999,
                border: '1px solid var(--border-color)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-secondary)',
                fontSize: 12,
                fontWeight: 600,
                cursor: loadingOlder ? 'wait' : 'pointer',
              }}
            >
              {loadingOlder ? 'Đang tải tin nhắn cũ...' : '↑ Tải tin nhắn cũ hơn'}
            </button>
          </div>
        )}
        {messages.map((msg) => {
          const isMine = msg.sender_id === currentUserId;
          if (msg.message_type === 'SYSTEM') {
            return (
              <div
                key={msg.id}
                style={{
                  alignSelf: 'center',
                  fontSize: 11,
                  padding: '4px 12px',
                  borderRadius: 999,
                  background: 'var(--color-fog-mist)',
                  color: 'var(--text-secondary)',
                }}
              >
                {msg.content}
              </div>
            );
          }

          return (
            <div
              key={msg.id}
              style={{
                alignSelf: isMine ? 'flex-end' : 'flex-start',
                maxWidth: '72%',
                padding: '10px 14px',
                borderRadius: 9,
                background: isMine
                  ? 'var(--brand-primary)'
                  : 'var(--bg-elevated)',
                border: isMine ? 'none' : '1px solid var(--border-color)',
                color: isMine ? '#fff' : 'var(--text-primary)',
              }}
            >
              {!isMine && (
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: 'var(--color-charcoal-ink)',
                    marginBottom: 4,
                  }}
                >
                  {msg.sender?.full_name || 'Sinh viên'}
                </div>
              )}
              {msg.content && <div style={{ fontSize: 13 }}>{msg.content}</div>}
              {msg.file_url && isSafeHttpUrl(msg.file_url) && (
                <a
                  href={msg.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-block',
                    marginTop: 6,
                    padding: '5px 10px',
                    borderRadius: 9,
                    background: isMine ? 'rgba(255, 255, 255, 0.18)' : 'var(--bg-secondary)',
                    color: isMine ? '#ffffff' : 'var(--brand-primary)',
                    border: isMine ? '1px solid rgba(255, 255, 255, 0.35)' : '1px solid var(--border-color)',
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  📎 {msg.file_name || 'Mở tệp đính kèm'} ↗
                </a>
              )}
              <div
                style={{
                  fontSize: 10,
                  opacity: 0.7,
                  marginTop: 4,
                  textAlign: 'right',
                }}
              >
                {new Date(msg.created_at).toLocaleTimeString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </div>
            </div>
          );
        })}
      </div>

      {error && <p role="alert" className="campus-error">{error}</p>}
      {/* Composer */}
      <div
        style={{
          padding: 14,
          borderTop: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <ChatFileAttachment
          onAttachFile={async ({ fileName, fileUrl }) => {
            await onSendMessage({
              fileName,
              fileUrl,
              content: `Đã chia sẻ tài liệu: ${fileName}`,
            });
          }}
        />
        <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <EmojiPickerButton
            label="Chèn emoji vào tin nhắn"
            disabled={sending}
            onSelect={(emoji) => setText((prev) => `${prev}${emoji}`)}
          />
          <input
            aria-label="Nội dung tin nhắn"
            placeholder="Nhập tin nhắn trao đổi bài tập / đồ án..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            style={{
              flex: 1,
              padding: '10px 14px',
              borderRadius: 9,
              background: '#ffffff',
              border: '1px solid var(--border-color)',
              color: 'var(--color-charcoal-ink)',
              fontSize: 13,
            }}
          />
          <button
            type="submit"
            disabled={sending}
            style={{
              padding: '10px 18px',
              borderRadius: 9,
              background: 'var(--brand-primary)',
              border: 'none',
              color: '#fff',
              fontWeight: 700,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            Gửi
          </button>
        </form>
      </div>
    </div>
  );
};
