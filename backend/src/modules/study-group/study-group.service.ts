import { studyGroupRepository } from './study-group.repository';
import { teammateMatchingService } from './services/teammate-matching.service';
import { groupWorkspaceService } from './services/group-workspace.service';
import { kanbanTaskService } from './services/kanban-task.service';
import { groupStorageService } from './services/group-storage.service';
import {
  ApplyToStudyGroupDTO,
  CreateGroupDocumentDTO,
  CreateKanbanTaskDTO,
  CreateStudyGroupDTO,
  ReviewGroupApplicationDTO,
  StudyGroupFilterQuery,
  UpdateKanbanTaskDTO,
  UpdateStudyGroupDTO,
} from './study-group.types';

export class StudyGroupService {
  async listStudyGroups(filters: StudyGroupFilterQuery, currentUserId?: string) {
    return studyGroupRepository.listStudyGroups(filters, currentUserId);
  }

  async createStudyGroup(leaderId: string, dto: CreateStudyGroupDTO) {
    return teammateMatchingService.createStudyGroup(leaderId, dto);
  }

  async updateStudyGroup(groupId: string, leaderId: string, dto: UpdateStudyGroupDTO) {
    return teammateMatchingService.updateStudyGroup(groupId, leaderId, dto);
  }

  async applyToStudyGroup(groupId: string, applicantId: string, dto: ApplyToStudyGroupDTO) {
    return teammateMatchingService.applyToStudyGroup(groupId, applicantId, dto);
  }

  async reviewApplication(
    groupId: string,
    applicationId: string,
    leaderId: string,
    dto: ReviewGroupApplicationDTO
  ) {
    return teammateMatchingService.reviewApplication(groupId, applicationId, leaderId, dto);
  }

  async getWorkspace(groupId: string, userId: string) {
    return groupWorkspaceService.getWorkspaceData(groupId, userId);
  }

  async leaveGroup(groupId: string, userId: string) {
    return groupWorkspaceService.leaveGroup(groupId, userId);
  }

  async removeMember(groupId: string, leaderId: string, targetUserId: string) {
    return groupWorkspaceService.removeMember(groupId, leaderId, targetUserId);
  }

  async transferLead(groupId: string, currentLeaderId: string, targetUserId: string) {
    return groupWorkspaceService.transferLead(groupId, currentLeaderId, targetUserId);
  }

  async createKanbanTask(groupId: string, userId: string, dto: CreateKanbanTaskDTO) {
    return kanbanTaskService.createTask(groupId, userId, dto);
  }

  async updateKanbanTask(
    groupId: string,
    taskId: string,
    userId: string,
    dto: UpdateKanbanTaskDTO
  ) {
    return kanbanTaskService.updateTask(groupId, taskId, userId, dto);
  }

  async deleteKanbanTask(groupId: string, taskId: string, userId: string) {
    return kanbanTaskService.deleteTask(groupId, taskId, userId);
  }

  async listGroupDocuments(groupId: string, userId: string) {
    return groupStorageService.listGroupDocuments(groupId, userId);
  }

  async uploadGroupDocument(groupId: string, userId: string, dto: CreateGroupDocumentDTO) {
    return groupStorageService.uploadGroupDocument(groupId, userId, dto);
  }

  async deleteGroupDocument(groupId: string, docId: string, userId: string) {
    return groupStorageService.deleteGroupDocument(groupId, docId, userId);
  }
}

export const studyGroupService = new StudyGroupService();
