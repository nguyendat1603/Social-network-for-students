import { campusRpc } from '../../../common/utils/campus-rpc.util';

export class DirectMessageService {
  getOrCreateDirectConversation(currentUserId: string, targetUserId: string, initialMessage?: string) {
    return campusRpc('campus_direct', { p_actor: currentUserId, p_target: targetUserId, p_message: initialMessage ?? null });
  }
}

export const directMessageService = new DirectMessageService();
