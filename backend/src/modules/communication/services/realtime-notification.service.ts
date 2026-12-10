import { supabase } from '../../../database';
import { AppError } from '../../../common/errors/app.error';
import {
  normalizeUserWithProfile,
  RawUserWithProfileRow,
} from '../../../common/utils/profile.util';
import { DispatchNotificationPayload } from '../communication.types';
import { sanitizeInternalReferenceUrl } from '../communication.validation';

const POST_URL_RE = /^\/feed\/posts\/([0-9a-f-]{36})/i;

function toPublicNotificationActor(
  input: RawUserWithProfileRow | RawUserWithProfileRow[] | null | undefined
) {
  const normalized = normalizeUserWithProfile(input);
  if (!normalized) return null;
  return {
    id: normalized.id,
    full_name: normalized.full_name,
    avatar_url: normalized.avatar_url ?? null,
  };
}

function extractPostIdFromNotification(item: {
  reference_type?: string | null;
  reference_id?: string | null;
  reference_url?: string | null;
}): string | null {
  if (
    item.reference_type === 'POST' &&
    typeof item.reference_id === 'string' &&
    item.reference_id.trim()
  ) {
    return item.reference_id.trim();
  }
  if (typeof item.reference_url === 'string') {
    const match = POST_URL_RE.exec(item.reference_url.trim());
    if (match) return match[1];
  }
  return null;
}

export class RealtimeNotificationService {
  /**
   * Persists a notification in `public.notifications` (REST polling contract).
   * Preserves `actorId: null` without inferring identity, strips unsafe reference URLs,
   * and never leaks secrets or crashes primary business operations on dispatch error.
   */
  async dispatchNotification(payload: DispatchNotificationPayload) {
    if (!payload.recipientId) {
      return null;
    }
    if (payload.actorId && payload.actorId === payload.recipientId) {
      return null;
    }

    const safeRefUrl = sanitizeInternalReferenceUrl(payload.referenceUrl);

    const { data, error } = await supabase
      .from('notifications')
      .insert({
        recipient_id: payload.recipientId,
        actor_id: payload.actorId ?? null,
        type: payload.type,
        title: payload.title,
        body: payload.body,
        reference_url: safeRefUrl,
        is_read: false,
      })
      .select(
        `
        *,
        actor:users!notifications_actor_id_fkey(
          id,
          academic_profile:academic_profiles(full_name, avatar_url)
        )
      `
      )
      .single();

    if (error) {
      console.error('Failed to dispatch notification:', error.message);
      return null;
    }

    return {
      ...data,
      actor: data.actor_id ? toPublicNotificationActor(data.actor) : null,
    };
  }

  /**
   * Redacts `actor_id` and `actor` on legacy `ANSWER_ACCEPTED` rows referencing an anonymous question
   * (fail-closed if the post cannot be determined or lookup errors). Does NOT mutate historical DB rows.
   */
  async redactLegacyAnonymousAcceptedNotifications<
    T extends {
      type: string;
      actor_id?: string | null;
      actor?: unknown;
      reference_type?: string | null;
      reference_id?: string | null;
      reference_url?: string | null;
    }
  >(items: T[]): Promise<T[]> {
    const candidates = items.filter(
      (item) => item.type === 'ANSWER_ACCEPTED' && item.actor_id
    );
    if (candidates.length === 0) return items;

    const postIds = Array.from(
      new Set(
        candidates
          .map((item) => extractPostIdFromNotification(item))
          .filter((id): id is string => Boolean(id))
      )
    );

    const postAnonymityMap = new Map<string, boolean>();
    let lookupFailed = false;

    if (postIds.length > 0) {
      try {
        const { data: posts, error } = await supabase
          .from('posts')
          .select('id, is_anonymous')
          .in('id', postIds);

        if (error) {
          lookupFailed = true;
        } else {
          for (const p of posts || []) {
            postAnonymityMap.set(p.id, Boolean(p.is_anonymous));
          }
        }
      } catch {
        lookupFailed = true;
      }
    }

    return items.map((item) => {
      if (item.type !== 'ANSWER_ACCEPTED' || !item.actor_id) {
        return item;
      }
      const postId = extractPostIdFromNotification(item);
      // Fail closed: redact if lookup failed, postId unknown, post not found, or post is_anonymous
      const shouldRedact =
        lookupFailed ||
        !postId ||
        !postAnonymityMap.has(postId) ||
        postAnonymityMap.get(postId) === true;

      if (shouldRedact) {
        return {
          ...item,
          actor_id: null,
          actor: null,
        };
      }
      return item;
    });
  }

  async listNotifications(userId: string, limitInput = 30, pageInput = 1) {
    const limit = Math.min(50, Math.max(1, Math.floor(Number(limitInput || 30)) || 30));
    const page = Math.max(1, Math.floor(Number(pageInput || 1)) || 1);
    const offset = (page - 1) * limit;

    const [listRes, unreadRes] = await Promise.all([
      supabase
        .from('notifications')
        .select(
          `
          *,
          actor:users!notifications_actor_id_fkey(
            id,
            academic_profile:academic_profiles(full_name, avatar_url)
          )
        `,
          { count: 'exact' }
        )
        .eq('recipient_id', userId)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1),
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('recipient_id', userId)
        .eq('is_read', false),
    ]);

    if (listRes.error) {
      throw new AppError('Không thể tải danh sách thông báo.', 500, 'DB_ERROR');
    }

    const normalizedItems = (listRes.data || []).map((n) => ({
      ...n,
      reference_url: sanitizeInternalReferenceUrl(n.reference_url),
      actor: n.actor_id ? toPublicNotificationActor(n.actor) : null,
    }));

    const items = await this.redactLegacyAnonymousAcceptedNotifications(
      normalizedItems
    );

    const fallbackUnread = items.filter((n) => !n.is_read).length;
    const unreadCount =
      typeof unreadRes.count === 'number' ? unreadRes.count : fallbackUnread;

    return {
      items,
      unreadCount,
      total: typeof listRes.count === 'number' ? listRes.count : items.length,
      page,
      limit,
    };
  }

  async markAsRead(userId: string, notificationId?: string) {
    if (notificationId) {
      const { data, error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('recipient_id', userId)
        .eq('id', notificationId)
        .select('id')
        .maybeSingle();

      if (error) {
        throw new AppError('Không thể đánh dấu thông báo đã đọc.', 500, 'DB_ERROR');
      }

      if (!data) {
        return { updated: false };
      }

      return { updated: true };
    }

    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('recipient_id', userId)
      .eq('is_read', false);

    if (error) {
      throw new AppError('Không thể đánh dấu tất cả thông báo đã đọc.', 500, 'DB_ERROR');
    }

    return { updated: true };
  }
}

export const realtimeNotificationService = new RealtimeNotificationService();
