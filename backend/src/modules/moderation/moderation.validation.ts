import { z } from 'zod';
import { AppError } from '../../common/errors/app.error';
import {
  ACTIVE_REPORT_REASON_CODES,
  ACTIVE_REPORT_TARGET_TYPES,
  MODERATION_ACTION_TYPES,
  ModerationActionType,
  REPORT_REASON_CODES,
  REPORT_TARGET_TYPES,
  ReportReasonCode,
  ReportTargetType,
  SANCTION_DURATIONS_DAYS,
  SanctionDurationDays,
  isRetiredContentTarget,
} from '../../common/constants/moderation-thresholds.constant';
import { UserRole, UserStatus } from '../../common/constants/roles.constant';
import {
  AdminUserListQuery,
  AuditLogsQuery,
  AuditScope,
  CatalogArchiveDTO,
  CatalogListQuery,
  DirectContentModerationDTO,
  ExecuteModerationActionDTO,
  KarmaHistoryQuery,
  KarmaLeaderboardQuery,
  ModerationQueueQuery,
  ReportStatus,
  ResolveReportDTO,
  RestoreUserDTO,
  SanctionUserDTO,
  SaveCourseDTO,
  SaveFacultyDTO,
  SaveLecturerDTO,
  SubmitReportDTO,
  TraceAnonymousAuthorDTO,
  UpdateAutoModSettingDTO,
} from './moderation.types';

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const moderationUuidSchema = z.string().trim().regex(uuidRegex, 'Mã định danh UUID không hợp lệ.');

const academicCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_-]{2,20}$/, 'Mã học thuật phải dài 2–20 ký tự gồm chữ in hoa, số, dấu gạch ngang hoặc gạch dưới.');

function singleQueryString(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') {
    throw new AppError('Tham số truy vấn không hợp lệ.', 400, 'VALIDATION_ERROR');
  }
  const trimmed = value.trim();
  return trimmed || undefined;
}

function parsePage(value: unknown): number {
  const raw = singleQueryString(value);
  if (!raw) return 1;
  if (!/^\d+$/.test(raw)) throw new AppError('Số trang phải là số nguyên dương.', 400, 'VALIDATION_ERROR');
  const num = Number(raw);
  if (num < 1 || num > 10_000) throw new AppError('Số trang không hợp lệ.', 400, 'VALIDATION_ERROR');
  return num;
}

function parseLimit(value: unknown, fallback = 20, max = 50): number {
  const raw = singleQueryString(value);
  if (!raw) return fallback;
  if (!/^\d+$/.test(raw)) throw new AppError('Giới hạn trang phải là số nguyên dương.', 400, 'VALIDATION_ERROR');
  const num = Number(raw);
  if (num < 1 || num > max) {
    throw new AppError(`Giới hạn trang phải từ 1 đến ${max}.`, 400, 'VALIDATION_ERROR');
  }
  return num;
}

function parseIsoTimestamp(value: unknown, fieldLabel: string): string | undefined {
  const raw = singleQueryString(value);
  if (!raw) return undefined;
  const time = Date.parse(raw);
  if (Number.isNaN(time)) {
    throw new AppError(`${fieldLabel} phải là thời gian ISO-8601 hợp lệ.`, 400, 'VALIDATION_ERROR');
  }
  return new Date(time).toISOString();
}

function ensureObjectBody(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Dữ liệu đầu vào không hợp lệ.', 400, 'VALIDATION_ERROR');
  }
  return body as Record<string, unknown>;
}

