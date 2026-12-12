import { AppError } from '../../../common/errors/app.error';
import {
  ACTIVE_REPORT_TARGET_TYPES,
  MODERATION_THRESHOLDS,
  SANCTION_DURATIONS_DAYS,
  SanctionDurationDays,
  isRetiredContentTarget,
} from '../../../common/constants/moderation-thresholds.constant';
import { realtimeNotificationService } from '../../communication/services/realtime-notification.service';
import { communityRpc } from '../../feed/feed.repository';
import { moderationRpc } from '../moderation.rpc';
import {
  AdminAuditLogItem,
  AuditLogsQuery,
  DirectContentModerationDTO,
  ExecuteModerationActionDTO,
  ModerationActionItem,
  ModerationQueueItem,
  ModerationQueueQuery,
  PaginationMeta,
  ResolveReportDTO,
  SubmitReportDTO,
  TraceAnonymousAuthorDTO,
  TracedAnonymousAuthorResponse,
} from '../moderation.types';
import { moderationUuidSchema } from '../moderation.validation';
import { userAdminService } from './user-admin.service';

const isActiveAcademicTarget = (type: string) =>
  ACTIVE_REPORT_TARGET_TYPES.includes(type as (typeof ACTIVE_REPORT_TARGET_TYPES)[number]);

type ModerationRpcResult = {
  resolvedCount: number;
  actionTaken: string;
  action: Record<string, unknown> | null;
  recipient: string | null;
  karmaDelta: number;
};

async function sendModerationNotice(
  recipientId: string,
  actorId: string | null,
  title: string,
  body: string
) {
  try {
    await realtimeNotificationService.dispatchNotification({
      recipientId,
      actorId,
      title,
      body,
      type: 'POST_REPLY',
      referenceUrl: '/profile',
    });
  } catch {
    console.warn('[administration] moderation notification dispatch failed');
  }
}

function resolveDurationDays(dto: ExecuteModerationActionDTO): SanctionDurationDays {
  if (dto.durationDays && SANCTION_DURATIONS_DAYS.includes(dto.durationDays)) {
    return dto.durationDays;
  }
  if (dto.expiresAt) {
    const ms = Date.parse(dto.expiresAt) - Date.now();
    if (!Number.isNaN(ms) && ms > 0) {
      const days = Math.round(ms / (24 * 60 * 60 * 1000));
      if (SANCTION_DURATIONS_DAYS.includes(days as SanctionDurationDays)) {
        return days as SanctionDurationDays;
      }
    }
  }
  throw new AppError(
    'Đình chỉ tạm thời yêu cầu chọn thời hạn 1, 7 hoặc 30 ngày.',
    400,
    'INVALID_SANCTION_DURATION'
  );
}

export class ReportEngineService {
  /**
   * Submits a violation report for any active academic content target
   * (POST, COMMENT, COURSE_REVIEW, DOCUMENT) inside a single PostgreSQL transaction.
   */
  async submitReport(reporterId: string, dto: SubmitReportDTO) {
    if (isRetiredContentTarget(dto.targetType)) {
      throw new AppError('Không nhận báo cáo mới cho Marketplace hoặc Housing.', 410, 'FEATURE_RETIRED');
    }
    if (!isActiveAcademicTarget(dto.targetType)) {
      throw new AppError('Loại đối tượng bị báo cáo không hợp lệ.', 400, 'INVALID_REPORT_TARGET_TYPE');
    }

    const targetUuid = moderationUuidSchema.parse(dto.targetId);
    const { recipient, ...result } = await communityRpc<{
      report: Record<string, unknown>;
      autoHidden: boolean;
      currentReportCount: number;
      recipient: string | null;
    }>('m2_submit_report', {
      p_actor: reporterId,
      p_type: dto.targetType,
      p_target: targetUuid,
      p_reason: dto.reasonCode,
      p_description: dto.description ?? null,
      p_default_threshold: MODERATION_THRESHOLDS[dto.reasonCode] ?? 5,
    });

    if (recipient) {
      await sendModerationNotice(
        recipient,
        null,
        'Nội dung tạm ẩn chờ kiểm duyệt',
        'Nội dung của bạn đã đạt ngưỡng báo cáo và được tạm ẩn để Ban quản trị xem xét.'
      );
    }

    return result;
  }

