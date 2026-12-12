import { supabase } from '../../../database';
import { campusRpc } from '../../../common/utils/campus-rpc.util';
import { UUID_INPUT } from '../../../common/utils/request-input.util';
import type { DispatchNotificationPayload } from '../communication.types';
import { sanitizeInternalReferenceUrl } from '../communication.validation';

export class RealtimeNotificationService {
  async dispatchNotification(payload: DispatchNotificationPayload) {
    if (!UUID_INPUT.test(payload.recipientId) || (payload.actorId && !UUID_INPUT.test(payload.actorId))
      || payload.actorId?.toLowerCase() === payload.recipientId.toLowerCase()) return null;
    try {
      const { data, error } = await supabase.from('notifications').insert({
        recipient_id: payload.recipientId,
        actor_id: payload.actorId ?? null,
        type: payload.type,
        title: payload.title,
        body: payload.body,
        reference_url: sanitizeInternalReferenceUrl(payload.referenceUrl),
        actor_is_public: payload.type === 'POST_REPLY' && Boolean(payload.actorId),
        is_read: false,
      }).select('id,recipient_id,actor_id,type,title,body,reference_url,is_read,created_at').single();
      if (!error && data) return data;
    } catch {
      // This provider is called after commit. Don't turn a persistence failure
      // into a failed business action or a delivery claim.
    }
    console.error('[communication] Notification persistence failed.');
    return null;
  }

  async listNotifications(userId: string, limit = 30, page = 1, unread = false) {
    const result = await campusRpc<{ items: { reference_url: string | null }[]; unreadCount: number; total: number }>(
      'campus_notifications', { p_actor: userId, p_limit: limit, p_page: page, p_unread: unread },
    );
    return { ...result, items: result.items.map(item => ({
      ...item, reference_url: sanitizeInternalReferenceUrl(item.reference_url),
    })), page, limit };
  }

  markAsRead(userId: string, notificationId?: string) {
    return campusRpc<{ updated: boolean }>('campus_notifications_read', { p_actor: userId, p_id: notificationId ?? null });
  }
}

export const realtimeNotificationService = new RealtimeNotificationService();