export const validateSubmitReport = (rawBody: unknown): SubmitReportDTO => {
  const body = ensureObjectBody(rawBody);
  const targetType = body.targetType as ReportTargetType;
  const targetId = typeof body.targetId === 'string' ? body.targetId.trim() : '';
  const reasonCode = body.reasonCode as ReportReasonCode;
  const description =
    typeof body.description === 'string' ? body.description.trim() : undefined;

  if (isRetiredContentTarget(String(targetType)) || reasonCode === 'SCAM_HOUSING') {
    throw new AppError('Không nhận báo cáo mới cho Marketplace hoặc Housing.', 410, 'FEATURE_RETIRED');
  }

  if (!ACTIVE_REPORT_TARGET_TYPES.includes(targetType as any)) {
    throw new AppError(
      'Loại đối tượng bị báo cáo không hợp lệ (chỉ hỗ trợ POST, COMMENT, COURSE_REVIEW, DOCUMENT).',
      400,
      'INVALID_REPORT_TARGET_TYPE'
    );
  }

  if (!targetId) {
    throw new AppError(
      'Mã đối tượng (targetId) không được để trống.',
      400,
      'MISSING_TARGET_ID'
    );
  }

  if (!ACTIVE_REPORT_REASON_CODES.includes(reasonCode as any)) {
    throw new AppError(
      'Lý do báo cáo vi phạm không hợp lệ.',
      400,
      'INVALID_REPORT_REASON_CODE'
    );
  }

  if (description && description.length > 1000) {
    throw new AppError('Mô tả báo cáo không được vượt quá 1000 ký tự.', 400, 'VALIDATION_ERROR');
  }

  return {
    targetType,
    targetId,
    reasonCode,
    description: description || undefined,
  };
};

export const validateResolveReport = (rawBody: unknown): ResolveReportDTO => {
  const body = ensureObjectBody(rawBody);
  const status = body.status as ReportStatus;
  const actionTaken = body.actionTaken as ModerationActionType | undefined;
  const sanctionTargetUser = Boolean(body.sanctionTargetUser);
  const reason = typeof body.reason === 'string' ? body.reason.trim() : undefined;

  if (status !== 'RESOLVED_REMOVED' && status !== 'RESOLVED_DISMISSED') {
    throw new AppError(
      'Trạng thái giải quyết phải là RESOLVED_REMOVED hoặc RESOLVED_DISMISSED.',
      400,
      'INVALID_REPORT_STATUS'
    );
  }

  if (actionTaken && !Object.values(MODERATION_ACTION_TYPES).includes(actionTaken)) {
    throw new AppError(
      'Hành động chế tài không hợp lệ.',
      400,
      'INVALID_MODERATION_ACTION'
    );
  }

  if (reason && reason.length > 1000) {
    throw new AppError('Lý do không được vượt quá 1000 ký tự.', 400, 'VALIDATION_ERROR');
  }

  return {
    status,
    actionTaken,
    sanctionTargetUser,
    reason,
  };
};

export const validateDirectContentModeration = (
  body: Record<string, unknown>
): DirectContentModerationDTO => {
  const schema = z.object({
    action: z.enum(['HIDE_CONTENT', 'RESTORE_CONTENT', 'DELETE_CONTENT']),
    reason: z.string().trim().min(5, 'Lý do kiểm duyệt phải từ 5 ký tự trở lên.').max(1000),
  }).strict();
  return schema.parse(body);
};

export const validateTraceAnonymousAuthor = (
  body: Record<string, unknown>
): TraceAnonymousAuthorDTO => {
  const schema = z.object({
    targetType: z.enum(['POST', 'COMMENT', 'COURSE_REVIEW']),
    targetId: moderationUuidSchema,
    reason: z
      .string()
      .trim()
      .min(10, 'Lý do truy vết danh tính ẩn danh phải rõ ràng và từ 10 ký tự trở lên.')
      .max(1000),
  }).strict();
  return schema.parse(body);
};

