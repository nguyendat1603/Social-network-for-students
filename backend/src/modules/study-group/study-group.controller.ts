import { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../common/utils/response.util';
import { studyGroupService } from './study-group.service';
import {
  validateApplyToStudyGroup,
  validateCreateGroupDocument,
  validateCreateKanbanTask,
  validateCreateStudyGroup,
  validateReviewApplication,
  validateStudyGroupCourseId,
  validateTransferLead,
  validateUpdateKanbanTask,
  validateUpdateStudyGroup,
} from './study-group.validation';
import { TargetGradeGoal } from './study-group.types';

export class StudyGroupController {
  async listStudyGroups(req: Request, res: Response, next: NextFunction) {
    try {
      const filters = {
        courseId:
          typeof req.query.courseId === 'string' && req.query.courseId.trim()
            ? validateStudyGroupCourseId(req.query.courseId.trim())
            : undefined,
        courseCode:
          typeof req.query.courseCode === 'string' && req.query.courseCode.trim()
            ? req.query.courseCode.trim()
            : undefined,
        targetGrade: (req.query.targetGrade as TargetGradeGoal) || undefined,
        roleName: typeof req.query.roleName === 'string' ? req.query.roleName : undefined,
        onlyRecruiting:
          req.query.onlyRecruiting !== undefined
            ? req.query.onlyRecruiting === 'true'
            : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 20,
      };
      const result = await studyGroupService.listStudyGroups(filters, req.user?.userId);
      sendSuccess(res, result.items, result.meta);
    } catch (error) {
      next(error);
    }
  }

  async createStudyGroup(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const dto = validateCreateStudyGroup(req.body);
      const group = await studyGroupService.createStudyGroup(userId, dto);
      sendSuccess(res, group, null, 201);
    } catch (error) {
      next(error);
    }
  }

  async updateStudyGroup(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const groupId = String(req.params.groupId);
      const dto = validateUpdateStudyGroup(req.body);
      const group = await studyGroupService.updateStudyGroup(groupId, userId, dto);
      sendSuccess(res, group);
    } catch (error) {
      next(error);
    }
  }

  async applyToStudyGroup(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const groupId = String(req.params.groupId);
      const dto = validateApplyToStudyGroup(req.body);
      const application = await studyGroupService.applyToStudyGroup(groupId, userId, dto);
      sendSuccess(res, application, null, 201);
    } catch (error) {
      next(error);
    }
  }

  async reviewApplication(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const groupId = String(req.params.groupId);
      const applicationId = String(req.params.applicationId);
      const dto = validateReviewApplication(req.body);
      const result = await studyGroupService.reviewApplication(
        groupId,
        applicationId,
        userId,
        dto
      );
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  }

  async getWorkspace(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const groupId = String(req.params.groupId);
      const workspace = await studyGroupService.getWorkspace(groupId, userId);
      sendSuccess(res, workspace);
    } catch (error) {
      next(error);
    }
  }

  async leaveGroup(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const groupId = String(req.params.groupId);
      const result = await studyGroupService.leaveGroup(groupId, userId);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  }

  async removeMember(req: Request, res: Response, next: NextFunction) {
    try {
      const leaderId = req.user!.userId;
      const groupId = String(req.params.groupId);
      const memberUserId = String(req.params.memberUserId);
      const result = await studyGroupService.removeMember(groupId, leaderId, memberUserId);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  }

  async transferLead(req: Request, res: Response, next: NextFunction) {
    try {
      const leaderId = req.user!.userId;
      const groupId = String(req.params.groupId);
      const dto = validateTransferLead(req.body);
      const result = await studyGroupService.transferLead(groupId, leaderId, dto.targetUserId);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  }

  async createKanbanTask(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const groupId = String(req.params.groupId);
      const dto = validateCreateKanbanTask(req.body);
      const task = await studyGroupService.createKanbanTask(groupId, userId, dto);
      sendSuccess(res, task, null, 201);
    } catch (error) {
      next(error);
    }
  }

  async updateKanbanTask(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const groupId = String(req.params.groupId);
      const taskId = String(req.params.taskId);
      const dto = validateUpdateKanbanTask(req.body);
      const task = await studyGroupService.updateKanbanTask(groupId, taskId, userId, dto);
      sendSuccess(res, task);
    } catch (error) {
      next(error);
    }
  }

  async deleteKanbanTask(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const groupId = String(req.params.groupId);
      const taskId = String(req.params.taskId);
      const result = await studyGroupService.deleteKanbanTask(groupId, taskId, userId);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  }

  async listGroupDocuments(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const groupId = String(req.params.groupId);
      const docs = await studyGroupService.listGroupDocuments(groupId, userId);
      sendSuccess(res, docs);
    } catch (error) {
      next(error);
    }
  }

  async uploadGroupDocument(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const groupId = String(req.params.groupId);
      const dto = validateCreateGroupDocument(req.body);
      const doc = await studyGroupService.uploadGroupDocument(groupId, userId, dto);
      sendSuccess(res, doc, null, 201);
    } catch (error) {
      next(error);
    }
  }

  async deleteGroupDocument(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const groupId = String(req.params.groupId);
      const docId = String(req.params.docId);
      const result = await studyGroupService.deleteGroupDocument(groupId, docId, userId);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  }
}

export const studyGroupController = new StudyGroupController();
