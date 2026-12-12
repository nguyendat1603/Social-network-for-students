import { PRIVILEGE_TIERS } from '../../../common/constants/karma-rules.constant';
import { AppError } from '../../../common/errors/app.error';
import { communityRpc } from '../../feed/feed.repository';
import { moderationRpc } from '../moderation.rpc';
import {
  KarmaHistoryQuery,
  KarmaLeaderboardItem,
  KarmaLeaderboardQuery,
  KarmaLedgerItem,
  KarmaSummaryResponse,
  PaginationMeta,
} from '../moderation.types';

export class AcademicKarmaService {
  /**
   * Preserved shared contract for Developer 1 & Developer 2.
   * Atomically inserts into `karma_ledger` (deduplicated via uq_karma_ledger_event)
   * and updates `users.karma_points` in a single PostgreSQL transaction.
   */
  async recordKarmaTransaction(params: {
    userId: string;
    actorUserId?: string;
    actionType: string;
    pointsDelta: number;
    referenceType: string;
    referenceId: string;
  }): Promise<void> {
    if (params.pointsDelta > 0 && params.actorUserId && params.actorUserId === params.userId) {
      return;
    }

    await communityRpc<number>('m2_record_karma', {
      p_user: params.userId,
      p_actor: params.actorUserId ?? null,
      p_action: params.actionType,
      p_delta: params.pointsDelta,
      p_type: params.referenceType,
      p_ref: params.referenceId,
    });
  }

  /**
   * M5-D09: Badge recognition only — never imposes daily download limits or group creation blocks.
   */
  getTierForKarma(karmaPoints: number) {
    if (karmaPoints < 0) return PRIVILEGE_TIERS.RESTRICTED;
    if (karmaPoints >= PRIVILEGE_TIERS.TRUSTED_SCHOLAR.minKarma) {
      return PRIVILEGE_TIERS.TRUSTED_SCHOLAR;
    }
    if (karmaPoints >= PRIVILEGE_TIERS.ACTIVE_CONTRIBUTOR.minKarma) {
      return PRIVILEGE_TIERS.ACTIVE_CONTRIBUTOR;
    }
    return PRIVILEGE_TIERS.VERIFIED_MEMBER;
  }

  async getMyKarmaSummary(
    userId: string,
    query: KarmaHistoryQuery = {}
  ): Promise<KarmaSummaryResponse> {
    return moderationRpc<KarmaSummaryResponse>('m5_karma_summary', {
      p_user: userId,
      p_page: query.page ?? 1,
      p_limit: query.limit ?? 20,
    });
  }

  async getMyKarmaHistory(
    userId: string,
    query: KarmaHistoryQuery = {}
  ): Promise<{ items: KarmaLedgerItem[]; meta: PaginationMeta }> {
    const summary = await this.getMyKarmaSummary(userId, query);
    return summary.history ?? {
      items: summary.recentTransactions,
      meta: { page: query.page ?? 1, limit: query.limit ?? 20, total: summary.stats.transactionsCount },
    };
  }

  async getKarmaLeaderboard(
    query: KarmaLeaderboardQuery
  ): Promise<{ items: KarmaLeaderboardItem[]; meta: PaginationMeta }> {
    return moderationRpc<{ items: KarmaLeaderboardItem[]; meta: PaginationMeta }>(
      'm5_karma_leaderboard',
      {
        p_faculty: query.facultyId ?? null,
        p_page: query.page ?? 1,
        p_limit: query.limit ?? 20,
      }
    );
  }

  /**
   * M5-D09: Bulk/historical Karma recalculation is retired to protect historical ledger balances.
   */
  async recalculateKarmaForUser(_userId: string): Promise<never> {
    throw new AppError(
      'Tính năng tính lại điểm Karma lịch sử đã được vô hiệu hóa để bảo toàn số dư sổ cái.',
      410,
      'FEATURE_RETIRED'
    );
  }

  async recalculateAllKarma(): Promise<never> {
    throw new AppError(
      'Tính năng tính lại điểm Karma hàng loạt đã được vô hiệu hóa để bảo toàn số dư sổ cái.',
      410,
      'FEATURE_RETIRED'
    );
  }
}

export const academicKarmaService = new AcademicKarmaService();
