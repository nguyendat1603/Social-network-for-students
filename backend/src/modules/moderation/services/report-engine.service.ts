import { supabase } from '../../../database';
import { AppError } from '../../../common/errors/app.error';
import { KARMA_RULES } from '../../../common/constants/karma-rules.constant';
import {
  ExecuteModerationActionDTO,
  ModerationQueueItem,
  ModerationQueueQuery,
  ResolveReportDTO,
  SubmitReportDTO,
} from '../moderation.types';
import { autoModerationService } from './auto-moderation.service';
import { academicKarmaService } from './academic-karma.service';
import { realtimeNotificationService } from '../../communication/services/realtime-notification.service';
import { isRetiredContentTarget, MODERATION_THRESHOLDS } from '../../../common/constants/moderation-thresholds.constant';
import { communityRpc } from '../../feed/feed.repository';
import { uuidSchema } from '../../feed/feed.validation';

const communityTarget = (type: string) => ['POST', 'COMMENT', 'COURSE_REVIEW'].includes(type);
type ModerationResult = {
  resolvedCount: number; actionTaken: string; action: object | null; recipient: string | null; karmaDelta: number;
};
async function sendModerationNotice(recipientId: string, actorId: string | null, title: string, body: string) {
  try {
    await realtimeNotificationService.dispatchNotification({ recipientId, actorId, title, body,
      type: 'POST_REPLY', referenceUrl: '/profile' });
  } catch {
    console.warn('[academic-community] moderation notification dispatch failed');
  }
}

export class ReportEngineService {
  /**
   * Submits a violation report from a student on any supported content.
   */
  async submitReport(reporterId: string, dto: SubmitReportDTO) {
    if (communityTarget(dto.targetType)) {
      const { recipient, ...result } = await communityRpc<{
        report: object; autoHidden: boolean; currentReportCount: number; recipient: string | null;
      }>('m2_submit_report', {
        p_actor: reporterId, p_type: dto.targetType, p_target: uuidSchema.parse(dto.targetId),
        p_reason: dto.reasonCode, p_description: dto.description ?? null,
        p_default_threshold: MODERATION_THRESHOLDS[dto.reasonCode] ?? 5,
      });
      if (recipient) await sendModerationNotice(recipient, null, 'Nội dung tạm ẩn',
        'Nội dung của bạn đang chờ kiểm duyệt sau khi nhận báo cáo.');
      return result;
    }
    // 1. Check if user already reported this item
    const { data: existingReport } = await supabase
      .from('content_reports')
      .select('id, status')
      .eq('reporter_id', reporterId)
      .eq('target_type', dto.targetType)
      .eq('target_id', dto.targetId)
      .maybeSingle();

    if (existingReport) {
      throw new AppError(
        'Bạn đã gửi báo cáo cho nội dung này trước đó rồi.',
        400,
        'DUPLICATE_REPORT'
      );
    }

    // 2. Insert the report
    const { data: report, error: insertError } = await supabase
      .from('content_reports')
      .insert({
        reporter_id: reporterId,
        target_type: dto.targetType,
        target_id: dto.targetId,
        reason_code: dto.reasonCode,
        description: dto.description || null,
        status: 'PENDING',
      })
      .select('*')
      .single();

    if (insertError || !report) {
      throw new AppError(
        insertError?.message || 'Không thể gửi báo cáo vi phạm.',
        500,
        'REPORT_INSERT_ERROR'
      );
    }

    // 3. Trigger auto-moderation check
    const autoModResult = await autoModerationService.checkAndTriggerAutoModeration(
      dto.targetType,
      dto.targetId,
      dto.reasonCode
    );

    return {
      report,
      autoHidden: autoModResult.autoHidden,
      currentReportCount: autoModResult.reportsCount,
    };
  }

  /**
   * Fetches moderation queue for Admin/Moderator grouped by target content.
   */
  async getModerationQueue(query: ModerationQueueQuery): Promise<{
    items: ModerationQueueItem[];
    total: number;
    page: number;
    limit: number;
  }> {
    const page = query.page || 1;
    const limit = query.limit || 20;
    const offset = (page - 1) * limit;

    let dbQuery = supabase
      .from('content_reports')
      .select(
        `
        *,
          reporter:users!content_reports_reporter_id_fkey(
            id,
            is_verified_student,
            academic_profile:academic_profiles(full_name,avatar_url)
        )
      `,
        { count: 'exact' }
      );

    if (query.status) {
      dbQuery = dbQuery.eq('status', query.status);
    } else {
      dbQuery = dbQuery.eq('status', 'PENDING');
    }

    if (query.targetType) {
      dbQuery = dbQuery.eq('target_type', query.targetType);
    }

    if (query.reasonCode) {
      dbQuery = dbQuery.eq('reason_code', query.reasonCode);
    }

    dbQuery = dbQuery
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + limit - 1);

