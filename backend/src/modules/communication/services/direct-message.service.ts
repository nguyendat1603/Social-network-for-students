import { supabase } from '../../../database';
import { AppError } from '../../../common/errors/app.error';

const ALLOWED_DM_STATUSES = new Set(['ACTIVE', 'WARNED']);

export class DirectMessageService {
  /**
   * Computes deterministic pair key `min(userA, userB):max(userA, userB)`
   * to guarantee strictly 1 DIRECT conversation per student pair.
   */
  getPairKey(userA: string, userB: string): string {
    return [userA, userB].sort().join(':');
  }

  async getOrCreateDirectConversation(
    currentUserId: string,
    targetUserId: string,
    initialMessage?: string
  ) {
    if (currentUserId === targetUserId) {
      throw new AppError('Không thể tự nhắn tin cho chính mình', 400, 'SELF_MESSAGE_NOT_ALLOWED');
    }

    // Verify target user exists, is ACTIVE/WARNED, and is a Verified Student (SHARED_CONTRACTS §3)
    const { data: targetUser, error: targetErr } = await supabase
      .from('users')
      .select('id, status, is_verified_student')
      .eq('id', targetUserId)
      .maybeSingle();

    if (targetErr) {
      throw new AppError('Không thể kiểm tra người nhận tin nhắn', 500, 'DB_ERROR');
    }

    if (!targetUser) {
      throw new AppError('Không tìm thấy sinh viên nhận tin nhắn', 404, 'USER_NOT_FOUND');
    }

    if (
      !targetUser.is_verified_student ||
      (targetUser.status && !ALLOWED_DM_STATUSES.has(targetUser.status))
    ) {
      throw new AppError(
        'Người nhận hiện chưa được xác thực sinh viên hoặc không khả dụng để nhận tin nhắn.',
        403,
        'TARGET_USER_UNAVAILABLE'
      );
    }

    const pairKey = this.getPairKey(currentUserId, targetUserId);

    let { data: conversation } = await supabase
      .from('conversations')
      .select('*')
      .eq('type', 'DIRECT')
      .eq('direct_pair_key', pairKey)
      .maybeSingle();

    if (!conversation) {
      const { data: created, error: createError } = await supabase
        .from('conversations')
        .insert({
          type: 'DIRECT',
          direct_pair_key: pairKey,
          last_message_at: new Date().toISOString(),
        })
        .select('*')
        .single();

      if (createError) {
        // Handle concurrent DM creation race on unique direct_pair_key
        if (createError.code === '23505') {
          const { data: raced } = await supabase
            .from('conversations')
            .select('*')
            .eq('type', 'DIRECT')
            .eq('direct_pair_key', pairKey)
            .maybeSingle();
          conversation = raced;
        }
        if (!conversation) {
          throw new AppError(
            'Không thể khởi tạo cuộc trò chuyện 1-1',
            500,
            'CONVERSATION_CREATE_FAILED'
          );
        }
      } else {
        conversation = created;
      }

      await supabase.from('conversation_participants').upsert(
        [
          { conversation_id: conversation.id, user_id: currentUserId },
          { conversation_id: conversation.id, user_id: targetUserId },
        ],
        { onConflict: 'conversation_id,user_id' }
      );
    }

    if (initialMessage) {
      await supabase.from('messages').insert({
        conversation_id: conversation.id,
        sender_id: currentUserId,
        message_type: 'TEXT',
        content: initialMessage,
      });

      await supabase
        .from('conversations')
        .update({ last_message_at: new Date().toISOString() })
        .eq('id', conversation.id);
    }

    return conversation;
  }
}

export const directMessageService = new DirectMessageService();
