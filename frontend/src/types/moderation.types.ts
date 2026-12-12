export type ReportReasonCode =
  | 'LEAKED_EXAM'
  | 'SCAM_HOUSING'
  | 'HARASSMENT_TOXIC'
  | 'COPYRIGHT_WRONG_DOC'
  | 'SPAM';

export type AcademicReportTargetType =
  | 'POST'
  | 'COMMENT'
  | 'DOCUMENT'
  | 'COURSE_REVIEW';

export type ReportTargetType =
  | AcademicReportTargetType
  | 'MARKETPLACE_ITEM'
  | 'HOUSING_LISTING';

export type ReportStatus = 'PENDING' | 'RESOLVED_REMOVED' | 'RESOLVED_DISMISSED';

export type AuditScope =
  | 'MODERATION'
  | 'USER_SANCTION'
  | 'IDENTITY_TRACE'
  | 'CATALOG'
  | 'SETTINGS';

export type ModerationActionType =
  | 'AUTO_HIDE'
  | 'HIDE_CONTENT'
  | 'RESTORE_CONTENT'
  | 'DELETE_CONTENT'
  | 'WARN'
  | 'TEMPORARY_BAN'
  | 'PERMANENT_BAN'
  | 'RESTORE_USER'
  | 'SUSPENSION_EXPIRED'
  | 'ARCHIVE_LEGACY_REPORT';

export type SanctionActionType = 'WARN' | 'TEMPORARY_BAN' | 'PERMANENT_BAN';
export type SanctionDurationDays = 1 | 7 | 30;
export type AccountStatus = 'ACTIVE' | 'WARNED' | 'SUSPENDED' | 'BANNED';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
}

export interface SubmitReportPayload {
  targetType: AcademicReportTargetType;
  targetId: string;
  reasonCode: ReportReasonCode;
  description?: string;
}

export interface ResolveReportPayload {
  status: 'RESOLVED_REMOVED' | 'RESOLVED_DISMISSED';
  actionTaken?: ModerationActionType;
  sanctionTargetUser?: boolean;
  reason?: string;
}

export interface DirectContentModerationPayload {
  action: 'HIDE_CONTENT' | 'RESTORE_CONTENT' | 'DELETE_CONTENT';
  reason: string;
}

export interface TraceAnonymousPayload {
  targetType: 'POST' | 'COMMENT' | 'COURSE_REVIEW';
  targetId: string;
  reason: string;
}

export interface TracedAnonymousAuthorResponse {
  auditLogId: string;
  targetType: 'POST' | 'COMMENT' | 'COURSE_REVIEW';
  targetId: string;
  tracedAt: string;
  author: {
    userId: string;
    fullName: string;
    email: string;
    studentCode: string | null;
    role: 'UNVERIFIED_USER' | 'VERIFIED_STUDENT' | 'MODERATOR' | 'ADMIN';
    accountStatus: AccountStatus;
    isVerifiedStudent: boolean;
    karmaPoints: number;
  };
}

export interface ExecuteActionPayload {
  targetUserId?: string | null;
  targetType: ReportTargetType | 'USER';
  targetId: string;
  actionTaken: ModerationActionType;
  reason: string;
  expiresAt?: string | null;
  durationDays?: SanctionDurationDays | null;
  deductKarma?: boolean;
}

export interface KarmaLedgerItem {
  id: string;
  user_id: string;
  action_type: string;
  points_delta: number;
  reference_type: string;
  reference_id: string;
  created_at: string;
}

export interface KarmaBreakdown {
  acceptedAnswers: { count: number; points: number };
  positiveVotes: { count: number; points: number };
  documentUpvotes: { count: number; points: number };
  violationRemovals: { count: number; points: number };
  historicalOther: { count: number; points: number };
}

export interface KarmaSummaryResponse {
  currentKarma: number;
  tier: {
    tierCode: string;
    badgeLabel: string;
    dailyDownloadLimit: number | null;
    canCreateCustomGroup: boolean;
    nextTierPoints: number | null;
  };
  stats: {
    totalEarned: number;
    totalDeducted: number;
    transactionsCount: number;
    breakdown?: KarmaBreakdown;
  };
  recentTransactions: KarmaLedgerItem[];
  history?: {
    items: KarmaLedgerItem[];
    meta: PaginationMeta;
  };
}