    const { data: reports, count, error } = await dbQuery;
    if (error) {
      throw new AppError(error.message, 500, 'DB_ERROR');
    }

    const reportRows = reports || [];

    // Group reports by target_type + target_id
    const groupsMap = new Map<string, typeof reportRows>();
    for (const r of reportRows) {
      const key = `${r.target_type}:${r.target_id}`;
      if (!groupsMap.has(key)) {
        groupsMap.set(key, []);
      }
      groupsMap.get(key)!.push(r);
    }

    const queueItems: ModerationQueueItem[] = [];

    for (const [key, groupReports] of groupsMap.entries()) {
      const [targetType, targetId] = key.split(':');
      const latestReport = groupReports[0];

      // Academic queue previews do not provide anonymous-author trace (a separate M5 permission/audit).
      const targetContent = await this.resolveTargetContentMetadata(
        targetType as any,
        targetId
      );

      queueItems.push({
        target_type: targetType as any,
        target_id: targetId,
        report_count: groupReports.length,
        unique_reporters_count: new Set(groupReports.map((g) => g.reporter_id)).size,
        latest_reason: latestReport.reason_code,
        latest_reported_at: latestReport.created_at,
        reports: groupReports.map(report => {
          // Supabase relationship metadata can return either an object or an array.
          const raw = Array.isArray(report.reporter) ? report.reporter[0] : report.reporter;
          const profile = Array.isArray(raw?.academic_profile) ? raw.academic_profile[0] : raw?.academic_profile;
          return { ...report, reporter: raw ? { id: raw.id, is_verified_student: raw.is_verified_student,
            full_name: profile?.full_name ?? 'Sinh viên', avatar_url: profile?.avatar_url ?? null } : null };
        }),
        target_content: targetContent,
      });
    }

