export const KARMA_RULES = {
  DOCUMENT_UPVOTED: 5,
  ANSWER_ACCEPTED: 15,
  POST_OR_COMMENT_UPVOTED: 2,
  // Retained for Dev 2 compile compatibility; new Kanban task rewards are scheduled for removal in M4.
  KANBAN_TASK_COMPLETED_ON_TIME: 5,
  CONTENT_REMOVED_VIOLATION: -20,
} as const;

// M5-D09: Academic Karma is a contribution recognition badge only.
// No download quotas, custom-group gates, or posting blocks are enforced by Karma points.
export const PRIVILEGE_TIERS = {
  RESTRICTED: {
    minKarma: -9999,
    dailyDownloadLimit: null,
    canCreateCustomGroup: true,
    badgeLabel: 'Thành viên cộng đồng',
  },
  VERIFIED_MEMBER: {
    minKarma: 0,
    dailyDownloadLimit: null,
    canCreateCustomGroup: true,
    badgeLabel: 'Verified Student',
  },
  ACTIVE_CONTRIBUTOR: {
    minKarma: 50,
    dailyDownloadLimit: null,
    canCreateCustomGroup: true,
    badgeLabel: 'Active Contributor',
  },
  TRUSTED_SCHOLAR: {
    minKarma: 150,
    dailyDownloadLimit: null,
    canCreateCustomGroup: true,
    badgeLabel: 'Trusted Scholar',
  },
} as const;
