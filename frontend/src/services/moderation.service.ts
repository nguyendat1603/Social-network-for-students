import { apiRequest, apiRequestWithMeta } from './api.client';
import {
  AccountStatus,
  AdminAuditLogItem,
  AdminCatalogResponse,
  AdminUserItem,
  AuditScope,
  AutoModSettingItem,
  DirectContentModerationPayload,
  ExecuteActionPayload,
  KarmaLeaderboardItem,
  KarmaLedgerItem,
  KarmaSummaryResponse,
  ModerationActionItem,
  ModerationQueueItem,
  PaginationMeta,
  ReportReasonCode,
  ReportStatus,
  ReportTargetType,
  ResolveReportPayload,
  SanctionActionType,
  SanctionDurationDays,
  SubmitReportPayload,
  TraceAnonymousPayload,
  TracedAnonymousAuthorResponse,
  UserPrivilegesResponse,
} from '../types/moderation.types';

function toMeta(meta: Record<string, unknown> | null, fallbackPage = 1, fallbackLimit = 20, fallbackTotal = 0): PaginationMeta {
  return {
    page: typeof meta?.page === 'number' ? meta.page : fallbackPage,
    limit: typeof meta?.limit === 'number' ? meta.limit : fallbackLimit,
    total: typeof meta?.total === 'number' ? meta.total : fallbackTotal,
  };
}