export interface UserPrivilegesResponse {
  userId: string;
  karmaPoints: number;
  tierCode: string;
  badgeLabel: string;
  isRestricted: boolean;
  dailyDownloadLimit: number | null;
  downloadsUsedToday: number;
  remainingDownloadsToday: number | null;
  canCreateCustomGroup: boolean;
  canPost: boolean;
  karmaRestrictionsRetired?: boolean;
}

export interface KarmaLeaderboardItem {
  rank: number;
  userId: string;
  fullName: string;
  avatarUrl?: string | null;
  major?: string | null;
  facultyId?: string | null;
  facultyName?: string | null;
  karmaPoints: number;
  badgeLabel: string;
}

export interface ContentReportItem {
  id: string;
  reporter_id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason_code: ReportReasonCode;
  description?: string | null;
  status: ReportStatus;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  reporter?: {
    id: string;
    full_name: string;
    avatar_url?: string | null;
    is_verified_student: boolean;
  } | null;
}

export interface ModerationQueueItem {
  target_type: ReportTargetType;
  target_id: string;
  report_count: number;
  unique_reporters_count: number;
  latest_reason: ReportReasonCode;
  latest_reported_at: string;
  reports: ContentReportItem[];
  target_content?: {
    title?: string;
    content?: string | null;
    post_id?: string;
    author_id?: string | null;
    author_name?: string | null;
    is_anonymous?: boolean;
    can_trace_anonymous?: boolean;
    owner_removed?: boolean;
    status?: string;
  } | null;
}

export interface ModerationActionItem {
  id: string;
  moderator_id?: string | null;
  target_user_id?: string | null;
  target_type: ReportTargetType | 'USER';
  target_id: string;
  action_taken: ModerationActionType | string;
  reason: string;
  expires_at?: string | null;
  created_at: string;
  is_anonymous_target?: boolean;
  moderator?: {
    id: string;
    full_name: string;
  } | null;
  target_user?: {
    id: string;
    full_name: string;
    karma_points?: number;
  } | null;
}

export interface AdminAuditLogItem {
  id: string;
  actor_id: string | null;
  actor_type: 'ADMIN' | 'MODERATOR' | 'SYSTEM';
  scope: AuditScope;
  action: string;
  target_type: string;
  target_id: string;
  target_user_id: string | null;
  is_anonymous_target: boolean;
  reason: string;
  result: 'SUCCESS' | 'NOOP' | 'DENIED';
  metadata: Record<string, unknown>;
  created_at: string;
  actor: {
    id: string;
    full_name: string;
    role: string;
  } | null;
  target_user: {
    id: string;
    full_name: string;
    role: string;
    status: AccountStatus;
  } | null;
}

export interface AdminUserItem {
  id: string;
  email: string;
  role: 'UNVERIFIED_USER' | 'VERIFIED_STUDENT' | 'MODERATOR' | 'ADMIN';
  status: AccountStatus;
  isVerifiedStudent: boolean;
  verifiedAt: string | null;
  karmaPoints: number;
  fullName: string;
  studentCode: string | null;
  faculty: { id: string; code: string; name: string } | null;
  suspendedUntil: string | null;
  sanctionReason: string | null;
  sanctionUpdatedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  activeSessionCount: number;
  canWarn: boolean;
  canSuspend: boolean;
  canBan: boolean;
  canRestore: boolean;
}

export interface AutoModSettingItem {
  id: string;
  reason_code: ReportReasonCode;
  threshold_count: number;
  action_to_take: string;
  is_enabled: boolean;
  updated_at: string;
  is_retired?: boolean;
}

export interface AdminFacultyItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  archivedAt: string | null;
  archiveReason: string | null;
  isArchived: boolean;
  activeCoursesCount: number;
  activeLecturersCount: number;
  updatedAt: string;
}

export interface AdminCourseItem {
  id: string;
  code: string;
  name: string;
  facultyId: string;
  facultyCode: string;
  facultyName: string;
  facultyArchived: boolean;
  credits: number;
  description: string | null;
  archivedAt: string | null;
  archiveReason: string | null;
  isArchived: boolean;
  updatedAt: string;
}

export interface AdminLecturerItem {
  id: string;
  fullName: string;
  email: string | null;
  facultyId: string;
  facultyCode: string;
  facultyName: string;
  facultyArchived: boolean;
  academicTitle: string;
  bio: string | null;
  archivedAt: string | null;
  archiveReason: string | null;
  isArchived: boolean;
  updatedAt: string;
}

export interface AdminCatalogResponse {
  faculties: AdminFacultyItem[];
  courses: AdminCourseItem[];
  lecturers: AdminLecturerItem[];
}
