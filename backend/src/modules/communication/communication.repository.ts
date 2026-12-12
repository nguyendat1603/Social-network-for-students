import { supabase } from '../../database';
import { AppError } from '../../common/errors/app.error';
import {
  normalizeUserWithProfile,
  RawUserWithProfileRow,
} from '../../common/utils/profile.util';
import { SendMessageDTO } from './communication.types';

function toPublicChatUser(
  input: RawUserWithProfileRow | RawUserWithProfileRow[] | null | undefined
) {
  const normalized = normalizeUserWithProfile(input);
  if (!normalized) return null;
  return {
    id: normalized.id,
    full_name: normalized.full_name,
    avatar_url: normalized.avatar_url ?? null,
    ...(normalized.is_verified_student !== undefined
      ? { is_verified_student: normalized.is_verified_student }
      : {}),
  };
}

export class CommunicationRepository {
  async listMyConversations(userId: string) {
    const { data: participations, error: partError } = await supabase
      .from('conversation_participants')
      .select('conversation_id, last_read_at')
      .eq('user_id', userId);

    if (partError) {
      throw new AppError('Không thể tải danh sách cuộc trò chuyện.', 500, 'DB_ERROR');
    }

    const convIds = (participations || []).map((p) => p.conversation_id);
    if (convIds.length === 0) {
      return [];
    }

    const { data: conversations, error: convError } = await supabase
      .from('conversations')
      .select(
        `
        *,
        study_group:study_groups!conversations_study_group_id_fkey(id, name, course:courses(code, name)),
        participants:conversation_participants(
          user_id,
          last_read_at,
          user:users(
            id,
            is_verified_student,
            academic_profile:academic_profiles(full_name, avatar_url)
          )
        )
      `
      )
      .in('id', convIds)
      .order('last_message_at', { ascending: false });

    if (convError) {
      throw new AppError('Không thể tải danh sách cuộc trò chuyện.', 500, 'DB_ERROR');
    }

    const enriched = await Promise.all(
      (conversations || []).map(async (conv) => {
        const { data: latestMsg } = await supabase
          .from('messages')
          .select(
            `
            id,
            content,
            message_type,
            attachment_url,
            attachment_name,
            created_at,
            sender:users!messages_sender_id_fkey(
              id,
              academic_profile:academic_profiles(full_name, avatar_url)
            )
          `
          )
          .eq('conversation_id', conv.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        const normalizedParticipants = (conv.participants || []).map(
          (p: { user_id: string; last_read_at?: string | null; user?: any }) => ({
            ...p,
            user: toPublicChatUser(p.user),
          })
        );

        const normalizedStudyGroup = conv.study_group
          ? {
              ...conv.study_group,
              group_name: conv.study_group.name ?? conv.study_group.group_name,
            }
          : null;

        const normalizedLatestMsg = latestMsg
          ? {
              ...latestMsg,
              file_url: latestMsg.attachment_url ?? null,
              file_name: latestMsg.attachment_name ?? null,
              sender: toPublicChatUser(latestMsg.sender),
            }
          : null;

        return {
          ...conv,
          study_group: normalizedStudyGroup,
          participants: normalizedParticipants,
          latest_message: normalizedLatestMsg,
        };
      })
    );

    return enriched;
  }

  async assertParticipant(conversationId: string, userId: string) {
    const [{ data: participant }, { data: conv }] = await Promise.all([
      supabase
        .from('conversation_participants')
        .select('conversation_id, user_id')
        .eq('conversation_id', conversationId)
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('conversations')
        .select('id, type, study_group_id')
        .eq('id', conversationId)
        .maybeSingle(),
    ]);

    if (!conv || !participant) {
      throw new AppError(
        'Bạn không phải thành viên của cuộc hội thoại này',
        403,
        'FORBIDDEN_CONVERSATION'
      );
    }

    // Belt-and-suspenders: for PROJECT_GROUP chat, verify active group membership
    if (conv.type === 'PROJECT_GROUP' && conv.study_group_id) {
      const { data: membership } = await supabase
        .from('group_members')
        .select('user_id')
        .eq('group_id', conv.study_group_id)
        .eq('user_id', userId)
        .maybeSingle();

      if (!membership) {
        throw new AppError(
          'Bạn không còn là thành viên của nhóm đồ án này.',
          403,
          'FORBIDDEN_CONVERSATION'
        );
      }
    }
  }

  /**
   * Lists the latest `limit` messages (or `limit` messages strictly older than `cursor`),
   * queried DESC with `limit + 1` to compute `hasMore` and `nextCursor`, then reversed to
   * chronological ASC order for rendering. Fixes the legacy ASC+limit(50) history cutoff bug.
   */
  async listMessages(
    conversationId: string,
    userId: string,
    cursor?: string,
    limitInput = 50
  ) {
    await this.assertParticipant(conversationId, userId);

    const limit = Math.min(50, Math.max(1, Math.floor(Number(limitInput || 50)) || 50));

    let query = supabase
      .from('messages')
      .select(
        `
        *,
        sender:users!messages_sender_id_fkey(
          id,
          is_verified_student,
          academic_profile:academic_profiles(full_name, avatar_url)
        )
      `
      )
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .limit(limit + 1);

    if (cursor) {
      const parsedCursor = new Date(cursor);
      if (Number.isNaN(parsedCursor.getTime())) {
        throw new AppError('Con trỏ phân trang tin nhắn (cursor) không hợp lệ.', 400, 'VALIDATION_ERROR');
      }
      query = query.lt('created_at', parsedCursor.toISOString());
    }

    const { data, error } = await query;
    if (error) {
      throw new AppError('Không thể tải lịch sử tin nhắn.', 500, 'DB_ERROR');
    }

    const rawDesc = data || [];
    const hasMore = rawDesc.length > limit;
    const pageDesc = hasMore ? rawDesc.slice(0, limit) : rawDesc;
    const nextCursor =
      hasMore && pageDesc.length > 0
        ? pageDesc[pageDesc.length - 1].created_at
        : null;

    // Reverse to chronological ASC order for display
    const items = pageDesc.reverse().map((m) => ({
      ...m,
      file_url: m.attachment_url ?? m.file_url ?? null,
      file_name: m.attachment_name ?? m.file_name ?? null,
      sender: toPublicChatUser(m.sender),
    }));

    if (!cursor) {
      await supabase
        .from('conversation_participants')
        .update({ last_read_at: new Date().toISOString() })
        .eq('conversation_id', conversationId)
        .eq('user_id', userId);
    }

    return {
      items,
      meta: {
        limit,
        hasMore,
        nextCursor,
      },
    };
  }

  async createMessage(conversationId: string, senderId: string, dto: SendMessageDTO) {
    await this.assertParticipant(conversationId, senderId);

    const contentText =
      dto.content && dto.content.trim().length > 0
        ? dto.content.trim()
        : dto.fileName || 'Đính kèm tệp';

    const { data, error } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        sender_id: senderId,
        message_type: dto.fileUrl ? 'FILE' : dto.messageType || 'TEXT',
        content: contentText,
        attachment_url: dto.fileUrl || null,
        attachment_name: dto.fileName || null,
      })
      .select(
        `
        *,
        sender:users!messages_sender_id_fkey(
          id,
          is_verified_student,
          academic_profile:academic_profiles(full_name, avatar_url)
        )
      `
      )
      .single();

    if (error || !data) {
      throw new AppError('Không thể gửi tin nhắn', 500, 'MESSAGE_SEND_FAILED');
    }

    await supabase
      .from('conversations')
      .update({ last_message_at: new Date().toISOString() })
      .eq('id', conversationId);

    return {
      ...data,
      file_url: data.attachment_url ?? dto.fileUrl ?? null,
      file_name: data.attachment_name ?? dto.fileName ?? null,
      file_size_bytes: dto.fileSizeBytes ?? null,
      sender: toPublicChatUser(data.sender),
    };
  }
}

export const communicationRepository = new CommunicationRepository();