export const validateExecuteModerationAction = (
  rawBody: unknown
): ExecuteModerationActionDTO => {
  const body = ensureObjectBody(rawBody);
  const targetType = body.targetType as ReportTargetType | 'USER';
  const targetId = typeof body.targetId === 'string' ? body.targetId.trim() : '';
  const actionTaken = body.actionTaken as ModerationActionType;
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  const targetUserId =
    typeof body.targetUserId === 'string' && body.targetUserId.trim()
      ? body.targetUserId.trim()
      : null;
  const expiresAt =
    typeof body.expiresAt === 'string' && body.expiresAt.trim()
      ? body.expiresAt.trim()
      : null;
  const rawDuration = body.durationDays;
  let durationDays: SanctionDurationDays | null = null;
  if (rawDuration !== undefined && rawDuration !== null && rawDuration !== '') {
    const parsed = Number(rawDuration);
    if (!SANCTION_DURATIONS_DAYS.includes(parsed as SanctionDurationDays)) {
      throw new AppError('Thời hạn đình chỉ tạm thời phải là 1, 7 hoặc 30 ngày.', 400, 'INVALID_SANCTION_DURATION');
    }
    durationDays = parsed as SanctionDurationDays;
  }
  const deductKarma = body.deductKarma !== undefined ? Boolean(body.deductKarma) : false;

  if (isRetiredContentTarget(String(targetType))) {
    throw new AppError('Nội dung cũ chỉ được lưu lịch sử hoặc bác bỏ báo cáo.', 410, 'FEATURE_RETIRED');
  }

  if (targetType !== 'USER' && !Object.values(REPORT_TARGET_TYPES).includes(targetType as ReportTargetType)) {
    throw new AppError('Loại đối tượng không hợp lệ.', 400, 'INVALID_TARGET_TYPE');
  }

  if (!targetId) {
    throw new AppError('Mã đối tượng không được để trống.', 400, 'MISSING_TARGET_ID');
  }

  const allowedDirectActions: ModerationActionType[] = [
    'HIDE_CONTENT',
    'RESTORE_CONTENT',
    'DELETE_CONTENT',
    'WARN',
    'TEMPORARY_BAN',
    'PERMANENT_BAN',
  ];
  if (!allowedDirectActions.includes(actionTaken)) {
    throw new AppError('Hành động chế tài không hợp lệ.', 400, 'INVALID_ACTION_TAKEN');
  }

  if (!reason || reason.length < 5 || reason.length > 1000) {
    throw new AppError('Lý do xử lý kỷ luật phải từ 5 đến 1000 ký tự.', 400, 'INVALID_REASON');
  }

  if (targetUserId && !uuidRegex.test(targetUserId)) {
    throw new AppError('Mã người dùng mục tiêu không hợp lệ.', 400, 'VALIDATION_ERROR');
  }

  return {
    targetType,
    targetId,
    actionTaken,
    reason,
    targetUserId,
    expiresAt,
    durationDays,
    deductKarma,
  };
};

export const validateModerationQueueQuery = (
  query: Record<string, unknown>
): ModerationQueueQuery => {
  const status = singleQueryString(query.status) as ReportStatus | undefined;
  const targetType = singleQueryString(query.targetType) as ReportTargetType | undefined;
  const reasonCode = singleQueryString(query.reasonCode) as ReportReasonCode | undefined;

  if (status && !['PENDING', 'RESOLVED_REMOVED', 'RESOLVED_DISMISSED'].includes(status)) {
    throw new AppError('Trạng thái hàng đợi không hợp lệ.', 400, 'INVALID_REPORT_STATUS');
  }
  if (targetType && !Object.values(REPORT_TARGET_TYPES).includes(targetType)) {
    throw new AppError('Loại nội dung lọc hàng đợi không hợp lệ.', 400, 'INVALID_REPORT_TARGET_TYPE');
  }
  if (reasonCode && !Object.values(REPORT_REASON_CODES).includes(reasonCode)) {
    throw new AppError('Lý do lọc hàng đợi không hợp lệ.', 400, 'INVALID_REPORT_REASON_CODE');
  }

  return {
    status,
    targetType,
    reasonCode,
    page: parsePage(query.page),
    limit: parseLimit(query.limit, 20, 50),
  };
};

