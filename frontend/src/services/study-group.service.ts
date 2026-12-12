import { apiRequest, apiRequestWithMeta } from './api.client';
import {
  GroupApplicationItem,
  GroupDocumentItem,
  GroupWorkspaceData,
  KanbanTaskItem,
  KanbanTaskStatus,
  StudyGroupItem,
  StudyGroupPaginationMeta,
  TargetGradeGoal,
} from '../types/study-group.types';

export interface StudyGroupListParams {
  courseId?: string | number;
  courseCode?: string;
  targetGrade?: TargetGradeGoal;
  roleName?: string;
  onlyRecruiting?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

function buildGroupQuery(params?: StudyGroupListParams): string {
  const qs = new URLSearchParams();
  if (params?.courseId) qs.set('courseId', String(params.courseId));
  if (params?.courseCode) qs.set('courseCode', params.courseCode);
  if (params?.targetGrade) qs.set('targetGrade', params.targetGrade);
  if (params?.roleName) qs.set('roleName', params.roleName);
  if (params?.onlyRecruiting !== undefined) {
    qs.set('onlyRecruiting', String(params.onlyRecruiting));
  }
  if (params?.search) qs.set('search', params.search);
  if (params?.page && params.page > 1) qs.set('page', String(params.page));
  if (params?.limit) qs.set('limit', String(params.limit));
  return qs.toString() ? `?${qs.toString()}` : '';
}

export const studyGroupService = {
  listStudyGroups(params?: StudyGroupListParams) {
    return apiRequest<StudyGroupItem[]>(`/study-groups${buildGroupQuery(params)}`);
  },

  async listStudyGroupsWithMeta(params?: StudyGroupListParams): Promise<{
    items: StudyGroupItem[];
    meta: StudyGroupPaginationMeta | null;
  }> {
    const res = await apiRequestWithMeta<StudyGroupItem[]>(
      `/study-groups${buildGroupQuery(params)}`
    );
    const meta = res.meta
      ? {
          page: Number(res.meta.page || params?.page || 1),
          limit: Number(res.meta.limit || params?.limit || 20),
          total: Number(res.meta.total ?? res.data.length),
        }
      : null;
    return { items: res.data, meta };
  },

  createStudyGroup(payload: {
    courseId: string | number;
    semester: string;
    groupName: string;
    projectTopic?: string;
    targetGrade: TargetGradeGoal;
    maxMembers: number;
    slots: Array<{
      roleName: string;
      requiredSkills: string[];
      quantityNeeded: number;
    }>;
  }) {
    return apiRequest<StudyGroupItem>('/study-groups', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateStudyGroup(
    groupId: string,
    payload: {
      groupName?: string;
      projectTopic?: string | null;
      targetGrade?: TargetGradeGoal;
      maxMembers?: number;
      isRecruiting?: boolean;
      slots?: Array<{
        roleName: string;
        requiredSkills: string[];
        quantityNeeded: number;
      }>;
    }
  ) {
    return apiRequest<StudyGroupItem>(`/study-groups/${groupId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  applyToStudyGroup(
    groupId: string,
    payload: {
      slotId: string;
      coverLetter: string;
      portfolioUrl?: string;
    }
  ) {
    return apiRequest<GroupApplicationItem>(`/study-groups/${groupId}/apply`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  reviewApplication(
    groupId: string,
    applicationId: string,
    status: 'APPROVED' | 'REJECTED'
  ) {
    return apiRequest<GroupApplicationItem>(
      `/study-groups/${groupId}/applications/${applicationId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    );
  },

  getWorkspace(groupId: string) {
    return apiRequest<GroupWorkspaceData>(`/study-groups/${groupId}/workspace`);
  },

  leaveGroup(groupId: string) {
    return apiRequest<{ left: boolean; groupId: string }>(
      `/study-groups/${groupId}/leave`,
      {
        method: 'POST',
      }
    );
  },

  removeMember(groupId: string, memberUserId: string) {
    return apiRequest<{
      removed: boolean;
      groupId: string;
      removedUserId: string;
    }>(`/study-groups/${groupId}/members/${memberUserId}`, {
      method: 'DELETE',
    });
  },

  transferLead(groupId: string, targetUserId: string) {
    return apiRequest<{
      transferred: boolean;
      groupId: string;
      previousLeaderId: string;
      newLeaderId: string;
    }>(`/study-groups/${groupId}/transfer-lead`, {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    });
  },

  createKanbanTask(
    groupId: string,
    payload: {
      title: string;
      description?: string;
      assigneeId?: string | null;
      dueDate?: string | null;
      status?: KanbanTaskStatus;
    }
  ) {
    return apiRequest<KanbanTaskItem>(`/study-groups/${groupId}/tasks`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateKanbanTask(
    groupId: string,
    taskId: string,
    payload: {
      title?: string;
      description?: string;
      status?: KanbanTaskStatus;
      assigneeId?: string | null;
      dueDate?: string | null;
      positionOrder?: number;
    }
  ) {
    return apiRequest<KanbanTaskItem>(
      `/study-groups/${groupId}/tasks/${taskId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  deleteKanbanTask(groupId: string, taskId: string) {
    return apiRequest<{ deleted: boolean }>(
      `/study-groups/${groupId}/tasks/${taskId}`,
      {
        method: 'DELETE',
      }
    );
  },

  uploadGroupDocument(
    groupId: string,
    payload: {
      title: string;
      fileUrl: string;
      fileName?: string;
      fileSizeBytes?: number;
    }
  ) {
    return apiRequest<GroupDocumentItem>(`/study-groups/${groupId}/documents`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteGroupDocument(groupId: string, docId: string) {
    return apiRequest<{
      deleted: boolean;
      id: string;
      externalFileNote?: string;
    }>(`/study-groups/${groupId}/documents/${docId}`, {
      method: 'DELETE',
    });
  },
};
