import { AppError } from '../../../common/errors/app.error';
import { moderationRpc } from '../moderation.rpc';

export interface UserPrivilegesDTO {
  userId: string;
  karmaPoints: number;
  tierCode: string;
  badgeLabel: string;
  isRestricted: boolean;
  dailyDownloadLimit: null;
  downloadsUsedToday: number;
  remainingDownloadsToday: null;
  canCreateCustomGroup: boolean;
  canPost: boolean;
  karmaRestrictionsRetired: boolean;
}

export class PrivilegeUnlockService {
  /**
   * M5-D09: Academic Karma is contribution recognition only.
   * Academic participation is gated by live account status and student verification,
   * never by Karma points, daily download quotas, or tier-based group limits.
   */
  async getUserPrivileges(userId: string): Promise<UserPrivilegesDTO> {
    return moderationRpc<UserPrivilegesDTO>('m5_user_privileges', {
      p_user: userId,
    });
  }

  private async assertAccountEligibleForAcademicAction(userId: string) {
    const priv = await this.getUserPrivileges(userId);
    if (priv.isRestricted) {
      throw new AppError('Tài khoản đang bị đình chỉ hoặc đã bị khóa.', 403, 'ACCOUNT_RESTRICTED');
    }
    if (!priv.canPost) {
      throw new AppError(
        'Chỉ sinh viên đã xác minh email HUST mới có thể thực hiện thao tác này.',
        403,
        'VERIFIED_STUDENT_REQUIRED'
      );
    }
  }

  async assertCanPost(userId: string) {
    await this.assertAccountEligibleForAcademicAction(userId);
  }

  async assertCanDownloadDocument(userId: string) {
    await this.assertAccountEligibleForAcademicAction(userId);
  }

  async assertCanCreateCustomGroup(userId: string) {
    await this.assertAccountEligibleForAcademicAction(userId);
  }
}

export const privilegeUnlockService = new PrivilegeUnlockService();