  /**
   * Target-grouped moderation queue with exact grouped pagination (meta.total = grouped items)
   * and strict non-disclosure of anonymous authors.
   */
  async getModerationQueue(
    actorId: string,
    query: ModerationQueueQuery
  ): Promise<{
    items: ModerationQueueItem[];
    total: number;
    page: number;
    limit: number;
  }> {
    const result = await moderationRpc<{
      items: ModerationQueueItem[];
      meta: PaginationMeta;
    }>('m5_moderation_queue', {
      p_actor: actorId,
      p_filter: {
        status: query.status ?? 'PENDING',
        targetType: query.targetType ?? null,
        reasonCode: query.reasonCode ?? null,
        page: query.page ?? 1,
        limit: query.limit ?? 20,
      },
    });

    return {
      items: result.items || [],
      total: result.meta?.total ?? 0,
      page: result.meta?.page ?? query.page ?? 1,
      limit: result.meta?.limit ?? query.limit ?? 20,
    };
  }

  /**
   * Resolves all pending reports on a target atomically.
   * Retired targets only allow archival dismissal without touching retired listings or Karma.
   */
  async resolveReportsForTarget(
    moderatorId: string,
    targetType: string,
    targetId: string,
    dto: ResolveReportDTO
  ) {
    if (isRetiredContentTarget(targetType)) {
      if (dto.status !== 'RESOLVED_DISMISSED') {
        throw new AppError(
          'Chỉ có thể bác bỏ/lưu lịch sử báo cáo của tính năng đã ngừng.',
          410,
          'FEATURE_RETIRED'
        );
      }
      return moderationRpc<{ resolvedCount: number; actionTaken: string }>(
        'm5_archive_legacy_reports',
        {
          p_actor: moderatorId,
          p_type: targetType,
          p_target: targetId,
          p_reason: dto.reason ?? null,
        }
      );
    }

    if (!isActiveAcademicTarget(targetType)) {
      throw new AppError('Loại đối tượng kiểm duyệt không hợp lệ.', 400, 'INVALID_REPORT_TARGET_TYPE');
    }

    const result = await this.moderateTarget(
      moderatorId,
      targetType,
      targetId,
      dto.status,
      dto.actionTaken ?? null,
      dto.reason ?? null
    );
    return { resolvedCount: result.resolvedCount, actionTaken: result.actionTaken };
  }

  /**
   * Executes a direct content moderation lifecycle transition
   * (HIDE_CONTENT, RESTORE_CONTENT, DELETE_CONTENT) atomically with audit logging.
   */
  async moderateContent(
    moderatorId: string,
    targetType: string,
    targetId: string,
    dto: DirectContentModerationDTO
  ) {
    if (isRetiredContentTarget(targetType)) {
      throw new AppError('Tính năng đã ngừng hỗ trợ.', 410, 'FEATURE_RETIRED');
    }
    if (!isActiveAcademicTarget(targetType)) {
      throw new AppError('Loại nội dung kiểm duyệt không hợp lệ.', 400, 'INVALID_REPORT_TARGET_TYPE');
    }

    const result = await this.moderateTarget(
      moderatorId,
      targetType,
      targetId,
      null,
      dto.action,
      dto.reason
    );

    if (dto.action === 'DELETE_CONTENT' && !result.action) {
      throw new AppError('Nội dung đã bị gỡ trước đó.', 409, 'CONTENT_ALREADY_REMOVED');
    }

    return {
      resolvedCount: result.resolvedCount,
      actionTaken: result.actionTaken,
      karmaDelta: result.karmaDelta,
      action: result.action ? { ...result.action, target_user_id: null } : null,
    };
  }

  /**
   * Dedicated audited anonymous identity tracing workflow (M5-D04).
   * Mandatory audit recording runs inside the same DB transaction BEFORE identity disclosure.
   */
  async traceAnonymousAuthor(
    moderatorId: string,
    dto: TraceAnonymousAuthorDTO
  ): Promise<TracedAnonymousAuthorResponse> {
    return moderationRpc<TracedAnonymousAuthorResponse>('m5_trace_anonymous_author', {
      p_actor: moderatorId,
      p_type: dto.targetType,
      p_target: dto.targetId,
      p_reason: dto.reason,
    });
  }

