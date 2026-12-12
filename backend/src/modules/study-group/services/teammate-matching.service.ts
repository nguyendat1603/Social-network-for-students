import { campusRpc } from '../../../common/utils/campus-rpc.util';
import type { ApplyToStudyGroupDTO, CreateStudyGroupDTO, ReviewGroupApplicationDTO, UpdateStudyGroupDTO } from '../study-group.types';
import { realtimeNotificationService } from '../../communication/services/realtime-notification.service';

export function groupCommand<T>(actor: string, group: string | null, action: string, input: object = {}) {
  return campusRpc<T>('campus_group_command', { p_actor: actor, p_group: group, p_action: action, p_input: input });
}

type GroupRow = { name: string; description: string | null };
type ApplicationResult = {
  application: { applicant_id: string; cover_note: string };
  leaderId: string;
  groupName: string;
  roleName: string | null;
};

function groupAliases(row: GroupRow) {
  return { ...row, group_name: row.name, project_topic: row.description };
}

export class TeammateMatchingService {
  async createStudyGroup(leaderId: string, dto: CreateStudyGroupDTO) {
    return groupAliases(await groupCommand<GroupRow>(leaderId, null, 'create', dto));
  }

  async updateStudyGroup(groupId: string, leaderId: string, dto: UpdateStudyGroupDTO) {
    return groupAliases(await groupCommand<GroupRow>(leaderId, groupId, 'update', dto));
  }

  async applyToStudyGroup(groupId: string, applicantId: string, dto: ApplyToStudyGroupDTO) {
    const { application, leaderId, groupName, roleName } =
      await groupCommand<ApplicationResult>(applicantId, groupId, 'apply', dto);
    await realtimeNotificationService.dispatchNotification({
      recipientId: leaderId, actorId: applicantId, type: 'GROUP_INVITE',
      title: 'Đơn ứng tuyển nhóm đồ án mới',
      body: `Có ứng viên mới đăng ký vị trí ${roleName} trong nhóm "${groupName}".`,
      referenceUrl: `/study-groups/${groupId}/workspace`,
    }).catch(() => null);
    return { ...application, cover_letter: application.cover_note };
  }

  async reviewApplication(groupId: string, applicationId: string, leaderId: string, dto: ReviewGroupApplicationDTO) {
    const { application, groupName } =
      await groupCommand<ApplicationResult>(leaderId, groupId, 'review', { ...dto, applicationId });
    const approved = dto.status === 'APPROVED';
    await realtimeNotificationService.dispatchNotification({
      recipientId: application.applicant_id, actorId: leaderId, type: 'APPLICATION_STATUS',
      title: 'Cập nhật kết quả ứng tuyển nhóm đồ án',
      body: approved ? `Bạn đã trở thành thành viên của nhóm "${groupName}".` : `Đơn ứng tuyển vào nhóm "${groupName}" chưa phù hợp lần này.`,
      referenceUrl: approved ? `/study-groups/${groupId}/workspace` : '/study-groups',
    }).catch(() => null);
    return { ...application, cover_letter: application.cover_note };
  }
}

export const teammateMatchingService = new TeammateMatchingService();
