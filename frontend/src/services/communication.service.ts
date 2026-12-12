import { apiRequest, apiRequestWithMeta } from './api.client';
import {
  ChatMessageItem,
  ConversationItem,
  MessagePaginationMeta,
  MessageType,
  NotificationItem,
} from '../types/communication.types';

export const NOTIFICATIONS_READ_EVENT = 'mxh-hssv:notifications-read';

export const communicationService = {
  listConversations() {
    return apiRequest<ConversationItem[]>('/communication/conversations');
  },

  startDirectConversation(payload: {
    targetUserId: string;
    initialMessage?: string;
  }) {
    return apiRequest<ConversationItem>('/communication/conversations/direct', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listMessages(conversationId: string, cursor?: string) {
    const queryStr = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    return apiRequest<ChatMessageItem[]>(
      `/communication/conversations/${conversationId}/messages${queryStr}`
    );
  },

  async listMessagesWithMeta(conversationId: string, cursor?: string, limit?: number): Promise<{
    items: ChatMessageItem[];
    meta: MessagePaginationMeta;
  }> {
    const query = new URLSearchParams();
    if (cursor) query.set('cursor', cursor);
    if (limit) query.set('limit', String(limit));
    const qs = query.toString();
    const res = await apiRequestWithMeta<ChatMessageItem[]>(
      `/communication/conversations/${conversationId}/messages${qs ? `?${qs}` : ''}`
    );
    const rawMeta = res.meta as Partial<MessagePaginationMeta> | null;
    return {
      items: res.data || [],
      meta: {
        limit: Number(rawMeta?.limit || limit || 50),
        hasMore: Boolean(rawMeta?.hasMore),
        nextCursor: typeof rawMeta?.nextCursor === 'string' ? rawMeta.nextCursor : null,
      },
    };
  },

  sendMessage(
    conversationId: string,
    payload: {
      messageType?: MessageType;
      content?: string;
      fileUrl?: string;
      fileName?: string;
      fileSizeBytes?: number;
    }
  ) {
    return apiRequest<ChatMessageItem>(
      `/communication/conversations/${conversationId}/messages`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  listNotifications() {
    return apiRequest<{ items: NotificationItem[]; unreadCount: number }>(
      '/communication/notifications'
    );
  },

  async markNotificationsRead(notificationId?: string) {
    const result = await apiRequest<{ updated: boolean }>('/communication/notifications/read', {
      method: 'PATCH',
      body: JSON.stringify(notificationId ? { notificationId } : {}),
    });
    if (result.updated) window.dispatchEvent(new Event(NOTIFICATIONS_READ_EVENT));
    return result;
  },
};