export const validateAuditLogsQuery = (query: Record<string, unknown>): AuditLogsQuery => {
  const scope = singleQueryString(query.scope) as AuditScope | undefined;
  const action = singleQueryString(query.action);
  const targetType = singleQueryString(query.targetType);
  const targetId = singleQueryString(query.targetId);
  const actorId = singleQueryString(query.actorId);
  const from = parseIsoTimestamp(query.from, 'Thời gian bắt đầu (from)');
  const to = parseIsoTimestamp(query.to, 'Thời gian kết thúc (to)');

  if (scope && !['MODERATION', 'USER_SANCTION', 'IDENTITY_TRACE', 'CATALOG', 'SETTINGS'].includes(scope)) {
    throw new AppError('Phạm vi nhật ký không hợp lệ.', 400, 'VALIDATION_ERROR');
  }
  if (actorId && !uuidRegex.test(actorId)) {
    throw new AppError('actorId phải là UUID hợp lệ.', 400, 'VALIDATION_ERROR');
  }
  if (from && to && Date.parse(from) > Date.parse(to)) {
    throw new AppError('Thời gian bắt đầu không được lớn hơn thời gian kết thúc.', 400, 'VALIDATION_ERROR');
  }

  return {
    scope,
    action,
    targetType,
    targetId,
    actorId,
    from,
    to,
    page: parsePage(query.page),
    limit: parseLimit(query.limit, 20, 50),
  };
};

export const validateAdminUserListQuery = (query: Record<string, unknown>): AdminUserListQuery => {
  const q = singleQueryString(query.q);
  const status = singleQueryString(query.status) as UserStatus | undefined;
  const role = singleQueryString(query.role) as UserRole | undefined;
  const verifiedRaw = singleQueryString(query.verified);
  let verified: boolean | undefined;
  if (verifiedRaw !== undefined) {
    if (verifiedRaw !== 'true' && verifiedRaw !== 'false') {
      throw new AppError('Tham số verified phải là true hoặc false.', 400, 'VALIDATION_ERROR');
    }
    verified = verifiedRaw === 'true';
  }
  if (status && !Object.values(UserStatus).includes(status)) {
    throw new AppError('Trạng thái tài khoản lọc không hợp lệ.', 400, 'VALIDATION_ERROR');
  }
  if (role && !Object.values(UserRole).includes(role)) {
    throw new AppError('Vai trò tài khoản lọc không hợp lệ.', 400, 'VALIDATION_ERROR');
  }

  return {
    q,
    status,
    role,
    verified,
    page: parsePage(query.page),
    limit: parseLimit(query.limit, 20, 50),
  };
};

export const validateSanctionUser = (body: Record<string, unknown>): SanctionUserDTO => {
  const schema = z.object({
    action: z.enum(['WARN', 'TEMPORARY_BAN', 'PERMANENT_BAN']),
    reason: z.string().trim().min(5, 'Lý do chế tài phải từ 5 ký tự trở lên.').max(1000),
    durationDays: z.union([z.literal(1), z.literal(7), z.literal(30)]).nullable().optional(),
  }).strict();
  const parsed = schema.parse(body);
  if (parsed.action === 'TEMPORARY_BAN' && !parsed.durationDays) {
    throw new AppError('Đình chỉ tạm thời yêu cầu chọn thời hạn 1, 7 hoặc 30 ngày.', 400, 'INVALID_SANCTION_DURATION');
  }
  if (parsed.action !== 'TEMPORARY_BAN' && parsed.durationDays != null) {
    throw new AppError('Chỉ đình chỉ tạm thời mới nhận thời hạn theo ngày.', 400, 'INVALID_SANCTION_DURATION');
  }
  return {
    action: parsed.action,
    reason: parsed.reason,
    durationDays: parsed.action === 'TEMPORARY_BAN' ? (parsed.durationDays as SanctionDurationDays) : null,
  };
};

export const validateRestoreUser = (body: Record<string, unknown>): RestoreUserDTO => {
  const schema = z.object({
    reason: z.string().trim().min(5, 'Lý do khôi phục tài khoản phải từ 5 ký tự trở lên.').max(1000),
  }).strict();
  return schema.parse(body);
};

