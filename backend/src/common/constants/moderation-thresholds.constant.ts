export const REPORT_REASON_CODES = {
  LEAKED_EXAM: 'LEAKED_EXAM',
  SCAM_HOUSING: 'SCAM_HOUSING',
  HARASSMENT_TOXIC: 'HARASSMENT_TOXIC',
  COPYRIGHT_WRONG_DOC: 'COPYRIGHT_WRONG_DOC',
  SPAM: 'SPAM',
} as const;

export const ACTIVE_REPORT_REASON_CODES = [
  'LEAKED_EXAM',
  'HARASSMENT_TOXIC',
  'COPYRIGHT_WRONG_DOC',
  'SPAM',
] as const;

export type ReportReasonCode =
  (typeof REPORT_REASON_CODES)[keyof typeof REPORT_REASON_CODES];

export type ActiveReportReasonCode =
  (typeof ACTIVE_REPORT_REASON_CODES)[number];

export const MODERATION_THRESHOLDS: Record<ReportReasonCode, number> = {
  LEAKED_EXAM: 3,
  SCAM_HOUSING: 3,
  HARASSMENT_TOXIC: 5,
  COPYRIGHT_WRONG_DOC: 5,
  SPAM: 5,
};

export const REPORT_TARGET_TYPES = {
  POST: 'POST',
  COMMENT: 'COMMENT',
  DOCUMENT: 'DOCUMENT',
  COURSE_REVIEW: 'COURSE_REVIEW',
  MARKETPLACE_ITEM: 'MARKETPLACE_ITEM',
  HOUSING_LISTING: 'HOUSING_LISTING',
} as const;

export const ACTIVE_REPORT_TARGET_TYPES = [
  'POST',
  'COMMENT',
  'DOCUMENT',
  'COURSE_REVIEW',
] as const;

export type ReportTargetType =
  (typeof REPORT_TARGET_TYPES)[keyof typeof REPORT_TARGET_TYPES];

export type ActiveReportTargetType =
  (typeof ACTIVE_REPORT_TARGET_TYPES)[number];

// Legacy values stay readable in reports/logs, never new contribution targets.
export function isRetiredContentTarget(targetType: string): boolean {
  return targetType === 'MARKETPLACE_ITEM' || targetType === 'HOUSING_LISTING';
}

export const MODERATION_ACTION_TYPES = {
  AUTO_HIDE: 'AUTO_HIDE',
  HIDE_CONTENT: 'HIDE_CONTENT',
  RESTORE_CONTENT: 'RESTORE_CONTENT',
  DELETE_CONTENT: 'DELETE_CONTENT',
  WARN: 'WARN',
  TEMPORARY_BAN: 'TEMPORARY_BAN',
  PERMANENT_BAN: 'PERMANENT_BAN',
  RESTORE_USER: 'RESTORE_USER',
  SUSPENSION_EXPIRED: 'SUSPENSION_EXPIRED',
  ARCHIVE_LEGACY_REPORT: 'ARCHIVE_LEGACY_REPORT',
} as const;

export type ModerationActionType =
  (typeof MODERATION_ACTION_TYPES)[keyof typeof MODERATION_ACTION_TYPES];

export const SANCTION_DURATIONS_DAYS = [1, 7, 30] as const;
export type SanctionDurationDays = (typeof SANCTION_DURATIONS_DAYS)[number];
