export const REPORT_REASON_CODES = {
  LEAKED_EXAM: 'LEAKED_EXAM',
  SCAM_HOUSING: 'SCAM_HOUSING',
  HARASSMENT_TOXIC: 'HARASSMENT_TOXIC',
  COPYRIGHT_WRONG_DOC: 'COPYRIGHT_WRONG_DOC',
  SPAM: 'SPAM',
} as const;

export type ReportReasonCode =
  (typeof REPORT_REASON_CODES)[keyof typeof REPORT_REASON_CODES];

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

export type ReportTargetType =
  (typeof REPORT_TARGET_TYPES)[keyof typeof REPORT_TARGET_TYPES];

// Legacy values stay readable in reports/logs, never new contribution targets.
export function isRetiredContentTarget(targetType: string): boolean {
  return targetType === 'MARKETPLACE_ITEM' || targetType === 'HOUSING_LISTING';
}

export const MODERATION_ACTION_TYPES = {
  AUTO_HIDE: 'AUTO_HIDE',
  DELETE_CONTENT: 'DELETE_CONTENT',
  WARN: 'WARN',
  TEMPORARY_BAN: 'TEMPORARY_BAN',
  PERMANENT_BAN: 'PERMANENT_BAN',
} as const;

export type ModerationActionType =
  (typeof MODERATION_ACTION_TYPES)[keyof typeof MODERATION_ACTION_TYPES];
