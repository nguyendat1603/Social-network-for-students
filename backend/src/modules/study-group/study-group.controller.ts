import { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../common/utils/response.util';
import { studyGroupService } from './study-group.service';
import {
  validateApplyToStudyGroup,
  validateCreateGroupDocument,
  validateCreateKanbanTask,
  validateCreateStudyGroup,
  validateReviewApplication,
  validateTransferLead,
  validateUpdateKanbanTask,
  validateUpdateStudyGroup,
} from './study-group.validation';
import { TargetGradeGoal } from './study-group.types';
import { inputRecord, queryInt, queryText, UUID_INPUT } from '../../common/utils/request-input.util';

export class StudyGroupController {
  async listStudyGroups(req: Request, res: Response, next: NextFunction) {
    try {
      const filters = {
        courseId: queryText(req.query.courseId, 36, UUID_INPUT),
        courseCode: queryText(req.query.courseCode, 20, /^[A-Z0-9][A-Z0-9._-]*$/i),
        targetGrade: queryText(req.query.targetGrade, 4, /^(A\+?|B\+|PASS)$/) as TargetGradeGoal | undefined,
        roleName: queryText(req.query.roleName, 80),
        onlyRecruiting:
          req.query.onlyRecruiting !== undefined
            ? queryText(req.query.onlyRecruiting, 5, /^(true|false)$/) === 'true'
            : undefined,
        search: queryText(req.query.search, 200),
        page: queryInt(req.query.page, 1, 1_000_000),
        limit: queryInt(req.query.limit, 20, 50),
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
      const dto = validateCreateStudyGroup(inputRecord(req.body));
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
      const dto = validateUpdateStudyGroup(inputRecord(req.body));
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
      const dto = validateApplyToStudyGroup(inputRecord(req.body));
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
      const dto = validateReviewApplication(inputRecord(req.body));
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
      const dto = validateTransferLead(inputRecord(req.body));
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
      const dto = validateCreateKanbanTask(inputRecord(req.body));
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
      const dto = validateUpdateKanbanTask(inputRecord(req.body));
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
      const dto = validateCreateGroupDocument(inputRecord(req.body));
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
