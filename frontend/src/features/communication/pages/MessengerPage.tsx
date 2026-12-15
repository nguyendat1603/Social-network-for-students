import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MainLayout } from '../../../components/layout/MainLayout';
import { useAuth } from '../../../hooks/useAuth';
import { communicationService } from '../../../services/communication.service';
import {
  ChatMessageItem,
  ConversationItem,
} from '../../../types/communication.types';
import { DirectMessageList } from '../components/DirectMessageList';
import { ProjectGroupChatList } from '../components/ProjectGroupChatList';
import { ChatConversationPanel } from '../components/ChatConversationPanel';

export const MessengerPage: React.FC = () => {
  const [statusError, setStatusError] = useState('');
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedConvId = searchParams.get('convId');

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const selected = useRef(selectedConvId);
  selected.current = selectedConvId;
  const mounted = useRef(false);
  const conversationVersion = useRef(0);
  const selectConversation = (id: string) => {
    selected.current = id;
    messageVersion.current++;
    setSearchParams({ convId: id }, { replace: true });
  };
  const messageVersion = useRef(0);
  const [messageState, setMessageState] = useState<{
    id: string;
    items: ChatMessageItem[];
    hasMore: boolean;
    nextCursor: string | null;
  } | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const messages = messageState?.id === selectedConvId ? messageState.items : [];
  const hasMoreOlder = messageState?.id === selectedConvId ? messageState.hasMore : false;
  const nextCursor = messageState?.id === selectedConvId ? messageState.nextCursor : null;

  const loadConversations = async (silent = false) => {
    const version = ++conversationVersion.current;
    try {
      const list = await communicationService.listConversations();
      if (!mounted.current || version !== conversationVersion.current) return;
      setConversations(list);
      if (!selected.current && list.length > 0) {
        selectConversation(list[0].id);
      }
    } catch (err) {
      if (!silent && mounted.current && version === conversationVersion.current) {
        setStatusError(err instanceof Error ? err.message : 'Không thể tải dữ liệu. Vui lòng thử lại.');
      }
    }
  };

  const loadMessages = async (convId: string, options?: { silent?: boolean; mergeTail?: boolean }) => {
    if (!mounted.current || selected.current !== convId) return;
    const version = ++messageVersion.current;
    try {
      const { items, meta } = await communicationService.listMessagesWithMeta(convId);
      if (mounted.current && selected.current === convId && version === messageVersion.current) {
        setMessageState((prev) => {
          if (options?.mergeTail && prev && prev.id === convId && prev.items.length > items.length) {
            const existingIds = new Set(prev.items.map((m) => m.id));
            const appended = items.filter((m) => !existingIds.has(m.id));
            return {
              ...prev,
              items: appended.length > 0 ? [...prev.items, ...appended] : prev.items,
            };
          }
          return {
            id: convId,
            items,
            hasMore: meta.hasMore,
            nextCursor: meta.nextCursor,
          };
        });
        if (!options?.silent) setStatusError('');
      }
    } catch (err) {
      if (!options?.silent && mounted.current && selected.current === convId && version === messageVersion.current) {
        setStatusError(err instanceof Error ? err.message : 'Không thể tải dữ liệu. Vui lòng thử lại.');
      }
    }
  };

  const loadOlderMessages = async () => {
    if (!selectedConvId || !nextCursor || loadingOlder) return;
    const convId = selectedConvId;
    const version = messageVersion.current;
    setLoadingOlder(true);
    try {
      const { items: olderItems, meta } = await communicationService.listMessagesWithMeta(convId, nextCursor);
      if (!mounted.current || selected.current !== convId || version !== messageVersion.current) return;
      setMessageState((prev) => {
        if (!prev || prev.id !== convId) return prev;
        const existingIds = new Set(prev.items.map((m) => m.id));
        const uniqueOlder = olderItems.filter((m) => !existingIds.has(m.id));
        return {
          id: convId,
          items: [...uniqueOlder, ...prev.items],
          hasMore: meta.hasMore,
          nextCursor: meta.nextCursor,
        };
      });
    } catch (err) {
      if (mounted.current && selected.current === convId) {
        setStatusError(err instanceof Error ? err.message : 'Không thể tải tin nhắn cũ hơn.');
      }
    } finally {
      if (mounted.current) setLoadingOlder(false);
    }
  };

  useEffect(() => {
    mounted.current = true;
    loadConversations();
    return () => { mounted.current = false; conversationVersion.current++; messageVersion.current++; };
  }, []);

  useEffect(() => {
    setMessageState(null);
    setStatusError('');
    if (selectedConvId) {
      loadMessages(selectedConvId);
    }
    return () => { messageVersion.current++; };
  }, [selectedConvId]);

  useEffect(() => {
    if (!selectedConvId) return;
    const timer = window.setInterval(() => {
      if (document.hidden || selected.current !== selectedConvId) return;
      void loadMessages(selectedConvId, { silent: true, mergeTail: true });
      void loadConversations(true);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [selectedConvId]);

  const activeConversation =
    conversations.find((c) => c.id === selectedConvId) || null;

  return (
    <MainLayout pageClassName="campus-page campus-communication">
      {statusError && <p role="alert" className="campus-error">{statusError}</p>}
      <header className="campus-page-heading"><h1>Tin nhắn</h1></header>
      <div className="campus-messenger-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: '320px 1fr',
          gap: 18,
          alignItems: 'start',
        }}
      >
        {/* Left Sidebar: Group Chats & Direct Messages */}
        <div
          style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: 9,
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            minWidth: 0,
            overflow: 'hidden',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <h4 style={{ margin: '0 0 8px', fontSize: 14, color: 'var(--text-primary)' }}>
              🛠️ Phòng Chat Nhóm Đồ án
            </h4>
            <ProjectGroupChatList
              conversations={conversations}
              selectedId={selectedConvId}
              onSelect={selectConversation}
            />
          </div>

          <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 14, minWidth: 0 }}>
            <h4 style={{ margin: '0 0 8px', fontSize: 14, color: 'var(--text-primary)' }}>
              💬 Tin nhắn Trực tiếp (1-1)
            </h4>
            <DirectMessageList
              conversations={conversations}
              currentUserId={user?.userId}
              selectedId={selectedConvId}
              onSelect={selectConversation}
            />
          </div>
        </div>

        {/* Right Panel: Active Conversation */}
        <ChatConversationPanel
          key={selectedConvId}
          conversation={activeConversation}
          messages={messages}
          currentUserId={user?.userId}
          hasMoreOlder={hasMoreOlder}
          loadingOlder={loadingOlder}
          onLoadOlder={loadOlderMessages}
          onRefresh={async () => {
            if (!selectedConvId) return;
            await loadMessages(selectedConvId);
            await loadConversations();
          }}
          onSendMessage={async (payload) => {
            if (!selectedConvId) return;
            await communicationService.sendMessage(selectedConvId, payload);
            await loadMessages(selectedConvId);
            await loadConversations();
          }}
        />
      </div>
    </MainLayout>
  );
};