  private async moderateTarget(
    actor: string,
    type: string,
    target: string,
    resolution: string | null,
    action: string | null,
    reason: string | null
  ): Promise<ModerationRpcResult> {
    const result = await communityRpc<ModerationRpcResult>('m2_moderate', {
      p_actor: actor,
      p_type: type,
      p_target: moderationUuidSchema.parse(target),
      p_resolution: resolution,
      p_action: action,
      p_reason: reason,
    });

    if (result.recipient) {
      if (result.actionTaken === 'DELETED') {
        await sendModerationNotice(
          result.recipient,
          null,
          'Nội dung đã bị gỡ do vi phạm',
          result.karmaDelta < 0
            ? 'Nội dung của bạn đã bị gỡ bỏ sau kiểm duyệt và đã ghi nhận khoản trừ -20 Karma.'
            : 'Nội dung của bạn đã bị gỡ bỏ sau kiểm duyệt.'
        );
      } else if (result.actionTaken === 'HIDDEN') {
        await sendModerationNotice(
          result.recipient,
          null,
          'Nội dung tạm ẩn chờ kiểm duyệt',
          'Nội dung của bạn đang được tạm ẩn để Ban quản trị xem xét.'
        );
      }
    }

    return result;
  }

  /**
   * Legacy-compatible direct action endpoint.
   * Routes EVERY content action through `m2_moderate` and EVERY user sanction
   * through `m5_sanction_user` — zero direct table mutations or policy bypasses.
   */
  async executeDirectAction(moderatorId: string, dto: ExecuteModerationActionDTO) {
    if (isRetiredContentTarget(dto.targetType)) {
      throw new AppError('Tính năng đã ngừng hỗ trợ.', 410, 'FEATURE_RETIRED');
    }

    if (['HIDE_CONTENT', 'RESTORE_CONTENT', 'DELETE_CONTENT'].includes(dto.actionTaken)) {
      if (dto.targetUserId) {
        throw new AppError('Hãy thực hiện chế tài tài khoản riêng.', 400, 'INVALID_SANCTION_TARGET');
      }
      if (!isActiveAcademicTarget(dto.targetType)) {
        throw new AppError('Loại đối tượng không hợp lệ.', 400, 'INVALID_TARGET_TYPE');
      }
      const result = await this.moderateTarget(
        moderatorId,
        dto.targetType,
        dto.targetId,
        null,
        dto.actionTaken,
        dto.reason
      );
      if (!result.action) {
        throw new AppError('Nội dung đã bị gỡ.', 409, 'CONTENT_ALREADY_REMOVED');
      }
      return { ...result.action, target_user_id: null };
    }

    if (['WARN', 'TEMPORARY_BAN', 'PERMANENT_BAN'].includes(dto.actionTaken)) {
      const targetUserId = dto.targetUserId || (dto.targetType === 'USER' ? dto.targetId : null);
      if (!targetUserId) {
        throw new AppError('Thiếu mã tài khoản người dùng cần áp dụng chế tài.', 400, 'INVALID_SANCTION_TARGET');
      }
      const durationDays =
        dto.actionTaken === 'TEMPORARY_BAN' ? resolveDurationDays(dto) : null;
      const sanction = await userAdminService.sanctionUser(moderatorId, targetUserId, {
        action: dto.actionTaken as 'WARN' | 'TEMPORARY_BAN' | 'PERMANENT_BAN',
        reason: dto.reason,
        durationDays,
      });
      return sanction.action;
    }

    throw new AppError('Hành động kiểm duyệt không hợp lệ.', 400, 'INVALID_ACTION_TAKEN');
  }

  /**
   * Fixed moderation action history with proper academic_profiles join and anonymous-target redaction.
   */
  async listModerationActions(
    actorId: string,
    page = 1,
    limit = 50
  ): Promise<{ items: ModerationActionItem[]; meta: PaginationMeta }> {
    return moderationRpc<{ items: ModerationActionItem[]; meta: PaginationMeta }>(
      'm5_list_moderation_actions',
      {
        p_actor: actorId,
        p_page: page,
        p_limit: limit,
      }
    );
  }

  /**
   * Full administrative audit log query with role-scoped visibility, filtering,
   * deterministic pagination, and strict anonymous-target redaction.
   */
  async listAuditLogs(
    actorId: string,
    query: AuditLogsQuery
  ): Promise<{ items: AdminAuditLogItem[]; meta: PaginationMeta }> {
    return moderationRpc<{ items: AdminAuditLogItem[]; meta: PaginationMeta }>(
      'm5_list_audit_logs',
      {
        p_actor: actorId,
        p_filter: {
          scope: query.scope ?? null,
          action: query.action ?? null,
          targetType: query.targetType ?? null,
          targetId: query.targetId ?? null,
          actorId: query.actorId ?? null,
          from: query.from ?? null,
          to: query.to ?? null,
          page: query.page ?? 1,
          limit: query.limit ?? 20,
        },
      }
    );
  }
}

export const reportEngineService = new ReportEngineService();