    return {
      items: queueItems,
      total: count || 0,
      page,
      limit,
    };
  }

  /**
   * Helper to look up content title/snippet and the actual author profile.
   */
  private async resolveTargetContentMetadata(
    targetType: string,
    targetId: string
  ): Promise<ModerationQueueItem['target_content']> {
    if (communityTarget(targetType)) {
      const table = targetType === 'POST' ? 'posts' : targetType === 'COMMENT' ? 'comments' : 'course_reviews';
      const fields = targetType === 'POST' ? 'title,content_body' : targetType === 'COMMENT' ? 'content_body' : 'semester,review_content';
      const { data, error } = await supabase.from(table).select(`${fields},is_anonymous,status`)
        .eq('id', targetId).maybeSingle();
      if (error) throw new AppError('Không thể tải nội dung kiểm duyệt.', 500, 'MODERATION_CONTENT_READ_FAILED');
      const content = data as { title?: string; semester?: string; content_body?: string; review_content?: string;
        is_anonymous: boolean; status: string } | null;
      return content ? {
        title: content.title ?? (targetType === 'COMMENT' ? 'Bình luận' : `Đánh giá học phần (${content.semester})`),
        content: content.review_content ?? content.content_body,
        is_anonymous: content.is_anonymous, status: content.status,
      } : null;
    }
    try {
      switch (targetType) {

        case 'DOCUMENT': {
          const { data } = await supabase
            .from('documents')
            .select(
              `
              title,
              description,
              status,
              uploader:users!documents_uploader_id_fkey(
                id,
                full_name,
                email,
                karma_points
              )
            `
            )
            .eq('id', targetId)
            .maybeSingle();

          if (!data) return null;
          const uploader: any = data.uploader;

          return {
            title: data.title,
            content: data.description,
            is_anonymous: false,
            status: data.status,
            author_id: uploader?.id,
            author_name: uploader?.full_name,
            real_author: uploader
              ? {
                  id: uploader.id,
                  full_name: uploader.full_name,
                  email: uploader.email,
                  karma_points: uploader.karma_points,
                }
              : null,
          };
        }


        default:
          return null;
      }
    } catch {
      return null;
    }
  }

  /**
   * Resolves all pending reports on a target.
   */
  async resolveReportsForTarget(
    moderatorId: string,
    targetType: string,
    targetId: string,
    dto: ResolveReportDTO
  ) {
    const legacyTarget = isRetiredContentTarget(targetType);
    if (legacyTarget && dto.status !== 'RESOLVED_DISMISSED') {
      throw new AppError('Chỉ có thể bác bỏ/lưu lịch sử báo cáo của tính năng đã ngừng.', 410, 'FEATURE_RETIRED');
    }
    if (communityTarget(targetType)) {
      const result = await this.moderateCommunity(moderatorId, targetType, targetId,
        dto.status, dto.actionTaken ?? null, dto.reason ?? null);
      return { resolvedCount: result.resolvedCount, actionTaken: result.actionTaken };
    }
    // 1. Update status of reports
    const { data: updatedReports, error: updateError } = await supabase
      .from('content_reports')
      .update({
        status: dto.status,
        reviewed_by: moderatorId,
        reviewed_at: new Date().toISOString(),
      })
      .eq('target_type', targetType)
      .eq('target_id', targetId)
      .eq('status', 'PENDING')
      .select('*');

    if (updateError) {
      throw new AppError(updateError.message, 500, 'REPORT_UPDATE_ERROR');
    }

    if (legacyTarget) {
      if ((updatedReports || []).length > 0) {
        const { error } = await supabase.from('moderation_actions').insert({
          moderator_id: moderatorId,
          target_type: targetType,
          target_id: targetId,
          action_taken: 'ARCHIVE_LEGACY_REPORT',
          reason: dto.reason || 'Lưu lịch sử báo cáo: tính năng đã ngừng hỗ trợ.',
        });
        if (error) throw new AppError(error.message, 500, 'ACTION_ERROR');
      }
      return { resolvedCount: (updatedReports || []).length, actionTaken: 'ARCHIVED_LEGACY' };
    }

    // 2. If RESOLVED_DISMISSED -> restore content visibility
    if (dto.status === 'RESOLVED_DISMISSED') {
      await this.restoreContentVisibility(targetType, targetId);
      return { resolvedCount: (updatedReports || []).length, actionTaken: 'RESTORED' };
    }

    // 3. If RESOLVED_REMOVED -> permanent removal & sanction
    if (dto.status === 'RESOLVED_REMOVED') {
      const meta = await this.resolveTargetContentMetadata(targetType, targetId);
      const authorId = meta?.author_id;

      // Delete/archive target content
      await this.deleteTargetContent(targetType, targetId);

      // Deduct -20 Karma for confirmed violation
      if (authorId) {
        await academicKarmaService.recordKarmaTransaction({
          userId: authorId,
          actorUserId: moderatorId,
          actionType: 'CONTENT_REMOVED_VIOLATION',
          pointsDelta: KARMA_RULES.CONTENT_REMOVED_VIOLATION,
          referenceType: targetType,
          referenceId: targetId,
        });

        // Record moderation action audit
        await supabase.from('moderation_actions').insert({
          moderator_id: moderatorId,
          target_user_id: authorId,
          target_type: targetType as any,
          target_id: targetId,
          action_taken: dto.actionTaken || 'DELETE_CONTENT',
          reason: dto.reason || 'Nội dung bị xóa do xác nhận vi phạm nguyên tắc cộng đồng (-20 Karma).',
        });

        // Notify author
        await realtimeNotificationService.dispatchNotification({
          recipientId: authorId,
          actorId: moderatorId,
          type: 'POST_REPLY',
          title: 'Nội dung của bạn đã bị gỡ bỏ do vi phạm quy định (-20 Karma)',
          body: dto.reason || 'Nội dung vi phạm tiêu chuẩn cộng đồng sinh viên và đã bị xóa.',
          referenceUrl: '/profile',
        });
      }

      return { resolvedCount: (updatedReports || []).length, actionTaken: 'DELETED' };
    }

    return { resolvedCount: (updatedReports || []).length, actionTaken: 'UPDATED' };
  }

  private async restoreContentVisibility(targetType: string, targetId: string) {
    switch (targetType) {
      case 'DOCUMENT':
        await supabase.from('documents').update({ status: 'PUBLISHED' }).eq('id', targetId);
        break;
    }
  }

  private async deleteTargetContent(targetType: string, targetId: string) {
    switch (targetType) {
      case 'DOCUMENT':
        await supabase.from('documents').update({ status: 'DELETED' }).eq('id', targetId);
        break;
    }
  }

  private async moderateCommunity(actor: string, type: string, target: string, resolution: string | null,
    action: string | null, reason: string | null) {
    const result = await communityRpc<ModerationResult>('m2_moderate', { p_actor: actor, p_type: type,
      p_target: uuidSchema.parse(target), p_resolution: resolution, p_action: action, p_reason: reason });
    if (result.recipient) await sendModerationNotice(result.recipient, actor, 'Nội dung đã bị gỡ',
      result.karmaDelta < 0 ? 'Đã ghi khoản trừ điểm Karma cho vi phạm.' : 'Nội dung đã được kiểm duyệt.');
    return result;
  }

  /**
   * Executes a direct sanction / disciplinary action against a user or content.
   */
  async executeDirectAction(moderatorId: string, dto: ExecuteModerationActionDTO) {
    if (isRetiredContentTarget(dto.targetType)) {
      throw new AppError('Tính năng đã ngừng hỗ trợ.', 410, 'FEATURE_RETIRED');
    }
    if (communityTarget(dto.targetType) && dto.actionTaken === 'DELETE_CONTENT') {
      if (dto.targetUserId) throw new AppError('Hãy thực hiện chế tài tài khoản riêng.', 400, 'INVALID_SANCTION_TARGET');
      const result = await this.moderateCommunity(moderatorId, dto.targetType, dto.targetId, null, dto.actionTaken, dto.reason);
      if (!result.action) throw new AppError('Nội dung đã bị gỡ.', 409, 'CONTENT_ALREADY_REMOVED');
      return { ...result.action, target_user_id: null };
    }
    // 1. If sanctioning a user (WARN, TEMPORARY_BAN, PERMANENT_BAN)
    if (dto.targetUserId) {
      let nextStatus: 'WARNED' | 'SUSPENDED' | 'BANNED';
      if (dto.actionTaken === 'WARN') nextStatus = 'WARNED';
      else if (dto.actionTaken === 'TEMPORARY_BAN') nextStatus = 'SUSPENDED';
      else if (dto.actionTaken === 'PERMANENT_BAN') nextStatus = 'BANNED';
      else throw new AppError('Chế tài tài khoản không hợp lệ.', 403, 'INVALID_SANCTION_TARGET');

      // Do not change staff or downgrade an existing sanction through this legacy content endpoint.
      const allowedFrom = nextStatus === 'WARNED' ? ['ACTIVE', 'WARNED'] : ['ACTIVE', 'WARNED', 'SUSPENDED'];
      const { data: target, error } = await supabase
        .from('users')
        .update({ status: nextStatus })
        .eq('id', dto.targetUserId).neq('id', moderatorId)
        .in('role', ['UNVERIFIED_USER', 'VERIFIED_STUDENT']).in('status', allowedFrom)
        .select('id').maybeSingle();
      if (error) throw new AppError('Không thể cập nhật trạng thái tài khoản.', 500, 'SANCTION_FAILED');
      if (!target) throw new AppError('Không được cập nhật tài khoản hoặc chế tài này.', 403, 'INVALID_SANCTION_TARGET');

      if (dto.deductKarma) {
        await academicKarmaService.recordKarmaTransaction({
          userId: dto.targetUserId,
          actorUserId: moderatorId,
          actionType: 'CONTENT_REMOVED_VIOLATION',
          pointsDelta: KARMA_RULES.CONTENT_REMOVED_VIOLATION,
          referenceType: dto.targetType,
          referenceId: dto.targetId,
        });
      }
    }

    if (dto.actionTaken === 'DELETE_CONTENT') {
      await this.deleteTargetContent(dto.targetType, dto.targetId);
    }

    // 2. Log into moderation_actions
    const { data: action, error } = await supabase
      .from('moderation_actions')
      .insert({
        moderator_id: moderatorId,
        target_user_id: dto.targetUserId || null,
        target_type: dto.targetType,
        target_id: dto.targetId,
        action_taken: dto.actionTaken,
        reason: dto.reason,
        expires_at: dto.expiresAt || null,
      })
      .select('*')
      .single();

    if (error || !action) {
      throw new AppError(error?.message || 'Không thể lưu hành động kỷ luật.', 500, 'ACTION_ERROR');
    }

    return action;
  }

  /**
   * Lists historical moderation actions for audit.
   */
  async listModerationActions(limit = 50) {
    const { data, error } = await supabase
      .from('moderation_actions')
      .select(
        `
        *,
        moderator:users!moderation_actions_moderator_id_fkey(id, full_name),
        target_user:users!moderation_actions_target_user_id_fkey(id, full_name, email, karma_points)
      `
      )
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      throw new AppError(error.message, 500, 'DB_ERROR');
    }

    return data || [];
  }
}

export const reportEngineService = new ReportEngineService();
