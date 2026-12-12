import { realtimeNotificationService } from '../../communication/services/realtime-notification.service';
import { moderationRpc } from '../moderation.rpc';
import {
  AdminUserItem,
  AdminUserListQuery,
  PaginationMeta,
  RestoreUserDTO,
  SanctionUserDTO,
} from '../moderation.types';
import { moderationUuidSchema } from '../moderation.validation';

async function sendAccountNotice(recipientId: string, title: string, body: string) {
  try {
    await realtimeNotificationService.dispatchNotification({
      recipientId,
      actorId: null,
      type: 'POST_REPLY',
      title,
      body,
      referenceUrl: '/profile',
    });
  } catch {
    console.warn('[administration] account sanction notification dispatch failed');
  }
}

interface SanctionRpcResult {
  user: Record<string, unknown>;
  action: Record<string, unknown>;
  auditLogId: string;
  recipient: string | null;
}

export class UserAdminService {
  async listUsers(
    actorId: string,
    query: AdminUserListQuery
  ): Promise<{ items: AdminUserItem[]; meta: PaginationMeta }> {
    return moderationRpc<{ items: AdminUserItem[]; meta: PaginationMeta }>('m5_list_users', {
      p_actor: actorId,
      p_filter: {
        q: query.q ?? null,
        status: query.status ?? null,
        role: query.role ?? null,
        verified: query.verified ?? null,
        page: query.page ?? 1,
        limit: query.limit ?? 20,
      },
    });
  }

  async sanctionUser(actorId: string, targetUserId: string, dto: SanctionUserDTO) {
    const validTarget = moderationUuidSchema.parse(targetUserId);
    const { recipient, ...result } = await moderationRpc<SanctionRpcResult>('m5_sanction_user', {
      p_actor: actorId,
      p_target: validTarget,
      p_action: dto.action,
      p_reason: dto.reason,
      p_duration_days: dto.action === 'TEMPORARY_BAN' ? dto.durationDays ?? null : null,
    });

    // Staff reasons belong in the audit log; free text can identify an anonymous reporter.
    if (recipient) {
      if (dto.action === 'WARN') {
        await sendAccountNotice(
          recipient,
          'Cảnh cáo tài khoản từ Ban quản trị',
          'Tài khoản của bạn đã nhận cảnh cáo từ Ban quản trị.'
        );
      } else if (dto.action === 'TEMPORARY_BAN') {
        await sendAccountNotice(
          recipient,
          `Tài khoản tạm bị đình chỉ ${dto.durationDays} ngày`,
          `Tài khoản bị đình chỉ tạm thời (${dto.durationDays} ngày).`
        );
      } else {
        await sendAccountNotice(
          recipient,
          'Tài khoản đã bị khóa vĩnh viễn',
          'Tài khoản bị khóa vĩnh viễn do vi phạm nghiêm trọng.'
        );
      }
    }

    return result;
  }

  async restoreUser(actorId: string, targetUserId: string, dto: RestoreUserDTO) {
    const validTarget = moderationUuidSchema.parse(targetUserId);
    const { recipient, ...result } = await moderationRpc<SanctionRpcResult>('m5_restore_user', {
      p_actor: actorId,
      p_target: validTarget,
      p_reason: dto.reason,
    });

    if (recipient) {
      await sendAccountNotice(
        recipient,
        'Tài khoản đã được khôi phục',
        'Tài khoản của bạn đã được Ban quản trị khôi phục trạng thái hoạt động. Vui lòng đăng nhập lại để tiếp tục sử dụng.'
      );
    }

    return result;
  }
}

export const userAdminService = new UserAdminService();