export const validateUpdateAutoModSetting = (
  reasonCode: string,
  rawBody: unknown
): UpdateAutoModSettingDTO => {
  if (reasonCode === 'SCAM_HOUSING') {
    throw new AppError('Cấu hình lịch sử của tính năng đã ngừng là chỉ đọc.', 410, 'FEATURE_RETIRED');
  }
  if (!ACTIVE_REPORT_REASON_CODES.includes(reasonCode as any)) {
    throw new AppError('Mã lý do cấu hình tự động không hợp lệ.', 400, 'INVALID_REPORT_REASON_CODE');
  }
  const body = ensureObjectBody(rawBody);
  if (body.actionToTake !== undefined && body.actionToTake !== 'AUTO_HIDE') {
    throw new AppError(
      'Kiểm duyệt tự động chỉ được phép tạm ẩn nội dung chờ duyệt (AUTO_HIDE).',
      400,
      'INVALID_AUTO_MOD_ACTION'
    );
  }
  const thresholdCount = Number(body.thresholdCount);
  if (!Number.isInteger(thresholdCount) || thresholdCount < 1 || thresholdCount > 50) {
    throw new AppError(
      'Ngưỡng báo cáo tự động phải là số nguyên từ 1 đến 50.',
      400,
      'VALIDATION_ERROR'
    );
  }
  if (body.isEnabled !== undefined && typeof body.isEnabled !== 'boolean') {
    throw new AppError('Trạng thái bật/tắt cấu hình phải là boolean.', 400, 'VALIDATION_ERROR');
  }
  const reason = typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim() : undefined;
  if (reason && reason.length > 500) {
    throw new AppError('Lý do cập nhật cấu hình không vượt quá 500 ký tự.', 400, 'VALIDATION_ERROR');
  }
  return {
    thresholdCount,
    isEnabled: body.isEnabled !== undefined ? body.isEnabled : true,
    reason,
  };
};

export const validateCatalogListQuery = (query: Record<string, unknown>): CatalogListQuery => {
  const q = singleQueryString(query.q);
  const facultyId = singleQueryString(query.facultyId);
  const includeArchivedRaw = singleQueryString(query.includeArchived);
  if (facultyId && !uuidRegex.test(facultyId)) {
    throw new AppError('facultyId phải là UUID hợp lệ.', 400, 'VALIDATION_ERROR');
  }
  let includeArchived = true;
  if (includeArchivedRaw !== undefined) {
    if (includeArchivedRaw !== 'true' && includeArchivedRaw !== 'false') {
      throw new AppError('includeArchived phải là true hoặc false.', 400, 'VALIDATION_ERROR');
    }
    includeArchived = includeArchivedRaw === 'true';
  }
  return { q, facultyId, includeArchived };
};

export const validateCreateFaculty = (body: Record<string, unknown>): SaveFacultyDTO => {
  return z.object({
    code: academicCodeSchema,
    name: z.string().trim().min(2, 'Tên khoa/viện phải từ 2 ký tự.').max(150),
    description: z.string().trim().max(2000).nullable().optional(),
    reason: z.string().trim().max(500).optional(),
  }).strict().parse(body);
};

export const validateUpdateFaculty = (body: Record<string, unknown>): SaveFacultyDTO => {
  const parsed = z.object({
    code: academicCodeSchema.optional(),
    name: z.string().trim().min(2, 'Tên khoa/viện phải từ 2 ký tự.').max(150).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    reason: z.string().trim().max(500).optional(),
  }).strict().parse(body);
  if (parsed.code === undefined && parsed.name === undefined && parsed.description === undefined) {
    throw new AppError('Cần cung cấp ít nhất một trường để cập nhật khoa/viện.', 400, 'VALIDATION_ERROR');
  }
  return parsed;
};

