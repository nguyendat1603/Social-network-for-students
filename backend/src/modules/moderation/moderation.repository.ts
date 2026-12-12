import { moderationRpc } from './moderation.rpc';

export class ModerationRepository {
  async getAutoModSettings(actorId: string) {
    return moderationRpc<Array<Record<string, unknown>>>('m5_get_auto_mod_settings', {
      p_actor: actorId,
    });
  }

  async updateAutoModSetting(
    actorId: string,
    reasonCode: string,
    thresholdCount: number,
    isEnabled: boolean,
    reason?: string
  ) {
    return moderationRpc<Record<string, unknown>>('m5_update_auto_mod_setting', {
      p_actor: actorId,
      p_reason_code: reasonCode,
      p_threshold: thresholdCount,
      p_enabled: isEnabled,
      p_reason: reason ?? null,
    });
  }
}

export const moderationRepository = new ModerationRepository();