export const moderationService = {
  getMyKarma(params?: { page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<KarmaSummaryResponse>(`/moderation/karma/me${suffix}`);
  },

  async getMyKarmaHistory(params?: { page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const { data, meta } = await apiRequestWithMeta<KarmaLedgerItem[]>(
      `/moderation/karma/history${suffix}`
    );
    return {
      items: data || [],
      meta: toMeta(meta, params?.page ?? 1, params?.limit ?? 20, data?.length ?? 0),
    };
  },

  getMyPrivileges() {
    return apiRequest<UserPrivilegesResponse>('/moderation/karma/privileges');
  },

  async getLeaderboardWithMeta(params?: { facultyId?: string; page?: number; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.facultyId) qs.set('facultyId', params.facultyId);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    const { data, meta } = await apiRequestWithMeta<KarmaLeaderboardItem[]>(
      `/moderation/karma/leaderboard${queryStr}`
    );
    return {
      items: data || [],
      meta: toMeta(meta, params?.page ?? 1, params?.limit ?? 20, data?.length ?? 0),
    };
  },

  getLeaderboard(params?: { facultyId?: string; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.facultyId) qs.set('facultyId', params.facultyId);
    if (params?.limit) qs.set('limit', String(params.limit));
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<KarmaLeaderboardItem[]>(`/moderation/karma/leaderboard${queryStr}`);
  },

  submitReport(payload: SubmitReportPayload) {
    return apiRequest<{
      report: Record<string, unknown>;
      autoHidden: boolean;
      currentReportCount: number;
    }>('/moderation/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getModerationQueueWithMeta(params?: {
    status?: ReportStatus;
    targetType?: ReportTargetType;
    reasonCode?: ReportReasonCode;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.targetType) qs.set('targetType', params.targetType);
    if (params?.reasonCode) qs.set('reasonCode', params.reasonCode);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    const { data, meta } = await apiRequestWithMeta<ModerationQueueItem[]>(
      `/moderation/admin/queue${queryStr}`
    );
    return {
      items: data || [],
      meta: toMeta(meta, params?.page ?? 1, params?.limit ?? 20, data?.length ?? 0),
    };
  },

  getModerationQueue(params?: {
    status?: ReportStatus;
    targetType?: ReportTargetType;
    reasonCode?: ReportReasonCode;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.targetType) qs.set('targetType', params.targetType);
    if (params?.reasonCode) qs.set('reasonCode', params.reasonCode);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<ModerationQueueItem[]>(`/moderation/admin/queue${queryStr}`);
  },

  resolveReports(
    targetType: ReportTargetType,
    targetId: string,
    payload: ResolveReportPayload
  ) {
    return apiRequest<{ resolvedCount: number; actionTaken: string }>(
      `/moderation/admin/queue/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}/resolve`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  moderateContent(
    targetType: ReportTargetType,
    targetId: string,
    payload: DirectContentModerationPayload
  ) {
    return apiRequest<{
      resolvedCount: number;
      actionTaken: string;
      karmaDelta: number;
      action: Record<string, unknown> | null;
    }>(
      `/moderation/admin/content/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}/moderate`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  traceAnonymousAuthor(payload: TraceAnonymousPayload) {
    return apiRequest<TracedAnonymousAuthorResponse>('/moderation/admin/trace-anonymous', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  executeAction(payload: ExecuteActionPayload) {
    return apiRequest<ModerationActionItem>('/moderation/admin/actions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listModerationActions() {
    return apiRequest<ModerationActionItem[]>('/moderation/admin/actions');
  },

  async listAuditLogs(params?: {
    scope?: AuditScope;
    action?: string;
    targetType?: string;
    targetId?: string;
    actorId?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params?.scope) qs.set('scope', params.scope);
    if (params?.action) qs.set('action', params.action);
    if (params?.targetType) qs.set('targetType', params.targetType);
    if (params?.targetId) qs.set('targetId', params.targetId);
    if (params?.actorId) qs.set('actorId', params.actorId);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    const { data, meta } = await apiRequestWithMeta<AdminAuditLogItem[]>(
      `/moderation/admin/audit-logs${queryStr}`
    );
    return {
      items: data || [],
      meta: toMeta(meta, params?.page ?? 1, params?.limit ?? 20, data?.length ?? 0),
    };
  },

  async listUsers(params?: {
    q?: string;
    status?: AccountStatus;
    role?: string;
    verified?: boolean;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.status) qs.set('status', params.status);
    if (params?.role) qs.set('role', params.role);
    if (params?.verified !== undefined) qs.set('verified', String(params.verified));
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    const { data, meta } = await apiRequestWithMeta<AdminUserItem[]>(
      `/moderation/admin/users${queryStr}`
    );
    return {
      items: data || [],
      meta: toMeta(meta, params?.page ?? 1, params?.limit ?? 20, data?.length ?? 0),
    };
  },

  sanctionUser(
    userId: string,
    payload: {
      action: SanctionActionType;
      reason: string;
      durationDays?: SanctionDurationDays | null;
    }
  ) {
    return apiRequest<{ user: Record<string, unknown>; auditLogId: string }>(
      `/moderation/admin/users/${encodeURIComponent(userId)}/sanction`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  restoreUser(userId: string, reason: string) {
    return apiRequest<{ user: Record<string, unknown>; auditLogId: string }>(
      `/moderation/admin/users/${encodeURIComponent(userId)}/restore`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    );
  },

  getAutoModSettings() {
    return apiRequest<AutoModSettingItem[]>('/moderation/admin/settings');
  },

  updateAutoModSetting(
    reasonCode: ReportReasonCode,
    payload: { thresholdCount: number; isEnabled: boolean; reason?: string }
  ) {
    return apiRequest<AutoModSettingItem>(
      `/moderation/admin/settings/${encodeURIComponent(reasonCode)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  listCatalogAdmin(params?: { q?: string; facultyId?: string; includeArchived?: boolean }) {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.facultyId) qs.set('facultyId', params.facultyId);
    if (params?.includeArchived !== undefined) qs.set('includeArchived', String(params.includeArchived));
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<AdminCatalogResponse>(`/moderation/admin/catalog${queryStr}`);
  },

  createFaculty(payload: { code: string; name: string; description?: string | null; reason?: string }) {
    return apiRequest<Record<string, unknown>>('/moderation/admin/catalog/faculties', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateFaculty(id: string, payload: { code?: string; name?: string; description?: string | null; reason?: string }) {
    return apiRequest<Record<string, unknown>>(`/moderation/admin/catalog/faculties/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  archiveFaculty(id: string, reason: string) {
    return apiRequest<Record<string, unknown>>(`/moderation/admin/catalog/faculties/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  restoreFaculty(id: string, reason: string) {
    return apiRequest<Record<string, unknown>>(`/moderation/admin/catalog/faculties/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  createCourse(payload: { code: string; name: string; facultyId: string; credits: number; description?: string | null; reason?: string }) {
    return apiRequest<Record<string, unknown>>('/moderation/admin/catalog/courses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateCourse(id: string, payload: { code?: string; name?: string; facultyId?: string; credits?: number; description?: string | null; reason?: string }) {
    return apiRequest<Record<string, unknown>>(`/moderation/admin/catalog/courses/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  archiveCourse(id: string, reason: string) {
    return apiRequest<Record<string, unknown>>(`/moderation/admin/catalog/courses/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  restoreCourse(id: string, reason: string) {
    return apiRequest<Record<string, unknown>>(`/moderation/admin/catalog/courses/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  createLecturer(payload: { fullName: string; email?: string | null; facultyId: string; academicTitle?: string; bio?: string | null; reason?: string }) {
    return apiRequest<Record<string, unknown>>('/moderation/admin/catalog/lecturers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateLecturer(id: string, payload: { fullName?: string; email?: string | null; facultyId?: string; academicTitle?: string; bio?: string | null; reason?: string }) {
    return apiRequest<Record<string, unknown>>(`/moderation/admin/catalog/lecturers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  archiveLecturer(id: string, reason: string) {
    return apiRequest<Record<string, unknown>>(`/moderation/admin/catalog/lecturers/${encodeURIComponent(id)}/archive`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  restoreLecturer(id: string, reason: string) {
    return apiRequest<Record<string, unknown>>(`/moderation/admin/catalog/lecturers/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },
};
