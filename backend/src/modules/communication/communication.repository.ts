import { AppError } from '../../common/errors/app.error';
import { campusRpc } from '../../common/utils/campus-rpc.util';
import type { SendMessageDTO } from './communication.types';

const ISO_CURSOR = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
const UUID_CURSOR = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export class CommunicationRepository {
  listMyConversations(userId: string) {
    return campusRpc('campus_conversations', { p_actor: userId });
  }

  listMessages(conversationId: string, userId: string, cursor?: string, limit = 50) {
    // Legacy timestamp-only cursors remain accepted. New cursors retain the exact
    // PostgreSQL timestamp (microseconds) and ID to avoid dropping tied rows.
    const [before, id, extra] = cursor?.split('|') ?? [];
    if ((cursor && (!before || !ISO_CURSOR.test(before) || !Number.isFinite(Date.parse(before))
      || (id !== undefined && !UUID_CURSOR.test(id)) || extra !== undefined))
      || !Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new AppError('Phân trang không hợp lệ.', 400, 'VALIDATION_ERROR');
    }
    return campusRpc<{ items: unknown[]; meta: { limit: number; hasMore: boolean; nextCursor: string | null } }>(
      'campus_messages', {
        p_actor: userId, p_conversation: conversationId, p_before: before ?? null,
        p_before_id: id ?? null, p_limit: limit,
      },
    );
  }

  async createMessage(conversationId: string, senderId: string, dto: SendMessageDTO) {
    const data = await campusRpc<{ attachment_url: string | null; attachment_name: string | null }>(
      'campus_send_message', {
        p_actor: senderId, p_conversation: conversationId,
        p_input: { ...dto, content: dto.content?.trim() || dto.fileName || 'Đính kèm tệp' },
      },
    );
    return { ...data, file_url: data.attachment_url, file_name: data.attachment_name,
      file_size_bytes: dto.fileSizeBytes ?? null };
  }
}

export const communicationRepository = new CommunicationRepository();
