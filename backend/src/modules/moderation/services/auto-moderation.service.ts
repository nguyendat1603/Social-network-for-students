import {
  ReportReasonCode,
  ReportTargetType,
  isRetiredContentTarget,
} from '../../../common/constants/moderation-thresholds.constant';

export class AutoModerationService {
  /**
   * M5-D02: Automatic hiding for all active academic target types
   * (POST, COMMENT, COURSE_REVIEW, DOCUMENT) is executed atomically inside
   * the PostgreSQL `m2_submit_report` transaction with root-row locking,
   * distinct verified reporter counting, and mandatory SYSTEM audit recording.
   *
   * Retired targets and out-of-band sweeps are intentional no-ops so legacy
   * callers cannot bypass locks or create duplicate auto-hide events.
   */
  async checkAndTriggerAutoModeration(
    targetType: ReportTargetType,
    _targetId: string,
    _reasonCode: ReportReasonCode
  ): Promise<{ autoHidden: boolean; reportsCount: number }> {
    if (isRetiredContentTarget(targetType)) {
      return { autoHidden: false, reportsCount: 0 };
    }
    return { autoHidden: false, reportsCount: 0 };
  }
}

export const autoModerationService = new AutoModerationService();
