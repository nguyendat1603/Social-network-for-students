import { campusRpc } from '../../../common/utils/campus-rpc.util';
import { groupCommand } from './teammate-matching.service';

export class GroupWorkspaceService {
  getWorkspaceData(groupId: string, userId: string) {
    return campusRpc('campus_workspace', { p_actor: userId, p_group: groupId, p_docs_only: false });
  }

  leaveGroup(groupId: string, userId: string) {
    return groupCommand(userId, groupId, 'leave');
  }

  removeMember(groupId: string, leaderId: string, targetUserId: string) {
    return groupCommand(leaderId, groupId, 'remove', { targetUserId });
  }

  transferLead(groupId: string, leaderId: string, targetUserId: string) {
    return groupCommand(leaderId, groupId, 'transfer', { targetUserId });
  }
}

export const groupWorkspaceService = new GroupWorkspaceService();