export const validateCreateCourse = (body: Record<string, unknown>): SaveCourseDTO => {
  return z.object({
    code: academicCodeSchema,
    name: z.string().trim().min(2, 'Tên học phần phải từ 2 ký tự.').max(200),
    facultyId: moderationUuidSchema,
    credits: z.number().int().min(0).max(15).default(3),
    description: z.string().trim().max(2000).nullable().optional(),
    reason: z.string().trim().max(500).optional(),
  }).strict().parse(body);
};

export const validateUpdateCourse = (body: Record<string, unknown>): SaveCourseDTO => {
  const parsed = z.object({
    code: academicCodeSchema.optional(),
    name: z.string().trim().min(2, 'Tên học phần phải từ 2 ký tự.').max(200).optional(),
    facultyId: moderationUuidSchema.optional(),
    credits: z.number().int().min(0).max(15).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    reason: z.string().trim().max(500).optional(),
  }).strict().parse(body);
  if (
    parsed.code === undefined &&
    parsed.name === undefined &&
    parsed.facultyId === undefined &&
    parsed.credits === undefined &&
    parsed.description === undefined
  ) {
    throw new AppError('Cần cung cấp ít nhất một trường để cập nhật học phần.', 400, 'VALIDATION_ERROR');
  }
  return parsed;
};

export const validateCreateLecturer = (body: Record<string, unknown>): SaveLecturerDTO => {
  return z.object({
    fullName: z.string().trim().min(2, 'Họ tên giảng viên phải từ 2 ký tự.').max(150),
    email: z.string().trim().email('Email giảng viên không hợp lệ.').max(255).nullable().optional().or(z.literal('').transform(() => null)),
    facultyId: moderationUuidSchema,
    academicTitle: z.string().trim().min(2).max(80).default('Giảng viên'),
    bio: z.string().trim().max(2000).nullable().optional(),
    reason: z.string().trim().max(500).optional(),
  }).strict().parse(body);
};

export const validateUpdateLecturer = (body: Record<string, unknown>): SaveLecturerDTO => {
  const parsed = z.object({
    fullName: z.string().trim().min(2, 'Họ tên giảng viên phải từ 2 ký tự.').max(150).optional(),
    email: z.string().trim().email('Email giảng viên không hợp lệ.').max(255).nullable().optional().or(z.literal('').transform(() => null)),
    facultyId: moderationUuidSchema.optional(),
    academicTitle: z.string().trim().min(2).max(80).optional(),
    bio: z.string().trim().max(2000).nullable().optional(),
    reason: z.string().trim().max(500).optional(),
  }).strict().parse(body);
  if (
    parsed.fullName === undefined &&
    parsed.email === undefined &&
    parsed.facultyId === undefined &&
    parsed.academicTitle === undefined &&
    parsed.bio === undefined
  ) {
    throw new AppError('Cần cung cấp ít nhất một trường để cập nhật giảng viên.', 400, 'VALIDATION_ERROR');
  }
  return parsed;
};

export const validateCatalogArchive = (body: Record<string, unknown>): CatalogArchiveDTO => {
  return z.object({
    reason: z.string().trim().min(5, 'Lý do lưu trữ/khôi phục danh mục phải từ 5 ký tự trở lên.').max(1000),
  }).strict().parse(body);
};

export const validateKarmaHistoryQuery = (query: Record<string, unknown>): KarmaHistoryQuery => ({
  page: parsePage(query.page),
  limit: parseLimit(query.limit, 20, 50),
});

export const validateKarmaLeaderboardQuery = (
  query: Record<string, unknown>
): KarmaLeaderboardQuery => {
  const facultyId = singleQueryString(query.facultyId);
  if (facultyId && !uuidRegex.test(facultyId)) {
    throw new AppError('facultyId phải là UUID hợp lệ.', 400, 'VALIDATION_ERROR');
  }
  return {
    page: parsePage(query.page),
    limit: parseLimit(query.limit, 20, 50),
    facultyId,
  };
};
