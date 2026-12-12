import { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../common/utils/response.util';
import { AppError } from '../../common/errors/app.error';
import { moderationService } from './moderation.service';
import {
  validateAdminUserListQuery,
  validateAuditLogsQuery,
  validateCatalogArchive,
  validateCatalogListQuery,
  validateCreateCourse,
  validateCreateFaculty,
  validateCreateLecturer,
  validateDirectContentModeration,
  validateExecuteModerationAction,
  validateKarmaHistoryQuery,
  validateKarmaLeaderboardQuery,
  validateModerationQueueQuery,
  validateResolveReport,
  validateRestoreUser,
  validateSanctionUser,
  validateSubmitReport,
  validateTraceAnonymousAuthor,
  validateUpdateAutoModSetting,
  validateUpdateCourse,
  validateUpdateFaculty,
  validateUpdateLecturer,
} from './moderation.validation';

export class ModerationController {
  async getMyKarma(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const query = validateKarmaHistoryQuery(req.query as Record<string, unknown>);
      const data = await moderationService.getMyKarma(userId, query);
      sendSuccess(res, data, data.history?.meta ?? null);
    } catch (error) {
      next(error);
    }
  }

  async getMyKarmaHistory(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const query = validateKarmaHistoryQuery(req.query as Record<string, unknown>);
      const { items, meta } = await moderationService.getMyKarmaHistory(userId, query);
      sendSuccess(res, items, meta);
    } catch (error) {
      next(error);
    }
  }

  async getMyPrivileges(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const data = await moderationService.getMyPrivileges(userId);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async getLeaderboard(req: Request, res: Response, next: NextFunction) {
    try {
      const query = validateKarmaLeaderboardQuery(req.query as Record<string, unknown>);
      const { items, meta } = await moderationService.getLeaderboard(query);
      sendSuccess(res, items, meta);
    } catch (error) {
      next(error);
    }
  }

  async submitReport(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.userId;
      const dto = validateSubmitReport(req.body);
      const data = await moderationService.submitReport(userId, dto);
      sendSuccess(res, data, null, 201);
    } catch (error) {
      next(error);
    }
  }

  async getModerationQueue(req: Request, res: Response, next: NextFunction) {
    try {
      const actorId = req.user!.userId;
      const query = validateModerationQueueQuery(req.query as Record<string, unknown>);
      const { items, total, page, limit } = await moderationService.getModerationQueue(actorId, query);
      sendSuccess(res, items, { total, page, limit });
    } catch (error) {
      next(error);
    }
  }

  async resolveReports(req: Request, res: Response, next: NextFunction) {
    try {
      const moderatorId = req.user!.userId;
      const targetType = String(req.params.targetType);
      const targetId = String(req.params.targetId);
      const dto = validateResolveReport(req.body);
      const data = await moderationService.resolveReports(moderatorId, targetType, targetId, dto);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async moderateContent(req: Request, res: Response, next: NextFunction) {
    try {
      const moderatorId = req.user!.userId;
      const targetType = String(req.params.targetType);
      const targetId = String(req.params.targetId);
      const dto = validateDirectContentModeration(req.body);
      const data = await moderationService.moderateContent(moderatorId, targetType, targetId, dto);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async traceAnonymousAuthor(req: Request, res: Response, next: NextFunction) {
    try {
      res.set('Cache-Control', 'private, no-store');
      res.set('Pragma', 'no-cache');
      const moderatorId = req.user!.userId;
      const dto = validateTraceAnonymousAuthor(req.body);
      const data = await moderationService.traceAnonymousAuthor(moderatorId, dto);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async executeDirectAction(req: Request, res: Response, next: NextFunction) {
    try {
      const moderatorId = req.user!.userId;
      const userRole = req.user!.role;
      const dto = validateExecuteModerationAction(req.body);
      if (dto.actionTaken === 'PERMANENT_BAN' && userRole !== 'ADMIN') {
        throw new AppError('Chỉ quản trị viên có quyền khóa tài khoản vĩnh viễn.', 403, 'FORBIDDEN_ROLE');
      }
      if (dto.targetUserId && dto.targetUserId === moderatorId) {
        throw new AppError('Không thể tự áp dụng chế tài lên chính tài khoản của bạn.', 403, 'SELF_SANCTION_FORBIDDEN');
      }
      const data = await moderationService.executeDirectAction(moderatorId, dto);
      sendSuccess(res, data, null, 201);
    } catch (error) {
      next(error);
    }
  }

  async listModerationActions(req: Request, res: Response, next: NextFunction) {
    try {
      const actorId = req.user!.userId;
      const query = validateKarmaHistoryQuery(req.query as Record<string, unknown>);
      const { items, meta } = await moderationService.listModerationActions(
        actorId,
        query.page ?? 1,
        query.limit ?? 50
      );
      sendSuccess(res, items, meta);
    } catch (error) {
      next(error);
    }
  }

  async listAuditLogs(req: Request, res: Response, next: NextFunction) {
    try {
      const actorId = req.user!.userId;
      const query = validateAuditLogsQuery(req.query as Record<string, unknown>);
      const { items, meta } = await moderationService.listAuditLogs(actorId, query);
      sendSuccess(res, items, meta);
    } catch (error) {
      next(error);
    }
  }

  async listUsers(req: Request, res: Response, next: NextFunction) {
    try {
      const actorId = req.user!.userId;
      const query = validateAdminUserListQuery(req.query as Record<string, unknown>);
      const { items, meta } = await moderationService.listUsers(actorId, query);
      sendSuccess(res, items, meta);
    } catch (error) {
      next(error);
    }
  }

  async sanctionUser(req: Request, res: Response, next: NextFunction) {
    try {
      const actorId = req.user!.userId;
      const targetUserId = String(req.params.userId);
      const dto = validateSanctionUser(req.body);
      const data = await moderationService.sanctionUser(actorId, targetUserId, dto);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async restoreUser(req: Request, res: Response, next: NextFunction) {
    try {
      const actorId = req.user!.userId;
      const targetUserId = String(req.params.userId);
      const dto = validateRestoreUser(req.body);
      const data = await moderationService.restoreUser(actorId, targetUserId, dto);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async getAutoModSettings(req: Request, res: Response, next: NextFunction) {
    try {
      const actorId = req.user!.userId;
      const data = await moderationService.getAutoModSettings(actorId);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async updateAutoModSetting(req: Request, res: Response, next: NextFunction) {
    try {
      const actorId = req.user!.userId;
      const reasonCode = String(req.params.reasonCode);
      const dto = validateUpdateAutoModSetting(reasonCode, req.body);
      const data = await moderationService.updateAutoModSetting(actorId, reasonCode, dto);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  // Academic Catalog Administration (ADMIN ONLY)
  async listCatalogAdmin(req: Request, res: Response, next: NextFunction) {
    try {
      const query = validateCatalogListQuery(req.query as Record<string, unknown>);
      const data = await moderationService.listCatalogAdmin(req.user!.userId, query);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async createFaculty(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = validateCreateFaculty(req.body);
      const data = await moderationService.createFaculty(req.user!.userId, dto);
      sendSuccess(res, data, null, 201);
    } catch (error) {
      next(error);
    }
  }

  async updateFaculty(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = validateUpdateFaculty(req.body);
      const data = await moderationService.updateFaculty(req.user!.userId, String(req.params.id), dto);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async archiveFaculty(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = validateCatalogArchive(req.body);
      const data = await moderationService.archiveFaculty(req.user!.userId, String(req.params.id), dto);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async restoreFaculty(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = validateCatalogArchive(req.body);
      const data = await moderationService.restoreFaculty(req.user!.userId, String(req.params.id), dto);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async createCourse(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = validateCreateCourse(req.body);
      const data = await moderationService.createCourse(req.user!.userId, dto);
      sendSuccess(res, data, null, 201);
    } catch (error) {
      next(error);
    }
  }

  async updateCourse(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = validateUpdateCourse(req.body);
      const data = await moderationService.updateCourse(req.user!.userId, String(req.params.id), dto);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async archiveCourse(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = validateCatalogArchive(req.body);
      const data = await moderationService.archiveCourse(req.user!.userId, String(req.params.id), dto);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async restoreCourse(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = validateCatalogArchive(req.body);
      const data = await moderationService.restoreCourse(req.user!.userId, String(req.params.id), dto);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async createLecturer(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = validateCreateLecturer(req.body);
      const data = await moderationService.createLecturer(req.user!.userId, dto);
      sendSuccess(res, data, null, 201);
    } catch (error) {
      next(error);
    }
  }

  async updateLecturer(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = validateUpdateLecturer(req.body);
      const data = await moderationService.updateLecturer(req.user!.userId, String(req.params.id), dto);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async archiveLecturer(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = validateCatalogArchive(req.body);
      const data = await moderationService.archiveLecturer(req.user!.userId, String(req.params.id), dto);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async restoreLecturer(req: Request, res: Response, next: NextFunction) {
    try {
      const dto = validateCatalogArchive(req.body);
      const data = await moderationService.restoreLecturer(req.user!.userId, String(req.params.id), dto);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }
}

export const moderationController = new ModerationController();
